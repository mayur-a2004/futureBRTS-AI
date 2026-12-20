// The providers of the virtual lab: PhET, Amrita Virtual Labs (NME ICT / MHRD) and the
// National Virtual Laboratory of India (MHRD + IIT).
//
// Every function here reads the provider's own page and returns what the page actually said.
// Nothing is written from memory: a page that did not answer gives an empty field, and the
// row that is saved says what is missing.
//
// rule: the simulation pages of PhET and the pages of Amrita and of the National Virtual Lab
// allow being put in a frame, but that is checked at every sync — never assumed. A provider
// that starts refusing to be framed is recorded as not frameable and the student is offered
// the real page in a new tab instead.

import { LabPart } from '../models/virtual_lab.model';

const UA = 'FutureBuilderAI/1.0 (education assistant; reads public lab catalogues)';
const TIMEOUT = 30000;

export interface ProviderFetch {
    ok: boolean;
    status: number;
    /** Whether the page may be put in a frame (X-Frame-Options / CSP frame-ancestors). */
    frameable: boolean;
    /** Why it may not be framed, when it may not. */
    frameNote?: string;
    body: string;
}

/** Ask a provider's page for itself: its text and whether it may be framed. */
export const fetchPage = async (url: string): Promise<ProviderFetch> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
        const res = await fetch(url, {
            headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,*/*' },
            signal: ctrl.signal,
            redirect: 'follow',
        });
        const body = res.ok ? await res.text() : '';

        // A page may be framed when it says nothing that forbids it. Both headers count:
        // X-Frame-Options (DENY / SAMEORIGIN) and the CSP frame-ancestors list.
        const xfo = (res.headers.get('x-frame-options') || '').toLowerCase();
        const csp = (res.headers.get('content-security-policy') || '');
        const frameAncestors = /frame-ancestors([^;]*)/i.exec(csp)?.[1] || '';
        const ancestors = frameAncestors.replace(/'/g, '').trim();

        let frameable = true;
        let frameNote = '';
        if (xfo === 'deny') {
            frameable = false;
            frameNote = 'The provider sends "X-Frame-Options: DENY" — it does not allow its pages to be shown inside another site.';
        } else if (xfo === 'sameorigin') {
            frameable = false;
            frameNote = 'The provider sends "X-Frame-Options: SAMEORIGIN" — it only shows its pages inside its own site.';
        } else if (ancestors && !/\*|self/i.test(ancestors)) {
            frameable = false;
            frameNote = `The provider allows its pages to be framed only by: ${ancestors}.`;
        }

        return { ok: res.ok, status: res.status, frameable, frameNote, body };
    } catch (err: any) {
        return { ok: false, status: 0, frameable: false, frameNote: 'The provider did not answer.', body: '' };
    } finally {
        clearTimeout(timer);
    }
};

/**
 * The HTML entities a page may carry. One pass, so that an entity inside an entity
 * is never decoded twice.
 *
 * The names are built from character codes: a literal entity name in the source would
 * be read as the character it stands for, and the decoder would decode nothing.
 */
const AMP = String.fromCharCode(38);
const SEMI = String.fromCharCode(59);

const ENTITIES: Record<string, string> = {
    [AMP + 'amp' + SEMI]: AMP,
    [AMP + 'lt' + SEMI]: '<',
    [AMP + 'gt' + SEMI]: '>',
    [AMP + 'quot' + SEMI]: '"',
    [AMP + 'apos' + SEMI]: "'",
    [AMP + 'nbsp' + SEMI]: ' ',
};

// The entity names, followed by their separator. The numeric forms are written as a
// character class and not as a shorthand, so that the string that is built here is the
// pattern that is meant.
//
// rule: the sign and the hash of a numeric form belong INSIDE the group, because the
// group already sits behind the sign that every entity starts with.
const ENTITY_RE = new RegExp(
    AMP + '(?:amp|lt|gt|quot|apos|nbsp|#' + '[0-9]+|#' + 'x[0-9a-f]+);',
    'gi',
);

const decodeEntities = (s: string) => s.replace(ENTITY_RE, (m) => {
    const known = ENTITIES[m] ?? ENTITIES[m.toLowerCase()];
    if (known !== undefined) return known;
    // The numeric forms of the apostrophe and the quote.
    const num = new RegExp('^' + AMP + '#([0-9]+);$').exec(m);
    if (num) return String.fromCharCode(Number(num[1]));
    const hex = new RegExp('^' + AMP + '#x([0-9a-f]+);$', 'i').exec(m);
    if (hex) return String.fromCharCode(parseInt(hex[1], 16));
    return m;
});

/**
 * Some pages carry their text twice encoded: an apostrophe written as "'"
 * arrives as "'" after one pass. The pages of the Indian laboratories do this, so
 * the text is read until it stops changing — at most three passes.
 */
const decodeFully = (s: string): string => {
    let out = s;
    for (let i = 0; i < 3; i++) {
        const next = decodeEntities(out);
        if (next === out) break;
        out = next;
    }
    return out;
};

/**
 * Put back the words that arrived broken.
 *
 * rule: some pages send their text as UTF-8 that was read as Latin-1 and written back as
 * UTF-8, twice over — so an alpha sign arrives as "ÃƒÅ½Ã‚Â±" and a quotation mark as
 * "ÃƒÂÃ¢â‚¬Å¾". The characters of the broken word are the bytes of the layer below it, so
 * taking those bytes and reading them as UTF-8 peels one layer off; three peels put the
 * word right. Only the words that show the marks of a broken reading are touched, so a
 * word that is already right stays right.
 */
const CP1252_BYTES: Record<string, number> = {
    '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87,
    'ˆ': 0x88, '‰': 0x89, 'Š': 0x8A, '‹': 0x8B, 'Œ': 0x8C, 'Ž': 0x8E, '‘': 0x91,
    '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98,
    '™': 0x99, 'š': 0x9A, '›': 0x9B, 'œ': 0x9C, 'ž': 0x9E, 'Ÿ': 0x9F,
};

/** The marks of a text that was read with the wrong encoding. */
const BROKEN_MARK = /[\u00C3\u00C2\u00CE\u00D0\u00D1][\u0080-\u00BF\u00C0-\u00FF]|\u00E2\u20AC|\u00C3\u0192|\u00C5\u00BD|\u00C3\u00A2|\u00C5\u00BE/;

export const fixMojibake = (text: string): string => {
    if (!text || !BROKEN_MARK.test(text)) return text;

    // One word at a time, so that a word that is already right is never touched.
    return text.split(/(\s+)/).map((word) => {
        if (!BROKEN_MARK.test(word)) return word;
        let current = word;
        for (let i = 0; i < 5; i++) {
            // The characters of the broken word are the bytes of the layer below it.
            const bytes: number[] = [];
            for (const ch of current) {
                const cp = ch.codePointAt(0) || 0;
                if (CP1252_BYTES[ch] !== undefined) bytes.push(CP1252_BYTES[ch]);
                else if (cp <= 0xFF) bytes.push(cp);
                else break;
            }
            if (bytes.length !== [...current].length) break;
            const next = Buffer.from(bytes).toString('utf8');
            // A word that turns into a question mark was not repaired.
            if (next === current || next.includes('�') || next.includes('?')) break;
            current = next;
            if (!BROKEN_MARK.test(current)) break;
        }
        return current;
    }).join('');
};

/** Strip a page to its readable text. The scripts and the style sheets carry no words. */
export const textOf = (html: string): string => {
    if (!html) return '';
    const s = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ');
    return fixMojibake(decodeFully(s))
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s*\n\s*\n+/g, '\n\n')
        .trim();
};

/** The text under a heading, up to the next heading of the same or a higher level. */
export const sectionOf = (html: string, heading: string, maxChars = 4000): string => {
    const text = textOf(html);
    const at = text.toLowerCase().indexOf(heading.toLowerCase());
    if (at < 0) return '';
    const rest = text.slice(at + heading.length);
    // The next heading starts a new section.
    const next = rest.search(/\n\s*\n?[A-Z][A-Za-z ]{3,60}\n/);
    const body = next > 0 ? rest.slice(0, next) : rest;
    return body.replace(/^\s*[:\-–]\s*/, '').trim().slice(0, maxChars);
};

// ─────────────────────────────────────────────────────────────
// PhET — the simulation pages and the metadata their page carries
// ─────────────────────────────────────────────────────────────

export const PHET_BASE = 'https://phet.colorado.edu';

export interface PhetSim {
    slug: string;
    title: string;
    description: string;
    learningGoals: string[];
    /** The one page that serves every language at once. */
    allLocalesUrl: string;
    /** The page in one language. */
    runUrlByLanguage: Record<string, string>;
    /** The languages the simulation exists in. */
    languages: string[];
    /** The provider's teacher guide (a PDF), when the page names one. */
    teacherGuideByLanguage: Record<string, string>;
    /** The licence the provider gives for the simulation. */
    licenseUrls: string[];
    /** The highest class the provider grades it for. */
    highGradeLevel?: number;
    /** The lowest class the provider grades it for. */
    lowGradeLevel?: number;
    /** The provider's subject words. */
    subjects: string[];
    /** The provider's own id. */
    id?: number;
}

/**
 * Read one PhET simulation. The simulation's own page carries a JSON record of the
 * simulation — its name, its description, what a student should learn from it, the page that
 * serves every language, the teacher guide and the licence. That record is the source; the
 * simulation page is then checked to see whether it may be framed.
 */
export const readPhetSimulation = async (slug: string): Promise<PhetSim | null> => {
    const page = await fetchPage(`${PHET_BASE}/en/simulations/${slug}`);
    if (!page.ok || !page.body) return null;

    // The record sits inside the page as JSON, with HTML entities around it.
    const raw = decodeEntities(page.body);

    const read = (field: string): string => {
        const m = new RegExp(`"${field}"\\s*:\\s*"([^"]*)"`).exec(raw);
        return m ? decodeEntities(m[1]) : '';
    };

    // The record of the languages. It is the only place where the per-language records
    // live, so the search is anchored to it — otherwise the "en" of the page's own
    // <html lang="en"> would be found first.
    const localizedAt = raw.indexOf('"localizedSimulations"');
    const localizedBlock = localizedAt >= 0 ? raw.slice(localizedAt) : '';

    // The English record: { "en": { description, downloadUrl, id, learningGoals, runUrl, ... } }
    const enBlock = /"en"\s*:\s*\{([\s\S]{0,4000}?)\}/.exec(localizedBlock);
    const block = enBlock ? enBlock[1] : '';

    const learningGoalsRaw = /"learningGoals"\s*:\s*"([\s\S]*?)"\s*,/.exec(block)?.[1] || '';
    const learningGoals = decodeEntities(learningGoalsRaw)
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .split(/\n|(?<=\.)\s{2,}/)
        .map(s => s.replace(/\s+/g, ' ').trim())
        .filter(s => s.length > 8);

    const allLocalesUrl = read('allLocalesSimURL') || '';

    // Every language the simulation exists in, with its own page and teacher guide.
    const runUrlByLanguage: Record<string, string> = {};
    const teacherGuideByLanguage: Record<string, string> = {};
    const languages: string[] = [];
    // The record of one language is short: it ends at the next language key.
    if (localizedBlock) {
        const langRe = /"([a-z]{2}(?:_[A-Z]{2})?)"\s*:\s*\{([\s\S]{0,2500}?)\}\s*(?:,|"\w+"\s*:|})/g;
        let m: RegExpExecArray | null;
        while ((m = langRe.exec(localizedBlock))) {
            const lang = m[1];
            const body = m[2];
            const run = /"runUrl"\s*:\s*"([^"]*)"/.exec(body)?.[1] || '';
            const guide = /"teachersGuide"\s*:\s*"([^"]*)"/.exec(body)?.[1] || '';
            if (run) { runUrlByLanguage[lang] = PHET_BASE + run; languages.push(lang); }
            if (guide) teacherGuideByLanguage[lang] = PHET_BASE + guide;
        }
    }

    const licenseUrls = (raw.match(/"licenseUrls"\s*:\s*\[([^\]]*)\]/)?.[1] || '')
        .split(',')
        .map(s => s.replace(/"/g, '').trim())
        .filter(Boolean);

    // The provider grades its simulations by school grade, from "K" (kindergarten) to
    // "12". The record holds the lowest and the highest grade the simulation is meant for.
    const gradeOf = (name: string): number | undefined => {
        const m = new RegExp('"' + name + '"\\s*:\\s*(\\d+)').exec(raw);
        const n = m ? Number(m[1]) : NaN;
        return Number.isFinite(n) ? n : undefined;
    };
    const high = gradeOf('highGradeLevel');
    const low = gradeOf('lowGradeLevel');

    const title = /"title"\s*:\s*"([^"]*)"/.exec(block)?.[1] || slug;
    const description = /"description"\s*:\s*"([\s\S]*?)"\s*,/.exec(block)?.[1] || '';

    return {
        slug,
        title: decodeEntities(title),
        description: decodeEntities(description)
            .replace(/\\"/g, '"').replace(/\\n/g, ' ').trim(),
        learningGoals,
        allLocalesUrl: allLocalesUrl ? PHET_BASE + allLocalesUrl : '',
        runUrlByLanguage,
        languages,
        teacherGuideByLanguage,
        licenseUrls,
        highGradeLevel: high,
        lowGradeLevel: low,
        subjects: [],
        id: Number(/"id"\s*:\s*(\d+)/.exec(block)?.[1] || '') || undefined,
    };
};

