// Turns a chat answer (markdown) into a real file: PDF, Word (.docx) or Excel (.xlsx). Headings,
// paragraphs, bold text, lists, tables and code are kept. Excel gets one sheet per table of the answer
// (or the answer's lines when it has no table). Only the person's own stored answer is exported.

import fs from 'fs';

export type ExportFormat = 'pdf' | 'docx' | 'xlsx';

type Block =
    | { t: 'h'; level: number; text: string }
    | { t: 'p'; text: string }
    | { t: 'li'; text: string; ordered: boolean; n: number }
    | { t: 'table'; rows: string[][] }
    | { t: 'code'; text: string };

export class ExportError extends Error {
    constructor(public status: number, public code: string, message: string) { super(message); }
}

/** The answer without the suggestions line the chat adds at the end. */
export const cleanAnswer = (md: string) => String(md || '').replace(/\|\|SUGGESTIONS_JSON\|\|[\s\S]*$/, '').trim();

const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
const isRule = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

export const parseMarkdown = (md: string): Block[] => {
    const lines = cleanAnswer(md).split(/\r?\n/);
    const out: Block[] = [];
    let para: string[] = [];
    const flush = () => { if (para.length) { out.push({ t: 'p', text: para.join(' ') }); para = []; } };
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/^\s*```/.test(line)) {
            flush();
            const code: string[] = [];
            for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
            out.push({ t: 'code', text: code.join('\n') });
            continue;
        }
        if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && isRule(lines[i + 1])) {
            flush();
            const rows = [cells(line)];
            for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) rows.push(cells(lines[i]));
            i--;
            out.push({ t: 'table', rows });
            continue;
        }
        const h = line.match(/^\s*(#{1,6})\s+(.*)$/);
        if (h) { flush(); out.push({ t: 'h', level: h[1].length, text: h[2].trim() }); continue; }
        const ul = line.match(/^\s*[-*•]\s+(.*)$/);
        if (ul) { flush(); out.push({ t: 'li', text: ul[1], ordered: false, n: 0 }); continue; }
        const ol = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
        if (ol) { flush(); out.push({ t: 'li', text: ol[2], ordered: true, n: Number(ol[1]) }); continue; }
        if (/^\s*(---+|\*\*\*+)\s*$/.test(line) || !line.trim()) { flush(); continue; }
        para.push(line.trim().replace(/^>\s?/, ''));
    }
    flush();
    return out;
};

/** "**bold** and `code` [link](url)" → runs of plain / bold text (links keep their address). */
const runs = (text: string): { text: string; bold: boolean }[] => {
    const plain = text.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)').replace(/`([^`]+)`/g, '$1');
    const parts = plain.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
    return parts.map(p => p.startsWith('**') && p.endsWith('**') ? { text: p.slice(2, -2), bold: true } : { text: p.replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, '$1$2'), bold: false });
};
const plainText = (text: string) => runs(text).map(r => r.text).join('');

// ── Word ──────────────────────────────────────────────────────────────────────────────────────
const toDocx = async (blocks: Block[], title: string): Promise<Buffer> => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const d = require('docx');
    const children: any[] = [new d.Paragraph({ text: title, heading: d.HeadingLevel.TITLE })];
    const H = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3, d.HeadingLevel.HEADING_4, d.HeadingLevel.HEADING_5, d.HeadingLevel.HEADING_6];
    const textRuns = (t: string) => runs(t).map(r => new d.TextRun({ text: r.text, bold: r.bold }));
    for (const b of blocks) {
        if (b.t === 'h') children.push(new d.Paragraph({ children: textRuns(b.text), heading: H[Math.min(b.level, 6) - 1] }));
        else if (b.t === 'p') children.push(new d.Paragraph({ children: textRuns(b.text), spacing: { after: 120 } }));
        else if (b.t === 'li') children.push(b.ordered
            ? new d.Paragraph({ children: [new d.TextRun({ text: `${b.n}. ` }), ...textRuns(b.text)], indent: { left: 360 } })
            : new d.Paragraph({ children: textRuns(b.text), bullet: { level: 0 } }));
        else if (b.t === 'code') for (const l of b.text.split('\n')) children.push(new d.Paragraph({ children: [new d.TextRun({ text: l || ' ', font: 'Consolas', size: 18 })] }));
        else if (b.t === 'table') {
            const width = Math.max(...b.rows.map(r => r.length));
            children.push(new d.Table({
                width: { size: 100, type: d.WidthType.PERCENTAGE },
                rows: b.rows.map((r, ri) => new d.TableRow({
                    children: Array.from({ length: width }, (_, ci) => new d.TableCell({
                        children: [new d.Paragraph({ children: runs(r[ci] || '').map(x => new d.TextRun({ text: x.text, bold: x.bold || ri === 0 })) })],
                    })),
                })),
            }));
            children.push(new d.Paragraph({ text: '' }));
        }
    }
    return d.Packer.toBuffer(new d.Document({ creator: 'FutureBuilder AI', title, sections: [{ children }] }));
};

