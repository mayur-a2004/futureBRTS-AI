import mongoose from 'mongoose';
import { Textbook, TextbookPage } from './models/textbook.model';
import type { ToolResult } from '../../shared/services/chat/tools';
import { chapterPdfs } from './curriculum/diksha';
import { pdfPages } from '../../shared/services/files/readFile';

// Official textbooks for Minerva: the admin uploads a book (or one chapter) as a PDF from the
// official site; the server keeps the text of every page. When a student asks, the matching pages
// go to the AI as sources, and the answer names the book, chapter and page.
// Nothing is filled in from AI memory: a book is here only when the admin uploaded it.

export class TextbookError extends Error {
    constructor(public status: number, public code: string, message: string) { super(message); }
}

// the official sites a textbook may come from (board, SCERT, textbook corporations, NCERT, DIKSHA)
const OFFICIAL_HOSTS = [/\.gov\.in$/, /\.nic\.in$/, /(^|\.)ncert\.org\.in$/, /(^|\.)gseb\.org$/, /(^|\.)cisce\.org$/, /(^|\.)nios\.ac\.in$/, /(^|\.)ebalbharati\.in$/, /(^|\.)cbse\.gov\.in$/];

export const isOfficialUrl = (u: string) => {
    try {
        const url = new URL(u);
        return url.protocol === 'https:' && !url.username && !url.password && OFFICIAL_HOSTS.some(rx => rx.test(url.hostname.toLowerCase()));
    } catch { return false; }
};

