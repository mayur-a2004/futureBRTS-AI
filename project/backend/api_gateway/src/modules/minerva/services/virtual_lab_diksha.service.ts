// The virtual labs the Government of India publishes inside its own textbooks.
//
// On DIKSHA (diksha.gov.in, Ministry of Education) every chapter of the official textbook
// carries a section called "Virtual Lab Content". Each entry in that section is a full
// experiment written by the government for that chapter, and it holds four parts:
//
//   Theory          the theory of the experiment, as a PDF
//   Procedure       the steps of the experiment, as a PDF
//   Simulation      the experiment itself, as a web simulation DIKSHA serves live
//   Self-evaluation the questions the student answers, as a package
//
// These are the labs of the chapter they sit in — the link is the government's own, not a
// guess made by comparing words. That is why this catalogue is the answer to "which labs
// belong to this class": the chapter says so.
//
// rule: nothing here is written by hand. Every lab, every part and every chapter comes from
// DIKSHA's own hierarchy. A part that DIKSHA does not publish is simply not there.

import { logger } from '../../../shared/utils/logger';
import VirtualLab, { ILabSyllabusRef } from '../models/virtual_lab.model';
import { findTextbooks, bookUrl } from '../curriculum/diksha';

const UA = 'FutureBuilderAI/1.0 (education assistant; reads public data feeds)';
const TIMEOUT = 30000;

/** The subject a class is taught in, as DIKSHA names the textbooks. */
const SUBJECTS_BY_CLASS: Record<number, string[]> = {
    1: ['mathematics', 'environmental studies'],
    2: ['mathematics', 'environmental studies'],
    3: ['mathematics', 'environmental studies'],
    4: ['mathematics', 'environmental studies'],
    5: ['mathematics', 'environmental studies'],
    6: ['science', 'mathematics'],
    7: ['science', 'mathematics'],
    8: ['science', 'mathematics'],
    9: ['science', 'mathematics'],
    10: ['science', 'mathematics'],
    11: ['physics', 'chemistry', 'biology', 'mathematics'],
    12: ['physics', 'chemistry', 'biology', 'mathematics'],
};

const BOARDS = ['CBSE', 'NCERT'];
const MEDIUM = 'english';

/** The parts of a lab, as DIKSHA names them. */
export type DikshaPart = 'THEORY' | 'PROCEDURE' | 'SIMULATION' | 'SELF_EVAL' | 'REFERENCE';

export interface DikshaLabPart {
    part: DikshaPart;
    /** The name DIKSHA gave the part. */
    name: string;
    /** The address of the part. */
    url: string;
    /** The kind of file: a PDF, a web simulation, a package. */
    kind: 'pdf' | 'html' | 'package';
}

export interface DikshaLab {
    /** DIKSHA's own id of the lab. */
    id: string;
    name: string;
    /** The description the government wrote for the lab. */
    description: string;
    parts: DikshaLabPart[];
    /** Who wrote it. */
    author: string;
    /** The copyright the government holds. */
    copyright: string;
}

export interface DikshaChapterLab {
    class: string;
    subject: string;
    chapterNumber: number;
    chapterTitle: string;
    chapterId: string;
    sourceUrl: string;
    lab: DikshaLab;
}

const getJson = async (url: string): Promise<any | null> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
        const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
        if (!res.ok) return null;
        return await res.json().catch(() => null);
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
};

/**
 * The number and the title the board wrote in a chapter's own name.
 */
const splitChapterName = (name: string, fallback: number): { number: number; title: string } => {
    const s = String(name || '').trim();
    const m = s.match(/^(?:chapter|ch\.?|unit|lesson|પાઠ|प्रकरण|अध्याय|પ્રકરણ)?\s*(\d{1,2})\s*[-.:)\s]\s*(.+)$/i);
    if (m) return { number: Number(m[1]), title: m[2].trim() };
    return { number: fallback, title: s };
};