/** The PhET simulation page may be framed — checked, not assumed. */
export const checkPhetFrameable = async (url: string): Promise<{ frameable: boolean; note?: string }> => {
    const page = await fetchPage(url);
    if (!page.ok) return { frameable: false, note: 'The simulation page did not answer.' };
    return { frameable: page.frameable, note: page.frameNote };
};

// ─────────────────────────────────────────────────────────────
// Amrita Virtual Labs — NME ICT initiative of MHRD
// ─────────────────────────────────────────────────────────────

export const AMRITA_BASE = 'https://vlab.amrita.edu';

/** The pages one Amrita experiment is made of. The cnt parameter picks the page. */
export const AMRITA_PAGES: { cnt: number; part: LabPart }[] = [
    { cnt: 1, part: 'THEORY' },
    { cnt: 2, part: 'PROCEDURE' },
    { cnt: 3, part: 'SELF_EVAL' },
    { cnt: 4, part: 'SIMULATION' },
    { cnt: 5, part: 'ASSIGNMENT' },
    { cnt: 6, part: 'REFERENCE' },
    { cnt: 7, part: 'FEEDBACK' },
];

export interface AmritaPage {
    part: LabPart;
    url: string;
    ok: boolean;
    frameable: boolean;
    frameNote?: string;
    text: string;
    /** The page as it came, so a section can be read out of it. */
    body?: string;
}

