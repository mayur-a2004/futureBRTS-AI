import express, { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { authMiddleware } from '../../shared/middleware/auth.middleware';
import { limitFor, limitsFor, planOf, startOfToday } from '../../shared/services/planLimits';
import { numberCheckStatus } from '../../shared/services/numberCheck';
import { DataJob, DataRow } from './datatool.model';
import { readSheet, detectColumns, enqueueDataJob, failInterruptedJobs, KEEP_DAYS, FILTERS, PHONE_WORDS, EMAIL_WORDS, Sheet } from './datatool.service';

const router = express.Router();
router.use(authMiddleware);
// a person's own list only: the internal system key has no person, so it has no list here
router.use((req: any, res: Response, next: NextFunction) => req.user?._id ? next() : res.status(401).json({ success: false, error: 'Log in first' }));

const MAX_MB = 25;
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => cb(null, /\.(xlsx|xls|csv)$/i.test(file.originalname || '')),
});
const takeFile = (req: any, res: Response, next: NextFunction) => upload.single('file')(req, res, (err: any) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ success: false, code: 'FILE_TOO_LARGE', error: `The file is larger than ${MAX_MB} MB.` });
    if (err) return res.status(400).json({ success: false, error: 'The file could not be read.' });
    if (!req.file) return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', fields: ['file'], error: 'Choose an .xlsx, .xls or .csv file.' });
    next();
});

const fail = (res: Response, err: any) => {
    const ref = Math.random().toString(36).slice(2, 8);
    console.error(`[datatool] ${ref}:`, err?.message || err);
    res.status(500).json({ success: false, error: `Something went wrong (ref ${ref})` });
};
const validId = (id: string) => mongoose.Types.ObjectId.isValid(id);
const own = (req: any, id: string) => DataJob.findOne({ _id: id, userId: req.user._id });
const rowLimitFor = (user: any) => limitFor(user, 'dataRowsPerFile');

const parse = (req: any, res: Response): Sheet | null => {
    try {
        const s = readSheet(req.file.buffer);
        if (!s.rows.length) { res.status(400).json({ success: false, error: 'The sheet has a header row but no rows under it.' }); return null; }
        return s;
    } catch {
        res.status(400).json({ success: false, error: 'The file could not be read as a sheet. Save it as .xlsx or .csv and try again.' });
        return null;
    }
};

router.get('/info', async (req: any, res) => {
    try {
        res.json({
            success: true, keepDays: KEEP_DAYS, maxMb: MAX_MB, rowLimit: await rowLimitFor(req.user),
            ...(await limitsFor(req.user)), numberCheck: await numberCheckStatus(),
            filters: Object.entries(FILTERS).map(([key, f]) => ({ key, label: f.label })),
            notChecked: [
                'Whether a number is switched on: needs a paid number-check (HLR) service, not connected.',
                'Whether a number is on the DND list: TRAI gives this list only to registered telemarketers.',
                'Who owns a number: looking this up is not lawful, so it is never done.',
            ],
        });
    } catch (err) { fail(res, err); }
});

/** Read the file and show its columns, the guessed phone / e-mail columns and the first rows. Nothing is saved. */
router.post('/preview', takeFile, async (req: any, res) => {
    try {
        const s = parse(req, res);
        if (!s) return;
        const guess = detectColumns(s);
        res.json({ success: true, data: { sheet: s.sheet, headers: s.headers, guess, sample: s.rows.slice(0, 5), rowsInFile: s.rows.length, rowLimit: await rowLimitFor(req.user) } });
    } catch (err) { fail(res, err); }
});