/** The book of a class and subject that is the class's own textbook. */
const classTextbooks = async (cls: number, subject: string) => {
    const books = await findTextbooks({ boards: BOARDS, medium: MEDIUM, grade: `Class ${cls}`, subject });
    const own = books.filter(b =>
        b.grades.length === 1 && b.subjects.length === 1 &&
        !/sathi|with|teacher|shikshak|workbook|practice|activity|comic|question|exemplar|bridge|setu|handbook/i.test(b.name),
    );
    return own[0] || books[0] || null;
};

/**
 * The part of a lab, read out of the name DIKSHA gave it.
 *
 * The names are the government's own: "Theory-Monocot and Dicot Plants", "Procedure -
 * Monocot and Dicot plants", "Simulation - Monocot and Dicot plants".
 */
const partOfName = (name: string): DikshaPart | null => {
    const n = String(name || '').toLowerCase().trim();
    if (/^simulation\b/.test(n)) return 'SIMULATION';
    if (/^procedure\b/.test(n)) return 'PROCEDURE';
    if (/^theory\b/.test(n)) return 'THEORY';
    if (/^self[\s-]*evaluation\b/.test(n)) return 'SELF_EVAL';
    if (/^reference|^references\b/.test(n)) return 'REFERENCE';
    return null;
};

/** The kind of file a part is, from the mime type DIKSHA gives it. */
const kindOf = (mime: string): 'pdf' | 'html' | 'package' => {
    const m = String(mime || '').toLowerCase();
    if (m.includes('pdf')) return 'pdf';
    if (m.includes('html-archive') || m.includes('html')) return 'html';
    return 'package';
};

/**
 * The address a simulation is served at.
 *
 * DIKSHA keeps the simulation as a zip on its own store, but it also serves the unpacked
 * simulation as a web page, and that page is the live experiment. It is read from the
 * content's own record, so the address is the government's, never written by hand.
 */
const simulationUrlOf = (content: any): string => {
    const preview = String(content?.previewUrl || content?.streamingUrl || '').trim();
    if (preview) return `${preview}/index.html`;
    return '';
};

/**
 * Read one lab of one chapter: its four parts and the description the government wrote.
 */
const readLab = async (labId: string): Promise<DikshaLab | null> => {
    const json = await getJson(`https://diksha.gov.in/api/course/v1/hierarchy/${encodeURIComponent(labId)}`);
    if (!json) return null;
    const content = json?.result?.content;
    if (!content) return null;

    const parts: DikshaLabPart[] = [];
    for (const child of (content.children || [])) {
        const part = partOfName(child.name);
        if (!part) continue;
        const mime = String(child.mimeType || '');
        // The simulation is served as a live web page; the rest are files on the store.
        const url = part === 'SIMULATION'
            ? simulationUrlOf(child)
            : String(child.artifactUrl || '');
        if (!url) continue;
        parts.push({ part, name: String(child.name || '').trim(), url, kind: kindOf(mime) });
    }
    if (!parts.length) return null;

    return {
        id: labId,
        name: String(content.name || '').trim(),
        description: String(content.description || '').trim(),
        parts,
        author: String(content.author || '').trim(),
        copyright: String(content.copyright || '').trim(),
    };
};

/**
 * The labs of every chapter of every class, as DIKSHA publishes them.
 *
 * The chapter is the unit: the lab belongs to the chapter the government put it under, and
 * the class is the class of the textbook that chapter is in.
 */