/**
 * The pages of one Amrita experiment, as the experiment itself names them.
 *
 * rule: the laboratory does not use the same number for every part. A mechanics experiment
 * calls its theory "cnt=1" and its simulator "cnt=4", while a neurophysiology experiment
 * calls its theory "cnt=381" and its animation "cnt=1767". The numbers are therefore read
 * out of the experiment's own tab bar, which names every part and its number; the default
 * numbers are only a fallback for a page whose tab bar could not be read.
 */
export interface AmritaTabs {
    /** The cnt number of each part, as the experiment names it. */
    cnt: Partial<Record<LabPart, number>>;
    /** The parts the experiment's tab bar names, in the order the bar shows them. */
    tabs: { part: LabPart; label: string; cnt: number }[];
}

/** The part a tab label names. The laboratory writes the label in English. */
const partOfLabel = (label: string): LabPart | null => {
    const l = label.toLowerCase().replace(/&nbsp;/g, ' ').trim();
    if (/^theory$/.test(l)) return 'THEORY';
    if (/^procedure$/.test(l)) return 'PROCEDURE';
    if (/^self[\s-]*evaluation$/.test(l)) return 'SELF_EVAL';
    if (/^simulator$/.test(l)) return 'SIMULATION';
    if (/^animation$/.test(l)) return 'SIMULATION';
    if (/^assignment$/.test(l)) return 'ASSIGNMENT';
    if (/^reference$/.test(l)) return 'REFERENCE';
    if (/^feedback$/.test(l)) return 'FEEDBACK';
    return null;
};