router.post('/jobs', takeFile, async (req: any, res) => {
    try {
        const b = req.body || {};
        if (String(b.agree) !== 'true') return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', fields: ['agree'], error: 'Please confirm that you may use this list.' });
        const s = parse(req, res);
        if (!s) return;
        const guess = detectColumns(s);
        const pick = (v: any, g: string) => v === undefined ? g : String(v).trim();
        const phoneColumn = pick(b.phoneColumn, guess.phone);
        const emailColumn = pick(b.emailColumn, guess.email);
        const fields: string[] = [];
        if (phoneColumn && !s.headers.includes(phoneColumn)) fields.push('phoneColumn');
        if (emailColumn && !s.headers.includes(emailColumn)) fields.push('emailColumn');
        if (fields.length) return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', fields, error: `No such column: ${fields.join(', ')}` });
        if (!phoneColumn && !emailColumn) return res.status(400).json({ success: false, code: 'NO_COLUMN', error: 'No phone or e-mail column was found. Choose the column.' });

        const max = await limitFor(req.user, 'dataFilesPerDay');
        if (Number.isFinite(max)) {
            const used = await DataJob.countDocuments({ userId: req.user._id, createdAt: { $gte: startOfToday() } });
            if (used >= max) return res.status(429).json({ success: false, code: 'LIMIT_REACHED', error: `You can check ${max} files a day. Try again tomorrow.` });
        }
        const rowLimit = await rowLimitFor(req.user);
        const job: any = await DataJob.create({
            userId: req.user._id, fileName: String(req.file.originalname || '').slice(0, 200), sheet: s.sheet, headers: s.headers,
            phoneColumn, emailColumn, status: 'QUEUED', rowsInFile: s.rows.length, rowLimit,
            expiresAt: new Date(Date.now() + KEEP_DAYS * 86400000),
        });
        enqueueDataJob(String(job._id), s);
        res.status(201).json({ success: true, data: job });
    } catch (err) { fail(res, err); }
});

router.get('/jobs', async (req: any, res) => {
    try {
        res.json({ success: true, data: await DataJob.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean() });
    } catch (err) { fail(res, err); }
});

router.get('/jobs/:id', async (req: any, res) => {
    try {
        if (!validId(req.params.id)) return res.status(400).json({ success: false, error: 'Bad id' });
        const job = await own(req, req.params.id).lean();
        if (!job) return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Not found' });
        res.json({ success: true, data: job });
    } catch (err) { fail(res, err); }
});

const filterOf = (req: any, res: Response) => {
    const key = String(req.query.filter || 'all');
    if (!FILTERS[key]) { res.status(400).json({ success: false, code: 'VALIDATION_FAILED', fields: ['filter'], error: 'Unknown filter' }); return null; }
    return FILTERS[key].q;
};

router.get('/jobs/:id/rows', async (req: any, res) => {
    try {
        if (!validId(req.params.id)) return res.status(400).json({ success: false, error: 'Bad id' });
        const job: any = await own(req, req.params.id).lean();
        if (!job) return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Not found' });
        const q = filterOf(req, res);
        if (!q) return;
        const size = 50;
        const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
        const where = { jobId: job._id, userId: req.user._id, ...q };
        const [total, rows] = await Promise.all([
            DataRow.countDocuments(where),
            DataRow.find(where, { jobId: 0, userId: 0, expiresAt: 0 }).sort({ n: 1 }).skip((page - 1) * size).limit(size).lean(),
        ]);
        res.json({ success: true, data: rows, meta: { total, page, pages: Math.ceil(total / size) } });
    } catch (err) { fail(res, err); }
});

