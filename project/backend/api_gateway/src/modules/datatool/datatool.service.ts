// The data-cleaning tool: a person's own Excel / CSV list → each phone and e-mail checked by rules that
// can really be checked here → filters and an Excel download.
// What it does NOT do (and says so): whether a number is switched on (needs a paid number-check
// service), whether it is on the DND list, and who owns a number (not lawful to look up).

import * as XLSX from 'xlsx';
import { DataJob, DataRow } from './datatool.model';
import { Lead } from '../leads/leads.model';
import { normalisePhone, emailDomainReceivesMail } from '../../shared/services/leads/siteContacts';

export const KEEP_DAYS = 30;

export interface Sheet { sheet: string; headers: string[]; rows: any[][] }

/** The first sheet of an .xlsx / .xls / .csv file: a header row and the rows under it. */
export const readSheet = (buf: Buffer): Sheet => {
    const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
    const name = wb.SheetNames[0];
    if (!name) throw new Error('The file has no sheet.');
    const all: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false });
    return sheetFromRows(all, name);
};

/** Rows as read from a sheet (the first one is the header) → unique header names and rows of the same width. */
export const sheetFromRows = (all: any[][], name = ''): Sheet => {
    const first = all[0] || [];
    const seen = new Map<string, number>();
    const headers = first.map((h, i) => {
        let t = String(h ?? '').trim() || `Column ${i + 1}`;
        const k = t.toLowerCase();
        const c = (seen.get(k) || 0) + 1;
        seen.set(k, c);
        if (c > 1) t = `${t} (${c})`;
        return t.slice(0, 80);
    });
    const width = Math.max(headers.length, ...all.slice(1, 200).map(r => r.length));
    for (let i = headers.length; i < width; i++) headers.push(`Column ${i + 1}`);
    const rows = all.slice(1).map(r => headers.map((_, i) => {
        const v = r[i];
        if (v instanceof Date) return v.toISOString().slice(0, 10);
        return v === undefined || v === null ? '' : v;
    }));
    return { sheet: name, headers, rows };
};

const cellText = (v: any): string => {
    if (typeof v === 'number') return String(v);
    return String(v ?? '').trim();
};

export interface PhoneCheck { phone: string; type: '' | 'MOBILE' | 'LANDLINE' | 'INTERNATIONAL'; valid: boolean; note: string; others: string[] }

/** One cell → the first usable phone in it, its kind, and why it is not usable when it is not. */
export const checkPhone = (v: any): PhoneCheck => {
    const text = cellText(v);
    if (!text) return { phone: '', type: '', valid: false, note: 'empty', others: [] };
    if (/^\d+(\.\d+)?e\+\d+$/i.test(text)) return { phone: '', type: '', valid: false, note: 'written in scientific form (Excel lost the last digits)', others: [] };
    if (typeof v === 'number' && !Number.isInteger(v)) return { phone: '', type: '', valid: false, note: 'a decimal number, not a phone number', others: [] };
    const parts = text.split(/[,;/|\n]+|\s+or\s+|\s*&\s*/i).map(s => s.trim()).filter(Boolean);
    const good: { phone: string; type: PhoneCheck['type'] }[] = [];
    let why = '';
    for (const p of parts) {
        const digits = p.replace(/[^\d+]/g, '');
        let n = normalisePhone(p);
        // "+91 281 2456789" is a landline written with the country code: written the Indian way, with 0
        if (/^\+91[1-5]\d{9}$/.test(n)) n = `0${n.slice(3)}`;
        if (n && /^0\d+$/.test(n) && n.length !== 11) { why = why || `landline with ${n.length} digits (STD code + number is 11 digits with the 0)`; n = ''; }
        if (n && /^\+91(\d)\1{9}$/.test(n)) { why = why || 'the same digit ten times'; n = ''; }
        if (!n) {
            if (!why) {
                const d = digits.replace(/^\+/, '');
                if (/^[1-5]\d{9}$/.test(d)) why = '10 digits not starting with 6-9: not a mobile; a landline needs 0 and its STD code';
                else if (/^\d{1,9}$/.test(d)) why = `only ${d.length} digit(s)`;
                else if (/^\d+$/.test(d)) why = `${d.length} digits: not an Indian mobile or landline`;
                else why = 'no phone number in the cell';
            }
            continue;
        }
        const type: PhoneCheck['type'] = n.startsWith('+91') ? 'MOBILE' : n.startsWith('0') ? 'LANDLINE' : 'INTERNATIONAL';
        if (!good.some(g => g.phone === n)) good.push({ phone: n, type });
    }
    if (!good.length) return { phone: '', type: '', valid: false, note: why, others: [] };
    return { phone: good[0].phone, type: good[0].type, valid: true, note: good.length > 1 ? `the cell had ${good.length} numbers; the first is used` : '', others: good.slice(1).map(g => g.phone) };
};