/**
 * Read the tab bar of an Amrita experiment: which part of it is at which number.
 *
 * The bar is read from any page of the experiment that answers, so the numbers are the
 * experiment's own and never a list written by hand.
 */
export const readAmritaTabs = async (sub: number, brch: number, sim: number): Promise<AmritaTabs> => {
    const tabs: { part: LabPart; label: string; cnt: number }[] = [];
    const cnt: Partial<Record<LabPart, number>> = {};

    // Any part of the experiment shows the same tab bar, so the first page that answers
    // is enough. The procedure page is asked first because every experiment has one.
    const candidates = [2, 1, 3, 381, 4, 5, 6, 7];
    for (const c of candidates) {
        const page = await fetchPage(`${AMRITA_BASE}/?sub=${sub}&brch=${brch}&sim=${sim}&cnt=${c}`);
        if (!page.ok || !page.body) continue;

        // The tab bar: each entry is a link to "…&cnt=<number>" whose label is the name of
        // the part.
        const re = /<a\s+href="[^"]*?cnt=(\d+)"[^>]*>([\s\S]{0,600}?)<\/a>/gi;
        let m: RegExpExecArray | null;
        while ((m = re.exec(page.body)) !== null) {
            const number = Number(m[1]);
            if (!Number.isFinite(number)) continue;
            const label = (m[2].match(/tab_name"[^>]*>([^<]*)/i)?.[1] || m[2].match(/>([^<>]{2,30})<\/div>/i)?.[1] || '')
                .replace(/&nbsp;/g, ' ').trim();
            if (!label) continue;
            const part = partOfLabel(label);
            if (!part) continue;
            if (tabs.some(t => t.cnt === number)) continue;
            tabs.push({ part, label, cnt: number });
            // The first number of a part is the one the bar shows.
            if (cnt[part] === undefined) cnt[part] = number;
        }
        if (tabs.length) break;
    }

    // A page whose tab bar could not be read keeps the default numbers.
    for (const p of AMRITA_PAGES) if (cnt[p.part] === undefined) cnt[p.part] = p.cnt;

    return { cnt, tabs };
};

/**
 * The inner HTML of the div that carries the class, with the divs inside it counted so that
 * the text is not cut short at the first closing tag.
 */
const innerOfDiv = (html: string, className: string): string => {
    const start = new RegExp(`<div\\s+class="[^"]*${className}[^"]*"[^>]*>`, 'i').exec(html);
    if (!start) return '';
    let depth = 1;
    let i = start.index + start[0].length;
    const tag = /<(\/?)div\b[^>]*>/gi;
    tag.lastIndex = i;
    let m: RegExpExecArray | null;
    while ((m = tag.exec(html)) !== null) {
        if (m[1]) {
            depth--;
            if (depth === 0) return html.slice(i, m.index);
        } else {
            depth++;
        }
    }
    return html.slice(i);
};

/**
 * Extract the experiment's own theory text from an Amrita page, removing the navigation
 * chrome (the breadcrumb, the menu and the footer).
 *
 * rule: the chrome carries the names of the department and of the site ("Biotechnology and
 * Biomedical Engineering"), which belong to no experiment. Left in, they make every
 * experiment of a department look like it teaches the same thing.
 */
const extractAmritaText = (html: string): string => {
    // The content lives in a div with class "divContent" …
    const viaDiv = innerOfDiv(html, 'divContent');
    if (viaDiv && textOf(viaDiv).trim().length > 200) {
        return textOf(viaDiv);
    }
    // … or in the paragraphs the page writes with class "content".
    const viaPs = [...html.matchAll(/<p\s+class="[^"]*content[^"]*"[^>]*>([\s\S]*?)<\/p>/gi)]
        .map(m => textOf(m[1]).trim())
        .filter(Boolean);
    if (viaPs.length > 1) {
        return viaPs.join('\n\n');
    }
    return textOf(html);
};

/**
 * Read one Amrita experiment: its theory, its procedure, its questions. The provider names
 * its own pages with the cnt parameter, so each part is a real address a student can open.
 */
export const readAmritaExperiment = async (sub: number, brch: number, sim: number): Promise<{
    pages: AmritaPage[];
    title: string;
    realLabNotes: string[];
    safetyNotes: string[];
    materials: string[];
}> => {
    const pages: AmritaPage[] = [];
    let title = '';

    // The numbers of the parts are the experiment's own, read out of its tab bar.
    const tabs = await readAmritaTabs(sub, brch, sim);

    for (const p of AMRITA_PAGES) {
        const number = tabs.cnt[p.part] ?? p.cnt;
        const url = `${AMRITA_BASE}/?sub=${sub}&brch=${brch}&sim=${sim}&cnt=${number}`;
        const page = await fetchPage(url);
        if (!page.ok) { pages.push({ part: p.part, url, ok: false, frameable: false, text: '' }); continue; }
        const text = extractAmritaText(page.body);
        if (!title) {
            const t = /<title>([^<]*)/i.exec(page.body)?.[1] || '';
            title = decodeFully(t).split(':')[0].replace(/\(([^)]*)\)\s*$/, '').trim();
        }
        pages.push({
            part: p.part,
            url,
            ok: true,
            frameable: page.frameable,
            frameNote: page.frameNote,
            text,
            body: page.body,
        });
    }

    // The procedure page carries the provider's own notes on the real laboratory. The
    // heading is not the same on every experiment, so every heading the laboratory is
    // known to write is tried.
    const procedure = pages.find(p => p.part === 'PROCEDURE');
    const realLabNotes: string[] = [];
    const safetyNotes: string[] = [];
    const materials: string[] = [];

    if (procedure?.ok && procedure.text) {
        const REAL_LAB_HEADINGS = [
            'Performing Real Lab',
            'Differences Encountered in Real Laboratory',
            'Procedure for doing Real Lab',
            'Procedure for Real Laboratory',
            'Procedure for doing the real lab',
            'Performing the real lab',
        ];

        const procedureBody = procedure.body || '';

        /**
         * The block of the page that follows a heading, up to the next heading of the same
         * level. The page writes some of its sections as a list and some as paragraphs;
         * both are read.
         */
        const blockUnder = (heading: string): { items: string[]; paragraphs: string[] } => {
            const items: string[] = [];
            const paragraphs: string[] = [];
            const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const at = new RegExp(`<h([1-6])[^>]*>\\s*${escaped}\\s*<\\/h\\1>`, 'i').exec(procedureBody);
            if (!at) return { items, paragraphs };

            // The empty headings are only gaps on the page; they are taken out first so
            // that the next real heading is the one that ends the section.
            const rest = procedureBody.slice(at.index + at[0].length)
                .replace(/<h[1-6][^>]*>\s*(?:&nbsp;|&#160;|\s)*<\/h[1-6]>/gi, '');
            // A smaller heading is a step inside the section, not the end of it.
            const end = rest.search(new RegExp(`<h[1-${at[1]}]`, 'i'));
            const block = end > 0 ? rest.slice(0, end) : rest;

            for (const m of block.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
                const s = textOf(m[1]).replace(/^\s*[\d.)]+\s*/, '').trim();
                if (s) items.push(s);
            }
            for (const m of block.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
                const s = textOf(m[1]).replace(/^\s*[\d.)]+\s*/, '').trim();
                if (s.length > 15) paragraphs.push(s);
            }
            return { items, paragraphs };
        };

        // The notes of the real laboratory: the list the page writes under its heading,
        // or — when the page writes them as paragraphs — those paragraphs.
        for (const heading of REAL_LAB_HEADINGS) {
            const { items, paragraphs } = blockUnder(heading);
            if (items.length) { realLabNotes.push(...items); break; }
            if (paragraphs.length) { realLabNotes.push(...paragraphs); break; }
        }

        // A page that writes the notes as plain text under the heading is read the same way.
        if (!realLabNotes.length) {
            for (const heading of REAL_LAB_HEADINGS) {
                const realLab = sectionOf(procedure.text, heading, 5000);
                if (!realLab) continue;
                for (const line of realLab.split('\n')) {
                    const s = line.replace(/^\s*[\d.)]+\s*/, '').trim();
                    if (s.length > 20 && !realLabNotes.includes(s)) realLabNotes.push(s);
                }
                if (realLabNotes.length) break;
            }
        }

        // The help block of the procedure page is the provider's safety advice.
        const help = sectionOf(procedure.text, 'Help:', 2500);
        if (help) {
            for (const line of help.split('\n')) {
                const s = line.replace(/^\s*[\d.)]+\s*/, '').trim();
                if (s.length > 20) safetyNotes.push(s);
            }
        }

        // The components of the real experiment: what the student must have on the bench.
        // The page writes them as a list or as one paragraph of comma-separated names.
        const components = blockUnder('Components:');
        for (const item of components.items) materials.push(item);
        for (const paragraph of components.paragraphs) {
            // One paragraph may name several things, separated by commas.
            for (const piece of paragraph.split(/,\s*|\s+and\s+/i)) {
                const s = piece.replace(/[.;]$/, '').trim();
                if (s.length > 2 && s.length < 90) materials.push(s);
            }
        }
    }

    return { pages, title, realLabNotes, safetyNotes, materials };
};