const text = (v: any, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const MAX_PAGES = 800;
const MAX_PDF_BYTES = 60 * 1024 * 1024;


// A page is readable when most of its characters are letters of a real script. Old Hindi/Gujarati
// PDFs with legacy fonts (Kruti Dev, Shree-Lipi …) give Latin garbage or private-use characters;
// those are refused (no OCR here). For a book in an Indian language, most letters must be in that
// language's own script: "gekjs vklikl ds" is a Hindi page in a legacy font, not Hindi.
const SCRIPT_OF: [RegExp, RegExp][] = [
    [/hindi|marathi|sanskrit|nepali|konkani|maithili|dogri|bodo/i, /\p{Script=Devanagari}/gu],
    [/gujarati/i, /\p{Script=Gujarati}/gu],
    [/bengali|bangla|assamese/i, /\p{Script=Bengali}/gu],
    [/punjabi|gurmukhi/i, /\p{Script=Gurmukhi}/gu],
    [/tamil/i, /\p{Script=Tamil}/gu],
    [/telugu/i, /\p{Script=Telugu}/gu],
    [/kannada/i, /\p{Script=Kannada}/gu],
    [/malayalam/i, /\p{Script=Malayalam}/gu],
    [/odia|oriya/i, /\p{Script=Oriya}/gu],
    [/urdu|kashmiri|sindhi/i, /\p{Script=Arabic}/gu],
];
export const readable = (s: string, language = '') => {
    const letters = (s.match(/[\p{L}\p{M}\p{N}]/gu) || []).length;
    const privateUse = (s.match(/[-]/g) || []).length;
    if (letters < 40 || privateUse >= letters * 0.05) return false;
    const script = SCRIPT_OF.find(([lang]) => lang.test(language))?.[1];
    if (!script) return true;
    const own = (s.match(script) || []).length;
    return own >= letters * 0.3;
};

const readingNow = new Map<string, Promise<any>>();

export const textbooks = {
    add: async (file: { buffer: Buffer; mimetype?: string } | undefined, body: any, userId: string, origin: { source: 'UPLOAD' | 'DIKSHA'; dikshaBookId?: string; dikshaUnitId?: string } = { source: 'UPLOAD' }) => {
        if (!file?.buffer?.length) throw new TextbookError(400, 'VALIDATION_FAILED', 'Choose the PDF file of the book or chapter.');
        if (file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new TextbookError(400, 'VALIDATION_FAILED', 'The file is not a PDF.');
        const meta = {
            title: text(body.title, 160), board: text(body.board, 60), classLevel: text(body.classLevel, 30),
            subject: text(body.subject, 80), language: text(body.language, 40), sourceUrl: text(body.sourceUrl, 400),
            chapterName: text(body.chapterName, 160) || undefined,
            chapterNumber: body.chapterNumber !== undefined && body.chapterNumber !== '' ? Number(body.chapterNumber) : undefined,
            firstPage: body.firstPage !== undefined && body.firstPage !== '' ? Number(body.firstPage) : 1,
        };
        const missing = (['title', 'board', 'classLevel', 'subject', 'language', 'sourceUrl'] as const).filter(k => !meta[k]);
        if (missing.length) throw new TextbookError(400, 'VALIDATION_FAILED', `Missing: ${missing.join(', ')}.`);
        if (origin.source !== 'DIKSHA' && !isOfficialUrl(meta.sourceUrl)) // a DIKSHA file was checked by isDikshaFile
             throw new TextbookError(400, 'VALIDATION_FAILED', 'sourceUrl must be the https address on the official site (ncert.nic.in, a .gov.in / .nic.in board site, gseb.org, cisce.org, nios.ac.in, ebalbharati.in).');
        if (meta.chapterNumber !== undefined && (!Number.isInteger(meta.chapterNumber) || meta.chapterNumber < 0 || meta.chapterNumber > 200)) throw new TextbookError(400, 'VALIDATION_FAILED', 'chapterNumber must be a whole number.');
        if (!Number.isInteger(meta.firstPage) || meta.firstPage < 0 || meta.firstPage > 5000) throw new TextbookError(400, 'VALIDATION_FAILED', 'firstPage must be a whole number.');

        let pages: string[];
        try { pages = await pdfPages(file.buffer); } catch { throw new TextbookError(422, 'PDF_UNREADABLE', 'The PDF could not be read.'); }
        const kept = pages.map((t, i) => ({ page: meta.firstPage + i, text: t.replace(/[ \t]+/g, ' ').trim() })).filter(p => readable(p.text, meta.language));
        if (!kept.length) throw new TextbookError(422, 'NO_TEXT', 'No readable text in this PDF (a scanned book or an old font). Reading scanned pages (OCR) is not connected.');

        const book = await Textbook.create({ ...meta, ...origin, pageCount: kept.length, uploadedBy: mongoose.Types.ObjectId.isValid(userId) ? userId : undefined });
        try {
            await TextbookPage.insertMany(kept.map(p => ({ bookId: book._id, classLevel: meta.classLevel, subject: meta.subject, page: p.page, text: p.text.slice(0, 20000) })));
        } catch (err) {
            await TextbookPage.deleteMany({ bookId: book._id });
            await Textbook.deleteOne({ _id: book._id });
            throw err;
        }
        return { ...book.toObject(), id: String(book._id), skippedPages: pages.length - kept.length };
    },

    /**
     * The official chapter PDF of a DIKSHA textbook, read once and kept like an uploaded book (the
     * same pages the quiz and the exam are written from). A chapter already read is not read again.
     * NO_OFFICIAL_PDF when DIKSHA has no chapter PDF (only videos / interactive pages).
     */
    fromDiksha: async (q: { bookId: string; unitId: string; board: string; medium: string; classLevel: string; subject: string; bookName: string; chapterNumber?: number; chapterName: string }, userId: string): Promise<any> => {
        const already = await Textbook.findOne({ source: 'DIKSHA', dikshaBookId: q.bookId, dikshaUnitId: q.unitId }).lean();
        if (already) return { ...(already as any), id: String((already as any)._id), reused: true };
        // a second ask while this chapter is still being read waits for that reading (no second copy)
        const k = `${q.bookId}/${q.unitId}`;
        const running = readingNow.get(k);
        if (running) return running.then((b: any) => ({ ...b, reused: true }));
        const p = textbooks.readDikshaChapter(q, userId).finally(() => readingNow.delete(k));
        readingNow.set(k, p);
        return p;
    },

    readDikshaChapter: async (q: { bookId: string; unitId: string; board: string; medium: string; classLevel: string; subject: string; bookName: string; chapterNumber?: number; chapterName: string }, userId: string): Promise<any> => {
        const pdfs = await chapterPdfs(q.bookId, q.unitId);
        if (!pdfs.length) throw new TextbookError(404, 'NO_OFFICIAL_PDF', 'DIKSHA has no PDF of this chapter (only videos or interactive pages). The school can upload the official chapter PDF in Admin → AI → Textbooks.');
        const pdf = pdfs[0];
        let buffer: Buffer;
        try {
            const r = await fetch(pdf.url, { headers: { 'User-Agent': 'FutureBuilderAI/1.0 (education assistant; reads public data feeds)' }, signal: AbortSignal.timeout(60000) });
            if (!r.ok) throw new Error(`answered ${r.status}`);
            const len = Number(r.headers.get('content-length') || 0);
            if (len > MAX_PDF_BYTES) throw new TextbookError(413, 'PDF_TOO_LARGE', 'The chapter PDF is larger than 60 MB.');
            buffer = Buffer.from(await r.arrayBuffer());
            if (buffer.length > MAX_PDF_BYTES) throw new TextbookError(413, 'PDF_TOO_LARGE', 'The chapter PDF is larger than 60 MB.');
        } catch (err: any) {
            if (err instanceof TextbookError) throw err;
            throw new TextbookError(502, 'DIKSHA_UNREACHABLE', 'The chapter PDF could not be fetched from DIKSHA right now. Try again in a few minutes.');
        }
        const language = q.medium ? q.medium.charAt(0).toUpperCase() + q.medium.slice(1).toLowerCase() : 'English';
        const book = await textbooks.add({ buffer }, {
            title: q.bookName, board: q.board, classLevel: q.classLevel, subject: q.subject, language,
            sourceUrl: pdf.url, chapterName: q.chapterName, chapterNumber: q.chapterNumber, firstPage: 1,
        }, userId, { source: 'DIKSHA', dikshaBookId: q.bookId, dikshaUnitId: q.unitId });
        return { ...book, reused: false };
    },

    list: async () => {
        const rows = await Textbook.find().sort({ classLevel: 1, subject: 1, chapterNumber: 1 }).lean();
        return rows.map((b: any) => ({ ...b, id: String(b._id) }));
    },

    remove: async (id: string) => {
        if (!/^[0-9a-f]{24}$/i.test(id)) throw new TextbookError(400, 'VALIDATION_FAILED', 'Bad id.');
        const book = await Textbook.findByIdAndDelete(id);
        if (!book) throw new TextbookError(404, 'NOT_FOUND', 'Book not found.');
        await TextbookPage.deleteMany({ bookId: book._id });
        return { id };
    },
};

export const sendTextbookError = (res: any, err: any) => {
    if (err instanceof TextbookError) return res.status(err.status).json({ success: false, code: err.code, message: err.message }); // safe-error: typed user-facing error
    const ref = Math.random().toString(36).slice(2, 10);
    console.error(`[textbooks] ref ${ref}`, err);
    return res.status(500).json({ success: false, message: `Something went wrong (ref ${ref})` });
};

/** "Class 10", "10th", "X" → "10"; anything else as it is. */
export const classOf = (grade?: string) => {
    const s = String(grade || '').trim();
    const n = s.match(/(?:^|[^0-9])(1[0-2]|[1-9])(?:st|nd|rd|th)?(?![0-9])/i);
    if (n) return n[1];
    const roman: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12' };
    const r = s.match(/\b(xii|xi|x|ix|viii|vii|vi|v|iv|iii|ii|i)\b/i);
    return r ? roman[r[1].toLowerCase()] : '';
};

const STOP = new Set('what which when where why how does the and for with from that this into are was were have has about explain kya hai kaise kyun kaun batao samjhao mein ka ki ke aur chapter class'.split(' '));

/** The textbook pages that best match the question; only pages that really share its words. */
export const bookTool = async (query: string, grade?: string): Promise<ToolResult> => {
    const empty = (note: string): ToolResult => ({ tool: 'textbook', ok: false, items: [], note });
    if (mongoose.connection.readyState !== 1) return empty('textbooks are not available');
    const terms = [...new Set(String(query || '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w.length >= 3 && !STOP.has(w)))].slice(0, 12);
    if (!terms.length) return empty('no search words');
    if (!(await Textbook.estimatedDocumentCount())) return empty('no textbook uploaded yet');

    const cls = classOf(grade);
    const search = async (filter: any) => TextbookPage.find({ ...filter, $text: { $search: terms.join(' ') } }, { score: { $meta: 'textScore' } })
        .sort({ score: { $meta: 'textScore' } }).limit(12).lean();
    let rows: any[] = cls ? await search({ classLevel: cls }) : [];
    if (!rows.length) rows = await search({});
    // a page counts when it holds at least two of the question's words (or the only one)
    const need = Math.min(2, terms.length);
    rows = rows.filter(r => terms.filter(t => r.text.toLowerCase().includes(t)).length >= need).slice(0, 3);
    if (!rows.length) return empty('nothing on this in the uploaded textbooks');

    const books = new Map((await Textbook.find({ _id: { $in: rows.map(r => r.bookId) } }).lean()).map((b: any) => [String(b._id), b]));
    const items = rows.map(r => {
        const b: any = books.get(String(r.bookId));
        const chapter = b?.chapterNumber !== undefined && b?.chapterNumber !== null ? `, Chapter ${b.chapterNumber}${b.chapterName ? ` (${b.chapterName})` : ''}` : '';
        return {
            title: `${b?.title || 'Textbook'} — ${b?.board || ''} Class ${r.classLevel} ${r.subject}${chapter}, page ${r.page}`,
            url: b?.sourceUrl || '',
            source: `${b?.board || 'Official'} textbook`,
            text: r.text.slice(0, 1400),
        };
    });
    return { tool: 'textbook', ok: true, items };
};