const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
export const cleanEmail = (v: any) => {
    const t = cellText(v).toLowerCase().replace(/^mailto:/, '');
    if (!t) return { email: '', ok: false, missing: true };
    const first = t.split(/[,;\s]+/).find(Boolean) || '';
    return { email: first, ok: EMAIL.test(first) && !first.includes('..'), missing: false };
};

const PHONE_HEAD = /phone|mobile|mob\b|mob\.|contact|whats\s*app|cell|number|\bno\b|\bno\.|\bph\b|tel|फोन|मोबाइल|નંબર|મોબાઇલ/i;
const EMAIL_HEAD = /e-?mail|mail\s*id|ईमेल|ઈમેલ/i;

/** Which column holds phones and which holds e-mails: by the header name and by what the cells look like. */
export const detectColumns = (s: Sheet) => {
    const sample = s.rows.slice(0, 300);
    const share = (i: number, test: (v: any) => boolean) => {
        const filled = sample.filter(r => cellText(r[i]) !== '');
        return filled.length ? filled.filter(r => test(r[i])).length / filled.length : 0;
    };
    const pick = (head: RegExp, test: (v: any) => boolean) => {
        let best = { col: '', score: 0 };
        s.headers.forEach((h, i) => {
            const looks = share(i, test);
            const score = looks + (head.test(h) ? 0.5 : 0);
            if ((looks >= 0.3 && score > best.score)) best = { col: h, score };
        });
        return best.col;
    };
    return {
        phone: pick(PHONE_HEAD, v => checkPhone(v).valid),
        email: pick(EMAIL_HEAD, v => cleanEmail(v).ok),
    };
};

const setProgress = (id: any, progress: string) => DataJob.updateOne({ _id: id }, { $set: { progress } }).catch(() => undefined);

const pool = async <T>(items: T[], n: number, fn: (t: T) => Promise<void>) => {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
};