// ─────────────────────────────────────────────────────────────
// National Virtual Laboratory of India — MHRD + IIT
// ─────────────────────────────────────────────────────────────

export const NVL_BASE = 'https://vlab.co.in';

/**
 * The pages one National Virtual Lab experiment is made of.
 *
 * rule: the running simulation is not at "simulation.html" — that page holds the menu of
 * the site and a frame. The simulation itself is at "simulation/index.html".
 */
export const NVL_PAGES: { file: string; part: LabPart }[] = [
    { file: 'theory.html', part: 'THEORY' },
    { file: 'procedure.html', part: 'PROCEDURE' },
    { file: 'pretest.html', part: 'PRETEST' },
    { file: 'posttest.html', part: 'POSTTEST' },
    { file: 'references.html', part: 'REFERENCE' },
    { file: 'simulation/index.html', part: 'SIMULATION' },
];

export interface NvlPage {
    part: LabPart;
    url: string;
    ok: boolean;
    frameable: boolean;
    frameNote?: string;
    text: string;
    /** The page as it came, so a section can be read out of it. */
    body?: string;
}

/**
 * Extract the experiment's own text from a National Virtual Lab page, removing the menu,
 * the footer and the "how this lab is built" panel.
 *
 * rule: the chrome carries the name of the discipline ("Biotechnology and Biomedical
 * Engineering"), which belongs to no experiment. Left in, it makes every experiment of a
 * discipline look like it teaches the same thing.
 */