// ── Excel ─────────────────────────────────────────────────────────────────────────────────────
const asNumber = (v: string) => {
    const s = v.replace(/[,₹$%\s]/g, '');
    return /^-?\d+(\.\d+)?$/.test(s) && !/^0\d/.test(s) ? Number(s) : v;
};
const toXlsx = (blocks: Block[], title: string): Buffer => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const XLSX = require('xlsx');
    const wb = XLSX.utils.book_new();
    const tables = blocks.filter((b): b is Extract<Block, { t: 'table' }> => b.t === 'table');
    if (tables.length) {
        tables.forEach((tb, i) => {
            const rows = tb.rows.map((r, ri) => r.map(c => ri === 0 ? plainText(c) : asNumber(plainText(c))));
            XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), `Table ${i + 1}`);
        });
    }
    const lines: string[][] = [[title]];
    for (const b of blocks) {
        if (b.t === 'h') lines.push([plainText(b.text)]);
        else if (b.t === 'p') lines.push([plainText(b.text)]);
        else if (b.t === 'li') lines.push([`${b.ordered ? `${b.n}.` : '•'} ${plainText(b.text)}`]);
        else if (b.t === 'code') b.text.split('\n').forEach(l => lines.push([l]));
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lines), tables.length ? 'Text' : 'Answer');
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

// ── PDF ───────────────────────────────────────────────────────────────────────────────────────
const NEEDS_UNICODE = /[^\u0000-\u024F\u2000-\u206F\u20A0-\u20CF\u2190-\u21FF\u2200-\u22FF]/;
/** A font with Indian scripts: PDF_UNICODE_FONT (path, optional "#Family" for .ttc), or the system's. */
const unicodeFont = (): { path: string; family?: string } | null => {
    const env = process.env.PDF_UNICODE_FONT;
    const candidates: { path: string; family?: string }[] = [];
    if (env) { const [p, fam] = env.split('#'); candidates.push({ path: p, family: fam }); }
    candidates.push(
        { path: 'C:/Windows/Fonts/Nirmala.ttc', family: 'NirmalaUI' },
        { path: 'C:/Windows/Fonts/Nirmala.ttf' },
        { path: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf' },
    );
    return candidates.find(c => { try { return fs.existsSync(c.path); } catch { return false; } }) || null;
};

const toPdf = (blocks: Block[], title: string): Promise<Buffer> => new Promise((resolve, reject) => {
    const allText = title + JSON.stringify(blocks);
    const uni = NEEDS_UNICODE.test(allText) ? unicodeFont() : null;
    if (NEEDS_UNICODE.test(allText) && !uni) {
        return reject(new ExportError(422, 'FONT_MISSING', 'This answer has Hindi / Gujarati (or other) letters, and the server has no font for them in a PDF. Download it as Word instead, or set PDF_UNICODE_FONT on the server.'));
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const PDFDocument = require('pdfkit');
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: title, Creator: 'FutureBuilder AI' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const regular = uni ? (uni.family ? [uni.path, uni.family] : [uni.path]) : ['Helvetica'];
    const bold = uni ? regular : ['Helvetica-Bold'];
    const setFont = (b: boolean, size: number) => doc.font(...(b ? bold : regular)).fontSize(size);
    const write = (text: string, size: number, opts: any = {}) => {
        const rs = runs(text);
        rs.forEach((r, i) => { setFont(r.bold, size); doc.text(r.text, { continued: i < rs.length - 1, ...opts }); });
    };
    setFont(true, 18); doc.text(title); doc.moveDown(0.6);
    for (const b of blocks) {
        if (b.t === 'h') { doc.moveDown(0.3); write(b.text, b.level <= 1 ? 15 : b.level === 2 ? 13 : 12); doc.moveDown(0.2); }
        else if (b.t === 'p') { write(b.text, 11); doc.moveDown(0.4); }
        else if (b.t === 'li') write(`${b.ordered ? `${b.n}.` : '•'} ${b.text}`, 11, { indent: 12 });
        else if (b.t === 'code') { doc.moveDown(0.2); doc.font(uni ? regular[0] : 'Courier', ...(uni && uni.family ? [uni.family] : [])).fontSize(9).text(b.text); doc.moveDown(0.4); }
        else if (b.t === 'table') {
            doc.moveDown(0.2);
            for (const [ri, r] of b.rows.entries()) { setFont(ri === 0, 10); doc.text(r.map(plainText).join('   |   ')); }
            doc.moveDown(0.4);
        }
    }
    doc.end();
});

export const exportAnswer = async (markdown: string, format: ExportFormat, title: string): Promise<{ buffer: Buffer; mime: string; ext: string }> => {
    const blocks = parseMarkdown(markdown);
    if (!blocks.length) throw new ExportError(400, 'EMPTY', 'This answer has no text to export.');
    const t = String(title || 'Answer').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Answer';
    if (format === 'docx') return { buffer: await toDocx(blocks, t), mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx' };
    if (format === 'xlsx') return { buffer: toXlsx(blocks, t), mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx' };
    if (format === 'pdf') return { buffer: await toPdf(blocks, t), mime: 'application/pdf', ext: 'pdf' };
    throw new ExportError(400, 'VALIDATION_FAILED', 'format must be pdf, docx or xlsx.');
};

/** A safe file name for the download header. */
export const fileNameFor = (title: string, ext: string) =>
    `${String(title || 'answer').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'answer'}.${ext}`;