export const runDataJob = async (jobId: string, sheet: Sheet) => {
    const job: any = await DataJob.findById(jobId);
    if (!job || job.status !== 'QUEUED') return;
    job.status = 'RUNNING';
    await job.save();
    try {
        const rows = sheet.rows.slice(0, job.rowLimit);
        const pi = job.phoneColumn ? sheet.headers.indexOf(job.phoneColumn) : -1;
        const ei = job.emailColumn ? sheet.headers.indexOf(job.emailColumn) : -1;

        // phones the person already found in their own Lead Finder results
        const leadPhones = new Map<string, string>();
        const leads: any[] = await Lead.find({ userId: job.userId }, { name: 1, phones: 1 }).lean();
        for (const l of leads) for (const p of l.phones || []) if (p?.value && !leadPhones.has(p.value)) leadPhones.set(p.value, l.name || '');

        await setProgress(job._id, 'Checking e-mail domains…');
        const domainOk = new Map<string, boolean>();
        if (ei >= 0) {
            const domains = new Set<string>();
            for (const r of rows) { const e = cleanEmail(r[ei]); if (e.ok) domains.add(e.email.split('@')[1]); }
            await pool([...domains], 8, async (d) => { domainOk.set(d, await emailDomainReceivesMail(`x@${d}`)); });
        }

        const c = { rows: 0, phoneValid: 0, mobile: 0, landline: 0, international: 0, phoneInvalid: 0, phoneMissing: 0, phoneDuplicate: 0, emailOk: 0, emailNoMail: 0, emailInvalid: 0, emailDuplicate: 0, inLeads: 0 };
        const firstPhone = new Map<string, number>();
        const firstEmail = new Set<string>();
        const BATCH = 1000;
        for (let start = 0; start < rows.length; start += BATCH) {
            const docs = rows.slice(start, start + BATCH).map((r, k) => {
                const n = start + k + 2;
                const d: any = { jobId: job._id, userId: job.userId, n, values: r, expiresAt: job.expiresAt, phoneStatus: 'MISSING', phoneType: '', emailStatus: 'MISSING' };
                if (pi >= 0) {
                    const p = checkPhone(r[pi]);
                    d.phone = p.phone; d.phoneType = p.type; d.otherPhones = p.others; d.phoneNote = p.note === 'empty' ? '' : p.note;
                    if (p.note === 'empty') { d.phoneStatus = 'MISSING'; c.phoneMissing++; }
                    else if (!p.valid) { d.phoneStatus = 'INVALID'; c.phoneInvalid++; }
                    else if (firstPhone.has(p.phone)) { d.phoneStatus = 'DUPLICATE'; d.duplicateOf = firstPhone.get(p.phone); c.phoneDuplicate++; }
                    else {
                        firstPhone.set(p.phone, n);
                        d.phoneStatus = 'VALID'; c.phoneValid++;
                        if (p.type === 'MOBILE') c.mobile++; else if (p.type === 'LANDLINE') c.landline++; else c.international++;
                    }
                    if (p.valid && leadPhones.has(p.phone)) { d.inLeads = leadPhones.get(p.phone) || '(no name)'; c.inLeads++; }
                }
                if (ei >= 0) {
                    const e = cleanEmail(r[ei]);
                    d.email = e.email;
                    if (e.missing) d.emailStatus = 'MISSING';
                    else if (!e.ok) { d.emailStatus = 'INVALID'; c.emailInvalid++; }
                    else if (firstEmail.has(e.email)) { d.emailStatus = 'DUPLICATE'; c.emailDuplicate++; }
                    else {
                        firstEmail.add(e.email);
                        if (domainOk.get(e.email.split('@')[1])) { d.emailStatus = 'OK'; c.emailOk++; } else { d.emailStatus = 'NO_MAIL_SERVER'; c.emailNoMail++; }
                    }
                }
                c.rows++;
                return d;
            });
            await DataRow.insertMany(docs, { ordered: false });
            await setProgress(job._id, `Checked ${Math.min(start + BATCH, rows.length).toLocaleString('en-IN')} of ${rows.length.toLocaleString('en-IN')} rows…`);
        }
        job.counts = c;
        job.status = 'DONE';
        job.progress = '';
        await job.save();
    } catch (e: any) {
        await DataRow.deleteMany({ jobId: job._id }).catch(() => undefined);
        job.status = 'FAILED';
        job.error = e?.message || 'the check failed';
        job.progress = '';
        await job.save().catch(() => undefined);
    }
};

// one file at a time per server, in the order they came; the parsed sheet waits in memory only
const queue: { id: string; sheet: Sheet }[] = [];
let busy = false;
export const enqueueDataJob = (id: string, sheet: Sheet) => {
    queue.push({ id, sheet });
    if (busy) return;
    busy = true;
    (async () => {
        while (queue.length) { const j = queue.shift()!; await runDataJob(j.id, j.sheet).catch(() => undefined); }
        busy = false;
    })();
};

/** Files left waiting or half-checked when the server stopped: marked failed and their partial rows removed. */
export const failInterruptedJobs = async () => {
    try {
        const stuck: any[] = await DataJob.find({ status: { $in: ['QUEUED', 'RUNNING'] } }, { _id: 1 }).lean();
        if (!stuck.length) return;
        await DataRow.deleteMany({ jobId: { $in: stuck.map(s => s._id) } });
        await DataJob.updateMany({ _id: { $in: stuck.map(s => s._id) } }, { $set: { status: 'FAILED', error: 'The server restarted during the check. Please upload the file again.', progress: '' } });
    } catch { /* the next start tries again */ }
};

/** Which rows a filter shows. */
export const FILTERS: Record<string, { label: string; q: any }> = {
    all: { label: 'All rows', q: {} },
    valid: { label: 'Usable phone (first time seen)', q: { phoneStatus: 'VALID' } },
    mobile: { label: 'Usable mobile', q: { phoneStatus: 'VALID', phoneType: 'MOBILE' } },
    landline: { label: 'Usable landline', q: { phoneStatus: 'VALID', phoneType: 'LANDLINE' } },
    international: { label: 'Other countries', q: { phoneStatus: 'VALID', phoneType: 'INTERNATIONAL' } },
    invalid: { label: 'Wrong phone', q: { phoneStatus: 'INVALID' } },
    duplicate: { label: 'Repeated phone', q: { phoneStatus: 'DUPLICATE' } },
    missing: { label: 'No phone', q: { phoneStatus: 'MISSING' } },
    email_ok: { label: 'E-mail domain receives mail', q: { emailStatus: 'OK' } },
    email_bad: { label: 'Wrong e-mail or no mail server', q: { emailStatus: { $in: ['INVALID', 'NO_MAIL_SERVER'] } } },
    in_leads: { label: 'Also in my Lead Finder results', q: { inLeads: { $ne: '' } } },
};