const extractNvlText = (html: string): string => {
    const viaContent = innerOfDiv(html, 'vlabs-page-content');
    if (viaContent && textOf(viaContent).trim().length > 40) {
        return textOf(viaContent);
    }
    return textOf(html);
};

/** Read one National Virtual Lab experiment and its pages. */
export const readNvlExperiment = async (labHost: string, slug: string): Promise<{ pages: NvlPage[]; title: string }> => {
    const base = `https://${labHost}/exp/${slug}/`;
    const pages: NvlPage[] = [];
    let title = '';

    for (const p of NVL_PAGES) {
        const url = base + p.file;
        const page = await fetchPage(url);
        if (!page.ok) { pages.push({ part: p.part, url, ok: false, frameable: false, text: '' }); continue; }
        const text = extractNvlText(page.body);
        if (!title) {
            const h = /<h[12][^>]*>([\s\S]{0,200}?)<\/h[12]>/i.exec(page.body)?.[1] || '';
            title = textOf(h).trim();
        }
        pages.push({ part: p.part, url, ok: true, frameable: page.frameable, frameNote: page.frameNote, text, body: page.body });
    }

    return { pages, title };
};

/**
 * The real laboratory of a National Virtual Lab experiment, read out of its procedure page.
 *
 * The page writes the things the experiment needs under a "Materials Required" heading and
 * the steps of the experiment under a "Procedure" heading, each as a list of its own. Those
 * are the words of the real laboratory: what the student must have on the bench, and what
 * the student must do. Nothing is added to them.
 */
