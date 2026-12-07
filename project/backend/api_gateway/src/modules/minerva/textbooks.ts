import mongoose from 'mongoose';
import { Textbook, TextbookPage } from './models/textbook.model';
import type { ToolResult } from '../../shared/services/chat/tools';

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

/** Reads the text of each page of a PDF, in order. */
const pdfPages = async (buffer: Buffer): Promise<string[]> => {
    // the inner file: the package's index runs a self-test when loaded on its own
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const pdf = require('pdf-parse/lib/pdf-parse.js');
    // the bundled pdf.js misreads a Node Buffer (often "bad XRef entry"); a plain Uint8Array copy
    // of the bytes is read correctly
    const own = () => { const u = new Uint8Array(buffer.length); u.set(buffer); return u; };
    let pages: string[] = [];
    try { await read(pdf, own(), pages, 'v1.10.100'); } catch {
        pages = [];
        await read(pdf, own(), pages, 'v2.0.550');   // the newer bundled pdf.js
    }
    return pages;
};

const read = (pdf: any, data: Uint8Array, pages: string[], version: string) =>
    pdf(data, {
        version,
        max: MAX_PAGES,
        pagerender: async (pageData: any) => {
            const content = await pageData.getTextContent({ normalizeWhitespace: true, disableCombineTextItems: false });
            let lastY: number | undefined;
            let out = '';
            for (const item of content.items) {
                const y = item.transform?.[5];
                out += lastY === undefined || y === lastY ? item.str : `\n${item.str}`;
                lastY = y;
            }
            pages.push(out);
            return out;
        },
    });

// A page is readable when most of its characters are letters of a real script. Old Hindi/Gujarati
// PDFs with legacy fonts give Latin garbage or private-use characters; those are refused (no OCR here).
const readable = (s: string) => {
    const letters = (s.match(/[\p{L}\p{M}\p{N}]/gu) || []).length;
    const privateUse = (s.match(/[-]/g) || []).length;
    return letters >= 40 && privateUse < letters * 0.05;
};

export const textbooks = {
    add: async (file: { buffer: Buffer; mimetype?: string } | undefined, body: any, userId: string) => {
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
        if (!isOfficialUrl(meta.sourceUrl)) throw new TextbookError(400, 'VALIDATION_FAILED', 'sourceUrl must be the https address on the official site (ncert.nic.in, a .gov.in / .nic.in board site, gseb.org, cisce.org, nios.ac.in, ebalbharati.in).');
        if (meta.chapterNumber !== undefined && (!Number.isInteger(meta.chapterNumber) || meta.chapterNumber < 0 || meta.chapterNumber > 200)) throw new TextbookError(400, 'VALIDATION_FAILED', 'chapterNumber must be a whole number.');
        if (!Number.isInteger(meta.firstPage) || meta.firstPage < 0 || meta.firstPage > 5000) throw new TextbookError(400, 'VALIDATION_FAILED', 'firstPage must be a whole number.');

        let pages: string[];
        try { pages = await pdfPages(file.buffer); } catch { throw new TextbookError(422, 'PDF_UNREADABLE', 'The PDF could not be read.'); }
        const kept = pages.map((t, i) => ({ page: meta.firstPage + i, text: t.replace(/[ \t]+/g, ' ').trim() })).filter(p => readable(p.text));
        if (!kept.length) throw new TextbookError(422, 'NO_TEXT', 'No readable text in this PDF (a scanned book or an old font). Reading scanned pages (OCR) is not connected.');

        const book = await Textbook.create({ ...meta, pageCount: kept.length, uploadedBy: mongoose.Types.ObjectId.isValid(userId) ? userId : undefined });
        try {
            await TextbookPage.insertMany(kept.map(p => ({ bookId: book._id, classLevel: meta.classLevel, subject: meta.subject, page: p.page, text: p.text.slice(0, 20000) })));
        } catch (err) {
            await TextbookPage.deleteMany({ bookId: book._id });
            await Textbook.deleteOne({ _id: book._id });
            throw err;
        }
        return { ...book.toObject(), id: String(book._id), skippedPages: pages.length - kept.length };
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
    if (err instanceof TextbookError) return res.status(err.status).json({ success: false, code: err.code, message: err.message });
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