export const readDikshaChapterLabs = async (): Promise<DikshaChapterLab[]> => {
    const out: DikshaChapterLab[] = [];

    for (const cls of Object.keys(SUBJECTS_BY_CLASS).map(Number)) {
        for (const subject of SUBJECTS_BY_CLASS[cls]) {
            try {
                const book = await classTextbooks(cls, subject);
                if (!book) continue;

                const bookJson = await getJson(`https://diksha.gov.in/api/course/v1/hierarchy/${encodeURIComponent(book.identifier)}`);
                const units = (bookJson?.result?.content?.children || [])
                    .filter((u: any) => (u.contentType || u.primaryCategory || '').toLowerCase().includes('textbookunit') || u.mimeType === 'application/vnd.ekstep.content-collection')
                    .sort((a: any, b: any) => (a.index || 0) - (b.index || 0));

                const url = bookUrl(book.identifier);
                let count = 0;

                for (const [i, unit] of units.entries()) {
                    const raw = String(unit.name || '').trim();
                    if (!raw) continue;
                    const { number, title } = splitChapterName(raw, i + 1);

                    // The section the board used for the labs of this chapter.
                    const labSection = (unit.children || []).find((s: any) => /virtual\s*lab/i.test(String(s.name || '')));
                    if (!labSection) continue;

                    for (const item of (labSection.children || [])) {
                        const lab = await readLab(String(item.identifier || ''));
                        if (!lab) continue;
                        out.push({
                            class: `Class ${cls}`,
                            subject,
                            chapterNumber: number,
                            chapterTitle: title || `Chapter ${number}`,
                            chapterId: String(unit.identifier || ''),
                            sourceUrl: url,
                            lab,
                        });
                        count++;
                    }
                }
                if (count) logger.info(`[VirtualLab] ${book.name}: ${count} labs of the government`);
            } catch (e: any) {
                logger.warn(`[VirtualLab] DIKSHA did not answer for Class ${cls} ${subject}: ${e?.message || e}`);
            }
            await new Promise(r => setTimeout(r, 250));
        }
    }

    logger.info(`[VirtualLab] the textbooks hold ${out.length} labs of the government`);
    return out;
};

/**
 * The text of a PDF the government published — the theory or the procedure of a lab.
 *
 * The PDF is read with the same reader the rest of the application uses, and only its
 * words are kept.
 */
export const readPdfText = async (url: string, maxChars = 12000): Promise<string> => {
    if (!url) return '';
    try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 30000);
        const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) return '';
        const buf = Buffer.from(await res.arrayBuffer());
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const pdfParse = require('pdf-parse');
        const parsed = await pdfParse(buf);
        return String(parsed?.text || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, maxChars);
    } catch {
        return '';
    }
};

/**
 * The materials a lab needs and the safety rules it carries, read out of its procedure.
 *
 * rule: the procedure of the government is written in sections — "Materials Required",
 * "Real Lab Procedure", "Observations", "Conclusion". The materials are the bullet points
 * under the heading about the materials; the steps are the numbered lines under the
 * heading about the procedure. Nothing else is taken, so a heading or a sentence of the
 * conclusion is never shown as a thing on the bench.
 */
const SECTIONS: { head: RegExp; key: 'materials' | 'steps' }[] = [
    { head: /^(materials?\s*(required|needed)?|components?|apparatus|chemicals?|requirements?)\s*[:\-–]?$/i, key: 'materials' },
    { head: /^(real\s*lab\s*procedure|procedure|steps?)\s*[:\-–]?$/i, key: 'steps' },
];

const materialsAndSafety = (procedure: string): { materials: string[]; safety: string[]; steps: string[] } => {
    const materials: string[] = [];
    const safety: string[] = [];
    const steps: string[] = [];

    // A heading of the document: a short line with no full stop.
    const isHeading = (l: string) => l.length < 70 && !/[.!?]$/.test(l) && /^[A-Z0-9]/.test(l);

    let current: 'materials' | 'steps' | null = null;
    for (const raw of procedure.split('\n')) {
        const line = raw.trim();
        if (!line) continue;

        const section = SECTIONS.find(s => s.head.test(line));
        if (section) { current = section.key; continue; }
        // Any other heading ends the section that was being read.
        if (isHeading(line)) { current = null; continue; }

        const clean = line.replace(/^[•‣*•]\s*/, '').replace(/^\d+[.)]\s*/, '').trim();
        if (!clean) continue;

        if (current === 'materials' && clean.length < 120) materials.push(clean);
        if (current === 'steps' && clean.length > 15 && clean.length < 400) steps.push(clean);
    }

    const SAFETY_WORDS = /wear|gloves|goggles|caution|do not|don't|never|ventilat|fume|wash|dispose|avoid|careful|prevent|hazard|burn|fire/i;
    for (const line of procedure.split('\n')) {
        const clean = line.trim();
        if (SAFETY_WORDS.test(clean) && clean.length > 20 && clean.length < 300) safety.push(clean);
    }

    return {
        materials: Array.from(new Set(materials)).slice(0, 16),
        safety: Array.from(new Set(safety)).slice(0, 12),
        steps: steps.slice(0, 20),
    };
};

