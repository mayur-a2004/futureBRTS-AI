// DIKSHA (diksha.gov.in, Ministry of Education): the government's own platform for the textbooks of
// NCERT, CBSE, NIOS and the state boards. Its public API needs no key and gives the boards, mediums,
// classes and subjects, each textbook, and the chapters of a textbook as the board published them.
// Nothing here is invented: when DIKSHA has no textbook, the answer is "not available".

const base = () => process.env.DIKSHA_BASE_URL || 'https://diksha.gov.in';
const UA = 'FutureBuilderAI/1.0 (education assistant; reads public data feeds)';
const TIMEOUT = 30000;

// Our board names → the DIKSHA board names. CBSE schools teach from the NCERT books.
// rule: DIKSHA lists state boards as "State (<state>)"; CISCE, IB and Cambridge are not on DIKSHA.
const STATE_OF: Record<string, string> = {
    GSEB: 'Gujarat', GUJARAT: 'Gujarat', MSBSHSE: 'Maharashtra', MAHARASHTRA: 'Maharashtra', RBSE: 'Rajasthan', RAJASTHAN: 'Rajasthan',
    UPMSP: 'Uttar Pradesh', UP: 'Uttar Pradesh', MPBSE: 'Madhya Pradesh', BSEB: 'Bihar', BIHAR: 'Bihar', WBBSE: 'West Bengal',
    KSEEB: 'Karnataka', KSEAB: 'Karnataka', KARNATAKA: 'Karnataka', TNBSE: 'Tamil Nadu', DGE_TN: 'Tamil Nadu', PSEB: 'Punjab',
    BSEAP: 'Andhra Pradesh', ASSEB: 'Assam', SEBA: 'Assam', CGBSE: 'Chhattisgarh', GBSHSE: 'Goa', HBSE: 'Haryana', BSEH: 'Haryana',
    HPBOSE: 'Himachal Pradesh', JAC: 'Jharkhand', KBPE: 'Kerala', KERALA_BOARD: 'Kerala', CHSE: 'Odisha', BSE_ODISHA: 'Odisha',
    TSBIE: 'Telangana', BSE_TELANGANA: 'Telangana', UBSE: 'Uttarakhand', MBOSE: 'Meghalaya', MBSE: 'Mizoram', NBSE: 'Nagaland',
    BSES: 'Sikkim', TBSE: 'Tripura', JKBOSE: 'Jammu And Kashmir', BOSEM: 'Manipur',
};
const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
    'Himachal Pradesh', 'Jammu And Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
    'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
    'Uttarakhand', 'West Bengal'];

const words = (s: any) => String(s || '').replace(/\(.*?\)/g, ' ').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

/** The DIKSHA board names for a board as the user wrote it ("GSEB", "Gujarat (GSEB)", "CBSE"…); [] when DIKSHA has none. */
export const dikshaBoards = (board: string): string[] => {
    const raw = String(board || '').trim();
    const up = raw.toUpperCase();
    // a DIKSHA board name as DIKSHA writes it ("State (Gujarat)", "UT (DNH and DD)"): used as it is
    if (/^(state|ut)\s*\([^)]+\)$/i.test(raw)) return [raw];
    if (up === 'BOSEM') return ['BOSEM', 'State (Manipur)'];
    if (/\b(CISCE|ICSE|ISC|IB|CAMBRIDGE|IGCSE)\b/.test(up)) return [];
    if (/\bNIOS\b/.test(up)) return ['NIOS'];
    if (/\bCBSE\b/.test(up) && !/ARUNACHAL|LADAKH/.test(up)) return ['CBSE', 'NCERT'];
    if (/\bNCERT\b/.test(up)) return ['NCERT', 'CBSE'];
    const code = (up.match(/\(([^)]+)\)/)?.[1] || up).replace(/\s+/g, '_').trim();
    const state = STATE_OF[code] || STATE_OF[up.replace(/\s+/g, '_')] || STATES.find(s => up.includes(s.toUpperCase()));
    if (/ARUNACHAL/.test(up)) return ['State (Arunachal Pradesh)'];
    if (/LADAKH/.test(up)) return ['UT (Ladakh)'];
    return state ? [`State (${state})`] : [];
};

/** "10", "class_10", "Class 10", "11_COMMERCE", "12_SCI_A" → "Class 10" / "Class 11" / "Class 12"; '' for anything else. */
export const dikshaGrade = (cls: string): string => {
    const m = String(cls || '').match(/(?:^|[^0-9])(1[0-2]|[1-9])(?:st|nd|rd|th)?(?![0-9])/i);
    return m ? `Class ${m[1]}` : '';
};

