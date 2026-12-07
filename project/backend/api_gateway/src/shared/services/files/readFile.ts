// Reads a file the user attached, in this server (no worker, no shell): PDF, Word, Excel / CSV,
// PowerPoint, text and code, images (text by OCR + the picture for the AI), audio and video (speech
// to text through Groq Whisper when a Groq key is set). What cannot be read is said plainly: the AI is
// never told that a file was "analysed" when it was not.

import { getAiKey } from '../../utils/dynamicConfig';
import { sheetFacts, sheetFromRows } from '../../../modules/datatool/datatool.service';

export type FileKind = 'pdf' | 'word' | 'excel' | 'csv' | 'slides' | 'text' | 'image' | 'audio' | 'video' | 'unknown';

export interface ReadResult {
    kind: FileKind;
    ok: boolean;            // some content was read
    text: string;           // the content read (may be empty)
    note: string;           // one honest line for the AI and the screen
    imageDataUrl?: string;  // the picture itself, for a vision model
}

const TEXT_EXT = ['txt', 'md', 'csv', 'tsv', 'json', 'xml', 'html', 'htm', 'css', 'js', 'jsx', 'ts', 'tsx', 'py', 'java', 'c', 'cpp', 'h', 'cs', 'go', 'rs', 'php', 'rb', 'kt', 'swift', 'sql', 'yml', 'yaml', 'ini', 'env.example', 'sh', 'log'];
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'jfif', 'tif', 'tiff'];
const AUDIO_EXT = ['mp3', 'wav', 'm4a', 'ogg', 'flac', 'mpga', 'mpeg', 'opus'];
const VIDEO_EXT = ['mp4', 'webm', 'mov', 'mkv', 'avi', '3gp'];
const MAX_TEXT = 60000;
const WHISPER_MAX = 25 * 1024 * 1024; // Groq free limit per file

export const kindOf = (name: string, mime = ''): FileKind => {
    const ext = String(name || '').toLowerCase().split('.').pop() || '';
    const m = String(mime || '').toLowerCase();
    if (ext === 'pdf' || m === 'application/pdf') return 'pdf';
    if (ext === 'docx' || m.includes('wordprocessingml')) return 'word';
    if (['xlsx', 'xlsm', 'xls', 'ods'].includes(ext) || m.includes('spreadsheet') || m.includes('ms-excel')) return 'excel';
    if (ext === 'csv' || ext === 'tsv' || m === 'text/csv') return 'csv';
    if (ext === 'pptx' || m.includes('presentationml')) return 'slides';
    if (IMAGE_EXT.includes(ext) || m.startsWith('image/')) return ext === 'svg' ? 'text' : 'image';
    if (AUDIO_EXT.includes(ext) || m.startsWith('audio/')) return 'audio';
    if (VIDEO_EXT.includes(ext) || m.startsWith('video/')) return 'video';
    if (TEXT_EXT.includes(ext) || ext === 'svg' || m.startsWith('text/') || m === 'application/json') return 'text';
    return 'unknown';
};

/** The bundled pdf.js misreads a Node Buffer ("bad XRef entry"); it gets a plain Uint8Array copy. */
const own = (buffer: Buffer) => { const u = new Uint8Array(buffer.length); u.set(buffer); return u; };

/** The text of each page of a PDF, in order (empty strings for pages without text). */
export const pdfPages = async (buffer: Buffer, maxPages = 800): Promise<string[]> => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const pdf = require('pdf-parse/lib/pdf-parse.js');   // the inner file: the index runs a self-test
    const read = async (version: string) => {
        const pages: string[] = [];
        await pdf(own(buffer), {
            version,
            max: maxPages,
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
        return pages;
    };
    try { return await read('v1.10.100'); } catch { return read('v2.0.550'); }
};

/** All the text of a PDF (for the callers that only need the text). */
export const pdfText = async (buffer: Buffer): Promise<string> => (await pdfPages(buffer)).join('\n\n');

const xmlText = (xml: string) => (xml.match(/<a:t>([^<]*)<\/a:t>/g) || [])
    .map(t => t.replace(/<\/?a:t>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"))
    .join(' ');

const readSlides = async (buffer: Buffer): Promise<string> => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const JSZip = require('jszip');
    const zip = await JSZip.loadAsync(buffer);
    const slides = Object.keys(zip.files)
        .filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
        .sort((a, b) => Number(a.match(/(\d+)\.xml$/)![1]) - Number(b.match(/(\d+)\.xml$/)![1]));
    const out: string[] = [];
    for (const [i, n] of slides.entries()) out.push(`Slide ${i + 1}: ${xmlText(await zip.files[n].async('string'))}`);
    return out.join('\n');
};

const readSheets = (buffer: Buffer): string => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const XLSX = require('xlsx');
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true });
    return wb.SheetNames.map((name: string) => {
        const rows: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, blankrows: false, defval: '' });
        const shown = rows.slice(0, 400).map(r => r.map(c => String(c instanceof Date ? c.toISOString().slice(0, 10) : c).replace(/\s+/g, ' ')).join(' | '));
        // exact counts over every row come first: the AI sees only the start of a big sheet
        let facts = '';
        try { const sh = sheetFromRows(rows, name); if (sh.rows.length) facts = `${sheetFacts(sh)}\n`; } catch { facts = ''; }
        return `Sheet "${name}" (${rows.length} rows${rows.length > 400 ? ', first 400 shown' : ''}):\n${facts}${shown.join('\n')}`;
    }).join('\n\n');
};