export const nvlRealLabOf = (procedureBody: string, procedureText: string): {
    materials: string[]; steps: string[]; safety: string[];
} => {
    const materials: string[] = [];
    const steps: string[] = [];
    const safety: string[] = [];

    /**
     * The list that follows a heading. The pages of the laboratory write their sections in
     * three ways: as a heading with an id and a list after it, as a paragraph that says
     * "Procedure:" and a list after that, and as a heading with the steps as paragraphs
     * that begin with a bullet. All three are read.
     */
    const listAfter = (headingId: string): string[] => {
        if (!procedureBody) return [];
        const items: string[] = [];

        // The heading with its own id.
        const headingAt = new RegExp(`<h[1-6][^>]*id=["']${headingId}["'][^>]*>`, 'i').exec(procedureBody);
        if (headingAt) {
            // The empty headings are only gaps on the page; they are taken out first so
            // that the next real heading is the one that ends the section.
            const rest = procedureBody.slice(headingAt.index + headingAt[0].length)
                .replace(/<h[1-6][^>]*>\s*(?:&nbsp;|&#160;|\s)*<\/h[1-6]>/gi, '');
            // The section ends where the next heading of the same level begins. A smaller
            // heading (<h4>) is a sub-step inside the section, not the end of it.
            const end = rest.search(/<h[1-3][\s>]/i);
            const block = end > 0 ? rest.slice(0, end) : rest;
            // The list, and the paragraphs that are written as steps.
            for (const m of block.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
                const t = textOf(m[1]).trim();
                if (t) items.push(t);
            }
            if (!items.length) {
                for (const m of block.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
                    // The step begins with the bullet the page wrote.
                    const t = textOf(m[1]).trim().replace(/^[•‣*\-–—▪●]\s*/, '').trim();
                    if (t.length >= 12) items.push(t);
                }
            }
            if (items.length) return items;
        }

        // The paragraph that names the section, with a list after it.
        const paraAt = new RegExp(`<p[^>]*>\\s*${headingId.replace(/-/g, '\\s*')}\\s*:?\\s*<\\/p>`, 'i').exec(procedureBody);
        if (paraAt) {
            const rest = procedureBody.slice(paraAt.index + paraAt[0].length);
            const end = rest.search(/<h[1-3][^>]*>\s*(?:&nbsp;|\s)*<\/h[1-3]>|<h[1-3][\s>]/i);
            const block = end > 0 ? rest.slice(0, end) : rest;
            for (const m of block.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
                const t = textOf(m[1]).trim();
                if (t) items.push(t);
            }
            if (items.length) return items;
        }

        return items;
    };

    for (const item of listAfter('materials-required')) {
        if (item.length < 2 || item.length > 250) continue;
        materials.push(item);
    }

    for (const item of listAfter('procedure')) {
        // The page writes the bullet of the step at the start of the line; it is not a word.
        const text = item.trim().replace(/^[•‣*\-–—▪●]\s*/, '').trim();
        if (text.length < 12 || text.length > 600) continue;
        steps.push(text);
        if (/wear|gloves|goggles|caution|do not|never|ventilat|fume|wash|dispose|avoid|steril/i.test(text)) safety.push(text);
    }

    // A page that does not give its lists by id still gives the same words as plain lines.
    if (!materials.length && !steps.length) {
        const text = procedureText || textOf(procedureBody);
        const lines = text.split('\n').map(l => l.replace(/^\s*[\d.)]+\s*/, '').trim()).filter(Boolean);
        let inMaterials = false, inProcedure = false;
        for (const line of lines) {
            if (/^materials required:?$/i.test(line)) { inMaterials = true; inProcedure = false; continue; }
            if (/^procedure:?$/i.test(line)) { inMaterials = false; inProcedure = true; continue; }
            if (/community links|sakshat|outreach|faq|contact|agpl|creative commons|references|feedback|phone:|email:/i.test(line)) { inMaterials = false; inProcedure = false; continue; }
            if (inMaterials && line.length >= 2 && line.length <= 250) materials.push(line);
            if (inProcedure && line.length >= 12 && line.length <= 600) {
                steps.push(line);
                if (/wear|gloves|goggles|caution|do not|never|ventilat|fume|wash|dispose|avoid|steril/i.test(line)) safety.push(line);
            }
        }
    }

    return { materials: materials.slice(0, 24), steps: steps.slice(0, 40), safety: safety.slice(0, 12) };
};

/**
 * The theory of a National Virtual Lab experiment, without the menu of the page.
 *
 * The page opens with the name of the laboratory, its list of experiments and the menu of
 * the site; the theory itself starts after that. The part that is left is what the student
 * has to read.
 */
export const nvlTheoryOf = (theoryText: string, title: string): string => {
    if (!theoryText) return '';
    let out = theoryText;
    // The page opens with the menu of the site, which names the parts of the experiment
    // ("Aim", "Theory", "Pretest"…). The menu is written twice; the theory starts after
    // the second time, where the name of the experiment is followed by its own heading.
    const aims = [...out.matchAll(/\n\s*Aim\s*\n/gi)].map(m => m.index || 0);
    if (aims.length >= 2) out = out.slice(aims[1] + 4);
    else if (aims.length === 1) out = out.slice(aims[0] + 4);
    else {
        const at = title ? out.toLowerCase().indexOf(title.toLowerCase()) : -1;
        if (at > 0) out = out.slice(at + title.length);
    }
    // The footer of the site.
    const footer = out.search(/\n\s*Community Links\s*\n/i);
    if (footer > 0) out = out.slice(0, footer);
    // The name of the experiment is followed by its own heading — that is where the
    // theory of the experiment begins.
    if (title) {
        const at = out.toLowerCase().indexOf(title.toLowerCase());
        if (at >= 0) {
            const after = out.slice(at + title.length);
            const heading = after.search(/\n\s*(Principle|Theory|Aim|Background|Introduction)\b/i);
            if (heading >= 0) out = after.slice(heading);
        }
    }
    return out.replace(/\n{3,}/g, '\n\n').trim();
};

/**
 * The theory of an Amrita experiment, without the menu of the site.
 *
 * The page opens with the menu of the laboratory, the path of the experiment and the list
 * of its parts; the theory itself starts at the "Aim" of the experiment.
 */
export const amritaTheoryOf = (theoryText: string): string => {
    if (!theoryText) return '';
    let out = theoryText;
    const aim = out.search(/\n\s*Aim\s*:/i);
    if (aim > 0) out = out.slice(aim);
    return out.replace(/\n{3,}/g, '\n\n').trim();
};

/**
 * The equations of an Amrita experiment.
 *
 * The laboratory writes its equations as pictures, and the picture carries the equation as
 * MathML in its description. MathML says what every part of the equation is, so the
 * equation can be written out as a line of text — the words of the provider, nothing of
 * our own.
 */
export const mathmlToText = (xml: string): string => {
    if (!xml) return '';
    let s = xml;
    // The wrapper and the parts that say nothing about the value.
    s = s.replace(/<math[^>]*>/gi, ' ').replace(/<\/math>/gi, ' ');
    s = s.replace(/<semantics[^>]*>/gi, ' ').replace(/<\/semantics>/gi, ' ');
    s = s.replace(/<annotation[^>]*>[\s\S]*?<\/annotation>/gi, ' ');

    // A fraction: the top over the bottom.
    s = s.replace(/<mfrac[^>]*>([\s\S]*?)<\/mfrac>/gi, (_, inner: string) => {
        const parts = inner.split(/<mrow[^>]*>|<\/mrow>/i);
        return `(${mathmlToText(parts[0] || '')}) / (${mathmlToText(parts[1] || '')})`;
    });
    // A square root.
    s = s.replace(/<msqrt[^>]*>([\s\S]*?)<\/msqrt>/gi, (_, inner: string) => `sqrt(${mathmlToText(inner)})`);
    // A power: the base to the exponent.
    s = s.replace(/<msup[^>]*>([\s\S]*?)<\/msup>/gi, (_, inner: string) => {
        const m = inner.match(/^([\s\S]*?)<mrow[^>]*>([\s\S]*?)<\/mrow>/i);
        if (!m) return mathmlToText(inner);
        return `${mathmlToText(m[1])}^(${mathmlToText(m[2])})`;
    });
    // A subscript.
    s = s.replace(/<msub[^>]*>([\s\S]*?)<\/msub>/gi, (_, inner: string) => {
        const m = inner.match(/^([\s\S]*?)<mrow[^>]*>([\s\S]*?)<\/mrow>/i);
        if (!m) return mathmlToText(inner);
        return `${mathmlToText(m[1])}_(${mathmlToText(m[2])})`;
    });
    // The brackets of a group.
    s = s.replace(/<mfenced[^>]*>([\s\S]*?)<\/mfenced>/gi, (_, inner: string) => `(${mathmlToText(inner)})`);

    // An operator, a number, a letter.
    s = s.replace(/<mo[^>]*>([\s\S]*?)<\/mo>/gi, (_, t: string) => ` ${t} `);
    s = s.replace(/<mi[^>]*>([\s\S]*?)<\/mi>/gi, (_, t: string) => t);
    s = s.replace(/<mn[^>]*>([\s\S]*?)<\/mn>/gi, (_, t: string) => t);
    // What is left of the markup.
    s = s.replace(/<[^>]+>/g, ' ');
    // The entities of the page.
    s = s.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)));
    s = s.replace(/&nbsp;/g, ' ').replace(/</g, '<').replace(/>/g, '>').replace(/&/g, '&');
    return s.replace(/\s+/g, ' ').trim();
};