/**
 * The subject a lab of the science book of a class teaches.
 *
 * rule: the textbook of classes 6 to 10 has one science book that holds the physics, the
 * chemistry and the biology of those classes. The subject of a lab inside it is read from
 * the lab's own words — its name and its theory — and a lab whose subject cannot be read
 * stays "science" rather than being put into a subject it does not belong to.
 */
const subjectOf = (title: string, theory: string): string => {
    const words = `${title} ${theory}`.toLowerCase();

    const biology = /\b(cell|cells|photosynthes|chloroph|plant|plants|leaf|leaves|root|roots|flower|flower|seed|seeds|pollen|stamen|pistil|animal|animals|organism|organisms|tissue|tissues|organ|organs|system|systems|digest|respirat|circulat|blood|heart|neuron|neurone|nerve|nerves|brain|gene|genes|genetic|dna|rna|protein|proteins|enzyme|enzymes|evolution|ecolog|habitat|species|biodivers|reproduct|photosynthesis|mitosis|meiosis|microscope|slide|specimen|herbarium|classification|taxonomy|monocot|dicot|anatomy|physiology|food|nutrition|digestion|excretion|osmosis|diffusion|fermentation|antibiotic|bacteri|microorgan|culture|agar|gel|blot|plasmid|vector|chromosome|nucleu)/i;
    const physics = /\b(force|forces|motion|velocity|acceleration|momentum|gravity|weight|mass|energy|power|work|friction|tension|pressure|volume|temperature|heat|thermo|light|mirror|lens|refract|reflection|ray|rays|magnet|magnetic|electric|electro|current|circuit|resistance|voltage|ohm|wave|wave[s ]?on a string|oscillat|frequen|amplitude|sound|electricity|optics|shadow|lens|charge|atom|nuclear|radio|star|galax|planet|motion|projectile|pendulum|spring|pulley|lever|buoyan|density|speed|displacement|momentum|impulse|scalar|vector)/i;
    const chemistry = /\b(acid|acids|base|bases|alkali|ph\b|salt|salts|acidic|basic|neutral|reaction|reactions|reactant|product|products|compound|compounds|element|elements|mixture|mixtures|solution|solutions|solubility|solute|dissolv|precipitat|titration|indicator|indicators|molar|mole|moles|concentration|dilut|oxidation|reduction|redox|periodic|table|valency|isotope|polymer|hydrocarbon|organic|inorganic|ammonia|soap|detergent|chromatograph|electrolysis|alkalinity|hardness|breath|flame test|metal|non-metal|oxide|acid base|water of crystallization)/i;
    const mathematics = /\b(algebra|geometry|polygon|circle|angle|triangle|square|cube|rectangle|perimeter|area|volume|surface|fraction|fractions|decimal|percentage|ratio|probability|statistics|mean|median|mode|graph|coordinate|equation|equations|number|numbers|prime|divisib|multiple|factorial|integer|integer|remainder|pattern|pattern|symmetry|reflection|rotation|number line|place value|money|measurement|length|mass of|time|hour|minute|second|table|counting|place)/i;

    const scores = { biology: 0, physics: 0, chemistry: 0, mathematics: 0 };
    const count = (re: RegExp) => (words.match(new RegExp(re.source, 'gi')) || []).length;
    scores.biology = count(biology);
    scores.physics = count(physics);
    scores.chemistry = count(chemistry);
    scores.mathematics = count(mathematics);

    const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
    // Nothing to read: the lab stays a science lab.
    if (!best[1]) return 'science';
    return best[0];
};