export const PHONE_WORDS: Record<string, string> = { VALID: 'usable', INVALID: 'wrong', DUPLICATE: 'repeated', MISSING: 'empty' };
export const EMAIL_WORDS: Record<string, string> = { OK: 'domain receives mail', NO_MAIL_SERVER: 'domain has no mail server', INVALID: 'not an e-mail address', DUPLICATE: 'repeated', MISSING: 'empty' };

/**
 * Exact facts about a whole sheet, for the chat: the model sees only the first rows of a big file, so
 * counts, sums and phone / e-mail checks are worked out here over every row and given to it as facts.
 */
export const sheetFacts = (s: Sheet): string => {
    const { phone, email } = detectColumns(s);
    const total = s.rows.length;
    const lines = [`SHEET FACTS (worked out exactly over all ${total} rows; use these for any count, total or check — never count from the rows shown below, which may be only the first part):`];
    s.headers.forEach((h, i) => {
        const vals = s.rows.map(r => r[i]).filter(v => cellText(v) !== '');
        const uniq = new Set(vals.map(v => cellText(v).toLowerCase()));
        let line = `- "${h}": ${vals.length} filled, ${total - vals.length} empty, ${uniq.size} different`;
        const nums = vals.filter(v => typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(cellText(v).replace(/,/g, ''))).map(v => Number(cellText(v).replace(/,/g, '')));
        if (h !== phone && nums.length && nums.length >= vals.length * 0.9) {
            const sum = nums.reduce((a, b) => a + b, 0);
            line += `; numbers: sum ${+sum.toFixed(4)}, average ${+(sum / nums.length).toFixed(4)}, smallest ${nums.reduce((a, b) => Math.min(a, b))}, largest ${nums.reduce((a, b) => Math.max(a, b))}`;
        } else if (h !== phone && h !== email && uniq.size > 0 && uniq.size <= 15) {
            const tally = new Map<string, number>();
            for (const v of vals) { const k = cellText(v); tally.set(k, (tally.get(k) || 0) + 1); }
            line += `; values: ${[...tally.entries()].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${c}`).join(', ')}`;
        }
        lines.push(line);
    });
    if (phone) {
        const i = s.headers.indexOf(phone);
        const seen = new Set<string>();
        const c = { mobile: 0, landline: 0, international: 0, wrong: 0, repeated: 0, empty: 0 };
        for (const r of s.rows) {
            const p = checkPhone(r[i]);
            if (p.note === 'empty') c.empty++;
            else if (!p.valid) c.wrong++;
            else if (seen.has(p.phone)) c.repeated++;
            else { seen.add(p.phone); if (p.type === 'MOBILE') c.mobile++; else if (p.type === 'LANDLINE') c.landline++; else c.international++; }
        }
        lines.push(`- Phone column "${phone}" by its written form: ${seen.size} usable different numbers (${c.mobile} mobile, ${c.landline} landline, ${c.international} other country), ${c.repeated} repeats, ${c.wrong} wrongly written, ${c.empty} empty. Whether a number is switched on, on the DND list or who owns it is NOT known from the file; say so if asked. The Data Cleaner page (/data-cleaner) lists every row with its reason and downloads the clean list.`);
    }
    if (email) {
        const i = s.headers.indexOf(email);
        const seen = new Set<string>();
        let wrong = 0, repeated = 0;
        for (const r of s.rows) { const e = cleanEmail(r[i]); if (e.missing) continue; if (!e.ok) wrong++; else if (seen.has(e.email)) repeated++; else seen.add(e.email); }
        lines.push(`- E-mail column "${email}": ${seen.size} correctly written different addresses, ${repeated} repeats, ${wrong} wrongly written (mail servers were not checked here).`);
    }
    return lines.join('\n');
};