const ocr = async (buffer: Buffer): Promise<string> => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Tesseract = require('tesseract.js');
    try { return (await Tesseract.recognize(buffer, 'eng+hin+guj'))?.data?.text || ''; }
    catch { return (await Tesseract.recognize(buffer, 'eng'))?.data?.text || ''; }
};

/** Speech to text with Groq Whisper (free tier, the Groq key of the admin panel or .env). */
const transcribe = async (buffer: Buffer, name: string, mime: string): Promise<{ text: string; note: string }> => {
    const key = await getAiKey('GROQ');
    if (!key) return { text: '', note: 'speech to text is not connected (no Groq key)' };
    if (buffer.length > WHISPER_MAX) return { text: '', note: 'the file is larger than 25 MB, the limit of speech to text' };
    const form = new FormData();
    form.append('file', new Blob([own(buffer)], { type: mime || 'application/octet-stream' }), name || 'audio');
    form.append('model', 'whisper-large-v3');
    form.append('response_format', 'json');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 120000);
    try {
        const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form, signal: ctrl.signal });
        const body: any = await r.json().catch(() => null);
        if (!r.ok) return { text: '', note: r.status === 429 ? 'speech to text limit reached, try again later' : `speech to text failed (${r.status})` };
        return { text: String(body?.text || ''), note: body?.text ? 'spoken words turned into text' : 'no speech found in the file' };
    } catch { return { text: '', note: 'speech to text did not answer in time' }; }
    finally { clearTimeout(t); }
};

export const readAttachment = async (buffer: Buffer, name: string, mime = ''): Promise<ReadResult> => {
    const kind = kindOf(name, mime);
    const done = (text: string, note: string, extra: Partial<ReadResult> = {}): ReadResult => {
        const clean = String(text || '').replace(/\u0000/g, '').trim();
        return { kind, ok: clean.length > 0, text: clean.slice(0, MAX_TEXT) + (clean.length > MAX_TEXT ? '\n[… the rest of the file was cut]' : ''), note, ...extra };
    };
    try {
        switch (kind) {
            case 'pdf': {
                const text = await pdfText(buffer);
                return done(text, text.trim() ? 'text read from the PDF' : 'no text in this PDF (a scanned PDF: reading scanned pages is not connected)');
            }
            case 'word': {
                // eslint-disable-next-line @typescript-eslint/no-var-requires
                const mammoth = require('mammoth');
                const { value } = await mammoth.extractRawText({ buffer });
                return done(value, 'text read from the Word file');
            }
            case 'excel': return done(readSheets(buffer), 'rows read from the spreadsheet');
            case 'csv': return done(readSheets(buffer), 'rows read from the CSV file');
            case 'slides': return done(await readSlides(buffer), 'text read from the slides');
            case 'text': return done(buffer.toString('utf8'), 'file read as text');
            case 'image': {
                const ext = (name.split('.').pop() || 'png').toLowerCase();
                const type = mime.startsWith('image/') ? mime : `image/${ext === 'jpg' || ext === 'jfif' ? 'jpeg' : ext}`;
                const text = await ocr(buffer).catch(() => '');
                return done(text, text.trim() ? 'text read from the image; the picture is also given to the AI' : 'no text in the image; the picture is given to the AI',
                    { imageDataUrl: `data:${type};base64,${buffer.toString('base64')}`, ok: true });
            }
            case 'audio':
            case 'video': {
                const r = await transcribe(buffer, name, mime);
                const what = kind === 'video' ? `${r.note}${r.text ? ' (only the sound of the video is read, not the pictures)' : ''}` : r.note;
                return done(r.text, what);
            }
            default: return done('', 'this file type cannot be read here');
        }
    } catch {
        return done('', `the ${kind === 'unknown' ? '' : `${kind} `}file could not be read (damaged or protected)`);
    }
};

/** The block given to the AI for one file: what was read, or plainly that it could not be read. */
export const attachmentBlock = (name: string, r: ReadResult, maxChars = 15000) =>
    r.text
        ? `\n\n--- FILE: ${name} (${r.note}) ---\n${r.text.slice(0, maxChars)}\n--- END OF FILE ---\n`
        : r.imageDataUrl
            ? `\n\n[IMAGE: ${name} — ${r.note}.]\n`
            : `\n\n[FILE: ${name} — ${r.note}. Do not guess its content; tell the user it could not be read.]\n`;

/** pdf-parse's answer shape ({ text, numpages }) for the older callers, read the safe way. */
export const parsePdf = async (buffer: Buffer): Promise<{ text: string; numpages: number }> => {
    const pages = await pdfPages(buffer);
    return { text: pages.join('\n\n'), numpages: pages.length };
};