router.get('/jobs/:id/export.xlsx', async (req: any, res) => {
    try {
        if (!validId(req.params.id)) return res.status(400).json({ success: false, error: 'Bad id' });
        const job: any = await own(req, req.params.id).lean();
        if (!job) return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Not found' });
        if (job.status !== 'DONE') return res.status(409).json({ success: false, error: 'The file is not checked yet.' });
        const q = filterOf(req, res);
        if (!q) return;
        const rows: any[] = await DataRow.find({ jobId: job._id, userId: req.user._id, ...q }).sort({ n: 1 }).lean();
        const extra = ['Row in your file', 'Phone (clean)', 'Phone check', 'Phone kind', 'Why', 'Same phone as row', 'More phones in the cell', 'E-mail (clean)', 'E-mail check', 'In my Lead Finder results', 'Switched on?'];
        const aoa: any[][] = [[...job.headers, ...extra]];
        for (const r of rows) {
            aoa.push([
                ...job.headers.map((_: string, i: number) => r.values?.[i] ?? ''),
                r.n, r.phone, job.phoneColumn ? PHONE_WORDS[r.phoneStatus] : '', (r.phoneType || '').toLowerCase(), r.phoneNote, r.duplicateOf ?? '',
                (r.otherPhones || []).join('; '), r.email, job.emailColumn ? EMAIL_WORDS[r.emailStatus] : '', r.inLeads,
                'not checked (no number-check service connected)',
            ]);
        }
        const c = job.counts || {};
        const wb = XLSX.utils.book_new();
        const sheet = XLSX.utils.aoa_to_sheet(aoa);
        // phones stay text so Excel does not drop the + or the leading 0
        const pc = job.headers.length + 1;
        for (let i = 1; i < aoa.length; i++) { const ref = XLSX.utils.encode_cell({ r: i, c: pc }); if (sheet[ref]) sheet[ref].t = 's'; }
        XLSX.utils.book_append_sheet(wb, sheet, 'Checked');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
            { Field: 'File', Value: job.fileName },
            { Field: 'Filter', Value: FILTERS[String(req.query.filter || 'all')].label },
            { Field: 'Rows in the file', Value: job.rowsInFile },
            { Field: 'Rows checked', Value: c.rows },
            ...(job.rowsInFile > c.rows ? [{ Field: 'Not checked', Value: `${job.rowsInFile - c.rows} rows over your plan limit of ${job.rowLimit}` }] : []),
            { Field: 'Phone column', Value: job.phoneColumn || '(none)' },
            { Field: 'E-mail column', Value: job.emailColumn || '(none)' },
            { Field: 'Usable phones', Value: c.phoneValid }, { Field: 'Mobiles', Value: c.mobile }, { Field: 'Landlines', Value: c.landline },
            { Field: 'Other countries', Value: c.international }, { Field: 'Wrong phones', Value: c.phoneInvalid },
            { Field: 'Repeated phones', Value: c.phoneDuplicate }, { Field: 'Rows without phone', Value: c.phoneMissing },
            { Field: 'E-mail domains receiving mail', Value: c.emailOk }, { Field: 'E-mail domains without mail server', Value: c.emailNoMail },
            { Field: 'Wrong e-mails', Value: c.emailInvalid }, { Field: 'Repeated e-mails', Value: c.emailDuplicate },
            { Field: 'Note', Value: '"Usable" means the number is written correctly for India (or with a country code). It does not tell whether the number is switched on, on the DND list, or who owns it.' },
        ]), 'Summary');
        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="checked-${String(job._id).slice(-6)}.xlsx"`);
        res.send(buf);
    } catch (err) { fail(res, err); }
});

/** "Is it switched on?" for the usable mobiles of a file: a paid add-on that needs a connected provider. */
router.post('/jobs/:id/number-check', async (req: any, res) => {
    try {
        if (!validId(req.params.id)) return res.status(400).json({ success: false, error: 'Bad id' });
        const job: any = await own(req, req.params.id).lean();
        if (!job) return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Not found' });
        if ((await limitFor(req.user, 'numberChecksPerMonth')) <= 0) {
            return res.status(403).json({ success: false, code: 'PLAN_REQUIRED', error: `Checking whether numbers are switched on is a paid add-on. Your plan: ${planOf(req.user)}.` });
        }
        const status = await numberCheckStatus();
        // no provider adapter exists in this version, so a check is never run and never guessed
        return res.status(501).json({ success: false, code: 'NOT_CONFIGURED', error: status.reason || 'No number-check (HLR) provider is connected.' });
    } catch (err) { fail(res, err); }
});

router.delete('/jobs/:id', async (req: any, res) => {
    try {
        if (!validId(req.params.id)) return res.status(400).json({ success: false, error: 'Bad id' });
        const job: any = await own(req, req.params.id);
        if (!job) return res.status(404).json({ success: false, code: 'NOT_FOUND', error: 'Not found' });
        if (job.status === 'RUNNING' || job.status === 'QUEUED') return res.status(409).json({ success: false, error: 'The file is still being checked.' });
        await DataRow.deleteMany({ jobId: job._id, userId: req.user._id });
        await DataJob.deleteOne({ _id: job._id });
        res.json({ success: true });
    } catch (err) { fail(res, err); }
});

failInterruptedJobs();

export default router;