/**
 * Write down the labs the government publishes inside its textbooks.
 *
 * Each row is one lab of one chapter. The chapter is the government's own link, so the class
 * of the row is the class of the textbook the chapter is in — that is the whole answer to
 * "which labs belong to this standard".
 */
export const syncDikshaChapterLabs = async (): Promise<{ saved: number; skipped: number }> => {
    const entries = await readDikshaChapterLabs();
    let saved = 0, skipped = 0;

    for (const e of entries) {
        const theoryPart = e.lab.parts.find(p => p.part === 'THEORY');
        const procedurePart = e.lab.parts.find(p => p.part === 'PROCEDURE');
        const simulationPart = e.lab.parts.find(p => p.part === 'SIMULATION');
        const selfEvalPart = e.lab.parts.find(p => p.part === 'SELF_EVAL');

        if (!theoryPart && !procedurePart && !simulationPart) { skipped++; continue; }

        const theory = theoryPart ? await readPdfText(theoryPart.url) : '';
        const procedure = procedurePart ? await readPdfText(procedurePart.url) : '';
        const { materials, safety, steps } = materialsAndSafety(procedure);

        const providers = e.lab.parts.map(p => ({
            provider: 'diksha' as const,
            providerLabId: `${e.chapterId}/${e.lab.id}/${p.part}`,
            // Each part keeps its own address, so the theory opens the theory of the
            // government and the procedure opens the procedure of the government.
            canonicalUrl: p.url,
            embedUrl: p.part === 'SIMULATION' ? p.url : (p.kind === 'html' ? p.url : ''),
            embeddable: p.part === 'SIMULATION' && !!p.url,
            embedNote: p.part === 'SIMULATION' ? '' : 'This part is a document of the government.',
            language: 'en',
            parts: [p.part],
        }));

        const refs: ILabSyllabusRef[] = [{
            class: e.class, subject: e.subject, chapterNumber: e.chapterNumber,
            chapterTitle: e.chapterTitle, chapterId: e.chapterId, sourceUrl: e.sourceUrl, match: 'DIKSHA_LAB',
        }];

        const description = (e.lab.description || theory || procedure).slice(0, 900);

        try {
            await VirtualLab.findOneAndUpdate(
                { labId: `diksha:${e.lab.id}` },
                {
                    $set: {
                        title: e.lab.name,
                        description,
                        primaryProvider: 'diksha',
                        providers,
                        learningGoals: [],
                        formulas: [],
                        mathChapterRefs: [],
                        realLabNotes: steps,
                        safetyNotes: safety,
                        materials,
                        subjects: [e.subject === 'science' ? subjectOf(e.lab.name, theory) : e.subject],
                        classRange: [String(Number(e.class.replace(/\D+/g, '')))],
                        syllabusRefs: refs,
                        keywords: e.lab.name.toLowerCase().split(/\s+/).filter(w => w.length > 2).slice(0, 12),
                        languages: ['en'],
                        language: 'en',
                        licenseUrls: [],
                        attribution: [e.lab.author, e.lab.copyright].filter(Boolean).join(' — ') || 'DIKSHA, Ministry of Education',
                        verifiedAt: new Date(),
                        status: 'ACTIVE',
                        lastError: '',
                        contentVersion: 1,
                    },
                },
                { upsert: true, new: true },
            );
            saved++;
        } catch (err: any) {
            skipped++;
            logger.warn(`[VirtualLab] could not write the lab ${e.lab.name}: ${err?.message || err}`);
        }
    }

    logger.info(`[VirtualLab] the labs of the government: ${saved} written, ${skipped} skipped`);
    return { saved, skipped };
};