/**
 * The equations of an Amrita page, read out of the pictures that carry them.
 *
 * The picture holds the equation as MathML, but the page wrote it with the wrong reading,
 * so the marks of the MathML arrive broken. One pass of the repair puts them right.
 */
export const amritaEquationsOf = (pageBody: string): string[] => {
    if (!pageBody) return [];
    const out: string[] = [];
    for (const m of pageBody.matchAll(/<img[^>]*alt="([^"]*)"[^>]*>/gi)) {
        const alt = m[1];
        if (!/math/i.test(alt)) continue;
        const fixed = fixMojibake(alt);
        // The marks of MathML, once the page's own entities are undone.
        const xml = decodeFully(fixed)
            .replace(/[«»]/g, (c) => (c === '«' ? '<' : '>'))
            .replace(/¨/g, '"')
            .replace(/§/g, '&');
        if (!/<math/i.test(xml)) continue;
        const text = mathmlToText(xml);
        // An equation, not a picture of nothing.
        if (!text || text.length < 3) continue;
        if (!/[a-zA-Z0-9]/.test(text)) continue;
        if (out.includes(text)) continue;
        out.push(text);
    }
    return out.slice(0, 12);
};
export const formulasIn = (text: string): { expression: string; symbols: { symbol: string; meaning: string }[] }[] => {
    if (!text) return [];
    const out: { expression: string; symbols: { symbol: string; meaning: string }[] }[] = [];

    // The page keeps its equations in their own lines, but a line break can fall inside an
    // equation, so the lines are joined back before they are read.
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

    const isEquation = (line: string): boolean => {
        if (line.length < 6 || line.length > 220) return false;
        if (!line.includes('=')) return false;
        if (!/[a-zA-Z]/.test(line) || !/[0-9]/.test(line)) return false;
        if (/https?:|www\.|@|<|>|\{|\}/.test(line)) return false;
        // A sentence, not an equation.
        if (/\.\s|\bthe\b|\bis\b|\bare\b|\bwhen\b|\bwhich\b|\bthis\b|\bfrom\b/i.test(line)) return false;
        // An equation with nothing on one side of the "=" is a broken line of an equation.
        const [left, right] = line.split('=');
        if (!left.trim() || !right.trim()) return false;
        return true;
    };

    // An equation may be written over two lines: "Generation Time = (Time in minutes…"
    // then "= 90-60". They are joined back into one.
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.includes('=')) continue;
        if (!isEquation(line) && !line.trim().endsWith('=')) continue;

        let expression = line;
        // The next line continues the equation when it starts with "=".
        if (!isEquation(line) || !expression.split('=')[1]?.trim()) {
            const next = lines[i + 1];
            if (next && next.trim().startsWith('=')) {
                expression = `${line} ${next.trim()}`;
                i++;
            }
        }
        if (!isEquation(expression)) continue;
        if (out.some(f => f.expression === expression)) continue;
        out.push({ expression, symbols: [] });
        if (out.length >= 12) break;
    }

    // The symbols the page defines: "Let No = the initial population number".
    for (const line of lines) {
        const m = /^(?:Let\s+)?([A-Za-z][A-Za-z₀-ₜ]*)\s*=\s*(?:the\s+)?(.{3,90})$/.exec(line);
        if (!m) continue;
        const symbol = m[1];
        const meaning = m[2].replace(/[.;]$/, '').trim();
        if (!meaning || /[=+*]/.test(meaning.slice(0, 4))) continue;
        const existing = out.find(f => f.symbols.some(s => s.symbol === symbol));
        if (existing) { if (!existing.symbols.some(s => s.symbol === symbol)) existing.symbols.push({ symbol, meaning }); }
        else out.push({ expression: '', symbols: [{ symbol, meaning }] });
    }

    return out.filter(f => f.expression || f.symbols.length);
};