/** "Gujarati (ગુજરાતી)" → "gujarati"; Hinglish books are English books; short codes like "eng" → "english". */
const MEDIUM_ALIASES: Record<string, string> = {
    en: 'english', eng: 'english',
    hi: 'hindi', hin: 'hindi',
    gu: 'gujarati', guj: 'gujarati',
    mr: 'marathi', mar: 'marathi',
    ta: 'tamil', tam: 'tamil',
    te: 'telugu', tel: 'telugu',
    kn: 'kannada', kan: 'kannada',
    ml: 'malayalam', mal: 'malayalam',
    bn: 'bengali', ben: 'bengali',
    pa: 'punjabi', pan: 'punjabi',
    or: 'odia', ori: 'odia',
    ur: 'urdu', urd: 'urdu',
    sa: 'sanskrit', san: 'sanskrit',
    as: 'assamese', asm: 'assamese',
};
export const dikshaMedium = (medium: string): string => {
    const m = words(medium).toLowerCase();
    if (!m) return '';
    if (m.startsWith('hinglish')) return 'english';
    const first = m.split(' ')[0];
    return MEDIUM_ALIASES[first] || first;
};

/** "Science (વિજ્ઞાન)" → "science". */
export const dikshaSubject = (subject: string) => words(subject).toLowerCase();

