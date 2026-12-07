import express, { Response } from 'express';
import mongoose from 'mongoose';
import * as XLSX from 'xlsx';
import { authMiddleware } from '../../shared/middleware/auth.middleware';
import { getDynamicConfig } from '../../shared/utils/dynamicConfig';
import { LeadSearch, Lead } from './leads.model';
import { CATEGORIES } from './sources';
import { enqueueLeadSearch, failInterruptedSearches, KEEP_DAYS } from './leads.service';

const router = express.Router();
router.use(authMiddleware);

const fail = (res: Response, err: any) => {
    const ref = Math.random().toString(36).slice(2, 8);
    console.error(`[leads] ${ref}:`, err?.message || err);
    res.status(500).json({ success: false, error: `Something went wrong (ref ${ref})` });
};
const validId = (id: string) => mongoose.Types.ObjectId.isValid(id);
const own = (req: any, id: string) => LeadSearch.findOne({ _id: id, userId: req.user.id });

/** How many lead searches one person may start per day (admin setting LEADS_DAILY_LIMIT, default 10). */
const dailyLimit = async () => {
    const n = Number(await getDynamicConfig('LEADS_DAILY_LIMIT', '10').catch(() => '10'));
    return Number.isFinite(n) && n >= 0 ? n : 10;
};

router.get('/categories', (_req, res) => {
    res.json({ success: true, categories: Object.entries(CATEGORIES).map(([key, c]) => ({ key, label: c.label })), keepDays: KEEP_DAYS });
});

router.post('/searches', async (req: any, res) => {
    try {
        const b = req.body || {};
        const category = typeof b.category === 'string' ? b.category.trim() : '';
        const words = typeof b.words === 'string' ? b.words.trim().slice(0, 80) : '';
        const place = typeof b.place === 'string' ? b.place.trim().slice(0, 120) : '';
        const limit = Math.max(1, Math.min(500, Number(b.limit) || 100));
        const fields: string[] = [];
        if (!place) fields.push('place');
        if (!category && !words) fields.push('category or words');
        if (category && !CATEGORIES[category]) fields.push('category');
        if (b.agree !== true) fields.push('agree');
        if (fields.length) return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', fields, error: `Missing or wrong: ${fields.join(', ')}` });

        if (req.user.role !== 'admin') {
            const since = new Date(); since.setHours(0, 0, 0, 0);
            const used = await LeadSearch.countDocuments({ userId: req.user.id, createdAt: { $gte: since } });
            const max = await dailyLimit();
            if (used >= max) return res.status(429).json({ success: false, code: 'LIMIT_REACHED', error: `You can start ${max} lead searches a day. Try again tomorrow.` });
        }
        const s: any = await LeadSearch.create({
            userId: req.user.id, category, words, place,
            options: { web: Boolean(b.web), newSites: Boolean(b.newSites), limit },
            status: 'QUEUED', expiresAt: new Date(Date.now() + KEEP_DAYS * 86400000),
        });
        enqueueLeadSearch(String(s._id));
        res.status(201).json({ success: true, data: s });
    } catch (err) { fail(res, err); }
});

router.get('/searches', async (req: any, res) => {
    try {
        const list = await LeadSearch.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(50).lean();
        res.json({ success: true, data: list });
    } catch (err) { fail(res, err); }
});

router.get('/searches/:id', async (req: any, res) => {
    try {
        if (!validId(req.params.id)) return res.status(400).json({ success: false, error: 'Bad id' });
        const s = await own(req, req.params.id).lean();
        if (!s) return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Not found' });
        const leads = await Lead.find({ searchId: req.params.id, userId: req.user.id }).sort({ confidence: -1, name: 1 }).lean();
        res.json({ success: true, data: { search: s, leads } });
    } catch (err) { fail(res, err); }
});

router.get('/searches/:id/export.xlsx', async (req: any, res) => {
    try {
        if (!validId(req.params.id)) return res.status(400).json({ success: false, error: 'Bad id' });
        const s: any = await own(req, req.params.id).lean();
        if (!s) return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Not found' });
        const leads: any[] = await Lead.find({ searchId: s._id, userId: req.user.id }).sort({ confidence: -1, name: 1 }).lean();
        const join = (l: any[]) => (l || []).map((f: any) => f.value).join('; ');
        const where = (l: any[]) => (l || []).map((f: any) => f.source).filter(Boolean).join('; ');
        const rows = leads.map(l => ({
            Name: l.name, Category: l.category, Address: l.address,
            Phones: join(l.phones), 'Phones found on': where(l.phones),
            Emails: join(l.emails), 'Email check': (l.emails || []).map((f: any) => f.checked).join('; '), 'Emails found on': where(l.emails),
            Website: l.website?.value || '', 'Website opens': l.website?.alive === null || l.website?.alive === undefined ? '' : l.website.alive ? 'yes' : 'no',
            'Social pages': join(l.socials), Sources: (l.sources || []).join(', '), 'Sources agreeing': l.confidence,
            Latitude: l.lat ?? '', Longitude: l.lon ?? '',
        }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Name: 'No leads were found' }]), 'Leads');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
            { Field: 'Search', Value: `${s.words || s.category} in ${s.place}` },
            { Field: 'Area', Value: s.areaName },
            { Field: 'Made on', Value: new Date(s.createdAt).toISOString() },
            ...(s.sourcesUsed || []).map((u: any) => ({ Field: `Source: ${u.name}`, Value: `${u.ok ? 'answered' : 'not used'} — ${u.note}` })),
            { Field: 'Note', Value: 'Contacts are those the business publishes itself (OpenStreetMap entry or its own website). Follow the DPDP Act and TRAI rules before contacting anyone.' },
        ]), 'About');
        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="leads-${String(s._id).slice(-6)}.xlsx"`);
        res.send(buf);
    } catch (err) { fail(res, err); }
});

router.delete('/searches/:id', async (req: any, res) => {
    try {
        if (!validId(req.params.id)) return res.status(400).json({ success: false, error: 'Bad id' });
        const s: any = await own(req, req.params.id);
        if (!s) return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Not found' });
        if (s.status === 'RUNNING' || s.status === 'QUEUED') return res.status(409).json({ success: false, error: 'The search is still running.' });
        await Lead.deleteMany({ searchId: s._id, userId: req.user.id });
        await LeadSearch.deleteOne({ _id: s._id });
        res.json({ success: true });
    } catch (err) { fail(res, err); }
});

failInterruptedSearches();

export default router;