const post = async (path: string, body: any) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
        const r = await fetch(`${base()}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA }, body: JSON.stringify(body), signal: ctrl.signal });
        const j: any = await r.json().catch(() => null);
        if (!r.ok || j?.responseCode !== 'OK') throw new Error(`DIKSHA answered ${r.status}`);
        return j.result;
    } finally { clearTimeout(t); }
};

const get = async (path: string) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
        const r = await fetch(`${base()}${path}`, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
        const j: any = await r.json().catch(() => null);
        if (!r.ok || j?.responseCode !== 'OK') throw new Error(`DIKSHA answered ${r.status}`);
        return j.result;
    } finally { clearTimeout(t); }
};

export interface DikshaBook {
    identifier: string;
    name: string;
    boards: string[];
    mediums: string[];
    grades: string[];
    subjects: string[];
    publisher: string;
    lastPublishedOn: string;
}

const FIELDS = ['identifier', 'name', 'se_boards', 'se_mediums', 'se_gradeLevels', 'se_subjects', 'publisher', 'lastPublishedOn'];
const toBook = (c: any): DikshaBook => ({
    identifier: String(c.identifier),
    name: String(c.name || '').trim(),
    boards: c.se_boards || [],
    mediums: (c.se_mediums || []).map((m: string) => m.toLowerCase()),
    grades: c.se_gradeLevels || [],
    subjects: c.se_subjects || [],
    publisher: String(c.publisher || ''),
    lastPublishedOn: String(c.lastPublishedOn || ''),
});

/** The live textbooks of one board / medium / class / subject (newest first). */
export const findTextbooks = async (q: { boards: string[]; medium?: string; grade?: string; subject?: string }): Promise<DikshaBook[]> => {
    const filters: any = { primaryCategory: ['Digital Textbook'], status: ['Live'], se_boards: q.boards };
    if (q.medium) filters.se_mediums = [q.medium];
    if (q.grade) filters.se_gradeLevels = [q.grade];
    if (q.subject) filters.se_subjects = [q.subject];
    const res = await post('/api/content/v1/search', { request: { filters, fields: FIELDS, limit: 30, sort_by: { lastPublishedOn: 'desc' } } });
    return (res?.content || []).map(toBook);
};

/** The textbooks published or changed since a time (for the change watcher), page by page. */
export const changedSince = async (since: Date, max = 500): Promise<DikshaBook[]> => {
    const out: DikshaBook[] = [];
    const iso = since.toISOString().replace('Z', '+0000');
    for (let offset = 0; offset < max; offset += 100) {
        const res = await post('/api/content/v1/search', { request: { filters: { primaryCategory: ['Digital Textbook'], status: ['Live'], lastPublishedOn: { '>=': iso } }, fields: FIELDS, limit: 100, offset, sort_by: { lastPublishedOn: 'asc' } } });
        const page = (res?.content || []).map(toBook);
        out.push(...page);
        if (page.length < 100) break;
    }
    return out;
};

/** What DIKSHA has: board / medium / class / subject with the number of textbooks. */
export const facets = async (filters: Record<string, string[]> = {}) => {
    const res = await post('/api/content/v1/search', { request: { filters: { primaryCategory: ['Digital Textbook'], status: ['Live'], ...filters }, facets: ['se_boards', 'se_mediums', 'se_gradeLevels', 'se_subjects'], limit: 0 } });
    const out: Record<string, { name: string; count: number }[]> = {};
    for (const f of res?.facets || []) out[f.name] = (f.values || []).map((v: any) => ({ name: v.name, count: v.count })).sort((a: any, b: any) => b.count - a.count);
    return { total: Number(res?.count || 0), ...out };
};

export interface DikshaChapter { number: number; title: string; unitId: string; topics: string[] }

/** "1-Real Numbers" / "Chapter 1: Real Numbers" / "1. Real Numbers" → { 1, "Real Numbers" } */
// Indian digits (Devanagari, Gujarati, Bengali, Gurmukhi, Odia, Tamil, Telugu, Kannada, Malayalam) → 0-9
const asciiDigits = (s: string) => s.replace(/[०-९૦-૯০-৯੦-੯୦-୯௦-௯౦-౯೦-೯൦-൯]/g,
    (d) => String((d.charCodeAt(0) - 6) & 0xF));   // every block's zero sits at …66 or …E6
const splitTitle = (name: string, fallback: number) => {
    const s = asciiDigits(String(name || '').trim());
    const m = s.match(/^(?:chapter|ch\.?|unit|lesson|પાઠ|प्रकरण|अध्याय|પ્રકરણ)?\s*(\d{1,2})\s*[-.:)]\s*(.+)$/i);
    return m ? { number: Number(m[1]), title: m[2].trim() } : { number: fallback, title: s };
};

/** The chapters of one textbook, in the book's order, as DIKSHA publishes them. */
export const chaptersOf = async (identifier: string): Promise<{ name: string; chapters: DikshaChapter[]; lastPublishedOn: string }> => {
    const res = await get(`/api/course/v1/hierarchy/${encodeURIComponent(identifier)}`);
    const book = res?.content || {};
    const units = (book.children || []).filter((u: any) => (u.contentType || u.primaryCategory || '').toLowerCase().includes('textbookunit') || u.mimeType === 'application/vnd.ekstep.content-collection');
    const chapters = units
        .sort((a: any, b: any) => (a.index || 0) - (b.index || 0))
        .map((u: any, i: number) => {
            const t = splitTitle(u.name, i + 1);
            const subUnits = (u.children || []).filter((k: any) => k.mimeType === 'application/vnd.ekstep.content-collection').map((k: any) => String(k.name || '').trim()).filter(Boolean);
            return { number: t.number, title: t.title, unitId: String(u.identifier || ''), topics: subUnits };
        })
        .filter((c: DikshaChapter) => c.title.length > 0);
    return { name: String(book.name || ''), chapters, lastPublishedOn: String(book.lastPublishedOn || '') };
};

export interface DikshaChapterPdf { name: string; url: string; kind: string }

/**
 * The official PDFs of one chapter of a DIKSHA textbook: the "eTextbook" items under that chapter
 * (the board's own chapter PDF), on DIKSHA's own file store. [] when the chapter has none (many
 * books carry only videos / interactive pages).
 */
// a file of DIKSHA itself (its own hosts, or the DIKSHA address this server is set to read)
const isDikshaFile = (url: string) => /^https:\/\/[a-z0-9.-]+\.diksha\.gov\.in\//i.test(url) || url.startsWith(`${base()}/`);

export const chapterPdfs = async (bookId: string, unitId: string): Promise<DikshaChapterPdf[]> => {
    const res = await get(`/api/course/v1/hierarchy/${encodeURIComponent(bookId)}`);
    const find = (n: any): any => {
        if (!n) return null;
        if (String(n.identifier || '') === unitId) return n;
        for (const k of n.children || []) { const f = find(k); if (f) return f; }
        return null;
    };
    const unit = find(res?.content);
    if (!unit) return [];
    const out: DikshaChapterPdf[] = [];
    const walk = (n: any) => {
        for (const k of n.children || []) {
            const url = String(k.artifactUrl || '');
            if (k.mimeType === 'application/pdf' && /^eTextbook$/i.test(String(k.primaryCategory || '')) && isDikshaFile(url)) {
                out.push({ name: String(k.name || '').trim(), url, kind: String(k.primaryCategory) });
            }
            walk(k);
        }
    };
    walk(unit);
    return out;
};

export const bookUrl = (identifier: string) => `${base()}/play/collection/${encodeURIComponent(identifier)}`;
