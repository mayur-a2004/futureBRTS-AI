// The chapters of the official textbooks, read from DIKSHA (diksha.gov.in, Ministry of
// Education), and the experiments that belong to them.
//
// The government publishes its own textbooks on DIKSHA. Under every chapter it lists the
// chapters' topics, and — for many chapters — the virtual labs the board itself put there
// under "Virtual Lab Content". That list is the government's own answer to the question
// "which experiment belongs to which chapter", so it is the first thing this service uses.
//
// When DIKSHA has no lab under a chapter, the experiment is tied to the chapter by what the
// experiment teaches: its own title and the words of its own pages are compared with the
// chapter's title and its topics. Nothing is guessed from a list written by hand.
//
// rule: a chapter is only written down when DIKSHA answered with it. A class the government
// has no textbook for keeps no chapters, and a student who picks it is told so.

import { logger } from '../../../shared/utils/logger';
import VirtualLab, { ILabSyllabusRef } from '../models/virtual_lab.model';
import { findTextbooks, chaptersOf, bookUrl } from '../curriculum/diksha';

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

/** The boards whose textbooks are read. CBSE schools teach from the NCERT books. */
const BOARDS = ['CBSE', 'NCERT'];
const MEDIUM = 'english';

/** The books of a class and subject that are the class's own textbook. */
const classTextbooks = async (cls: number, subject: string) => {
    const books = await findTextbooks({ boards: BOARDS, medium: MEDIUM, grade: `Class ${cls}`, subject });
    // The class textbook: one class, one subject, and not a teacher's guide, a workbook or
    // a practice book.
    const own = books.filter(b =>
        b.grades.length === 1 && b.subjects.length === 1 &&
        !/sathi|with|teacher|shikshak|workbook|practice|activity|comic|question|exemplar|bridge|setu|handbook/i.test(b.name),
    );
    return own[0] || books[0] || null;
};

/**
 * The number and the title the board wrote in a chapter's own name.
 *
 * "1-Real Numbers", "Chapter 3: Human Reproduction", "Chapter-10 WAVE OPTICS",
 * "Unit 4" → the number and the name without the number.
 */
const splitChapterName = (name: string, fallback: number): { number: number; title: string } => {
    const s = String(name || '').trim();
    const m = s.match(/^(?:chapter|ch\.?|unit|lesson|પાઠ|प्रकरण|अध्याय|પ્રકરણ)?\s*(\d{1,2})\s*[-.:)\s]\s*(.+)$/i);
    if (m) return { number: Number(m[1]), title: m[2].trim() };
    // A name that begins with the word and carries no number ("Real Numbers") keeps the
    // position it holds in the book.
    return { number: fallback, title: s };
};

/**
 * The chapters of one textbook, and the virtual labs the government put under each of them.
 *
 * The labs are found in the book's own hierarchy: a chapter holds sections ("Text Content",
 * "Virtual Lab Content"…) and each section holds the items. The "Virtual Lab Content"
 * section holds the labs the board itself chose for that chapter — their own names, which
 * are the names the experiments are known by.
 */
const readBook = async (identifier: string): Promise<{ chapter: string; chapterNumber: number; chapterId: string; labs: string[]; topics: string[] }[]> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
        const res = await fetch(`https://diksha.gov.in/api/course/v1/hierarchy/${encodeURIComponent(identifier)}`, {
            headers: { 'User-Agent': 'FutureBuilderAI/1.0 (education assistant; reads public data feeds)' },
            signal: ctrl.signal,
        });
        const json: any = await res.json().catch(() => null);
        if (!res.ok || json?.responseCode !== 'OK') return [];

        const book = json?.result?.content || {};
        const out: { chapter: string; chapterNumber: number; chapterId: string; labs: string[]; topics: string[] }[] = [];

        const units = (book.children || [])
            .filter((u: any) => (u.contentType || u.primaryCategory || '').toLowerCase().includes('textbookunit') || u.mimeType === 'application/vnd.ekstep.content-collection')
            .sort((a: any, b: any) => (a.index || 0) - (b.index || 0));

        for (const [i, unit] of units.entries()) {
            const raw = String(unit.name || '').trim();
            if (!raw) continue;
            const labs: string[] = [];
            const topics: string[] = [];

            for (const section of (unit.children || [])) {
                const items = (section.children || []).map((k: any) => String(k.name || '').trim()).filter(Boolean);
                // The section the board used for the labs of this chapter.
                if (/virtual\s*lab/i.test(String(section.name || ''))) labs.push(...items);
                else topics.push(...items);
            }

            // The chapter number the board wrote in the chapter's own name.
            const { number, title } = splitChapterName(raw, i + 1);
            out.push({
                chapter: title,
                chapterNumber: number,
                chapterId: String(unit.identifier || ''),
                labs,
                topics,
            });
        }
        return out;
    } catch {
        return [];
    } finally {
        clearTimeout(timer);
    }
};

/** The words of a name that carry its meaning. */
const words = (s: string): string[] => {
    const stop = new Set([
        'the', 'and', 'with', 'for', 'this', 'that', 'from', 'how', 'what', 'your', 'you', 'are',
        'can', 'will', 'see', 'use', 'into', 'than', 'then', 'them', 'their', 'there', 'when',
        'which', 'while', 'about', 'also', 'more', 'most', 'some', 'such', 'only', 'other', 'same',
        'each', 'both', 'any', 'all', 'not', 'but', 'has', 'was', 'its', 'it', 'of', 'in', 'to',
        'part', 'chapter', 'class', 'model', 'study', 'studies', 'experiment', 'experiments',
        'simulation', 'simulator', 'general', 'basic', 'simple', 'introduction', 'theory',
        'application', 'applications', 'practical', 'method', 'methods', 'properties', 'property',
    ]);
    return String(s || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2 && !stop.has(w));
};

/** The words of a name, in the order they were written. */
const wordList = (s: string): string[] => String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

/**
 * Whether the words of the government's own name of a lab stand, in order and whole, inside
 * the name of the experiment of the catalogue.
 *
 * rule: the government names the labs of a chapter by their own names ("Blood Pressure",
 * "A Simple Pendulum"). A catalogue experiment carries the same name when the government's
 * words stand inside it in the same order — "Determination of Human Blood Pressure Using a
 * Sphygmomanometer" carries "Blood Pressure", and "Preparation of Competent Cell" carries
 * only the word "cell", which is not the same lab.
 */
const carriesName = (govWords: string[], labWords: string[]): boolean => {
    if (!govWords.length || govWords.length > labWords.length) return false;
    for (let i = 0; i + govWords.length <= labWords.length; i++) {
        let hit = true;
        for (let j = 0; j < govWords.length; j++) {
            if (labWords[i + j] !== govWords[j]) { hit = false; break; }
        }
        if (hit) return true;
    }
    return false;
};

/**
 * How well the name of the government is the name of the experiment: 0 when it is not the
 * same lab at all, 1 when the government named the experiment exactly.
 */
const nameScore = (govName: string, labTitle: string): number => {
    const gw = wordList(govName).filter(w => w.length > 2);
    const lw = wordList(labTitle);
    if (!gw.length || !lw.length) return 0;
    // The government's name stands whole inside the name of the experiment.
    if (carriesName(gw, lw)) return 1;
    // Otherwise most of the government's words are the experiment's words too.
    const ls = new Set(lw);
    const shared = gw.filter(w => ls.has(w)).length;
    if (!shared) return 0;
    const coverage = shared / gw.length;
    if (coverage < 0.6) return 0;
    // A name of one word must be the experiment's own first word, or the two names are of
    // different things that happen to share a word ("Cell").
    if (gw.length === 1 && lw[0] !== gw[0]) return 0;
    return coverage;
};

/**
 * The chapters of every class, as DIKSHA publishes them.
 *
 * The map is kept in the database, so the chapters are asked of DIKSHA once and then read
 * from there. The watcher asks DIKSHA again every few minutes, so a new textbook or a new
 * chapter is picked up.
 */
export interface SyllabusChapter {
    class: string;
    subject: string;
    chapterNumber: number;
    chapterTitle: string;
    chapterId: string;
    sourceUrl: string;
    /** The names the government gave the labs under this chapter. */
    labs: string[];
    /** The names of the items the chapter holds. */
    topics: string[];
}

const SYLLABUS_KEY = 'VIRTUAL_LAB_SYLLABUS';

export const readSyllabus = async (): Promise<SyllabusChapter[]> => {
    const Settings = require('../../admin/settings.model').default;
    const saved = await Settings.findOne({ key: SYLLABUS_KEY }).lean();
    const rows: SyllabusChapter[] = saved?.value?.chapters || [];
    if (rows.length) return rows;

    logger.info('[VirtualLab] reading the chapters of the textbooks from DIKSHA…');
    const all: SyllabusChapter[] = [];

    for (const cls of Object.keys(SUBJECTS_BY_CLASS).map(Number)) {
        for (const subject of SUBJECTS_BY_CLASS[cls]) {
            try {
                const book = await classTextbooks(cls, subject);
                if (!book) continue;
                const chapters = await readBook(book.identifier);
                if (!chapters.length) continue;
                const url = bookUrl(book.identifier);
                for (const c of chapters) {
                    all.push({
                        class: `Class ${cls}`,
                        subject,
                        chapterNumber: c.chapterNumber,
                        chapterTitle: c.chapter || `Chapter ${c.chapterNumber}`,
                        chapterId: c.chapterId,
                        sourceUrl: url,
                        labs: c.labs,
                        topics: c.topics,
                    });
                }
                logger.info(`[VirtualLab] ${book.name}: ${chapters.length} chapters`);
            } catch (e: any) {
                logger.warn(`[VirtualLab] DIKSHA did not answer for Class ${cls} ${subject}: ${e?.message || e}`);
            }
            await new Promise(r => setTimeout(r, 250));
        }
    }

    if (all.length) {
        await Settings.findOneAndUpdate({ key: SYLLABUS_KEY }, { $set: { value: { chapters: all, readAt: new Date() } } }, { upsert: true });
    }
    logger.info(`[VirtualLab] the textbooks hold ${all.length} chapters`);
    return all;
};

/**
 * Whether an experiment of this subject can belong to a chapter of that subject.
 *
 * rule: the textbook of classes 6 to 10 has one science book, and it holds the physics,
 * the chemistry and the biology of those classes. So an experiment of any of the three
 * sciences belongs to a science chapter. A mathematics experiment belongs only to a
 * mathematics chapter, and an environmental studies experiment only to one of those.
 */
const subjectFits = (labSubjects: string[], chapterSubject: string): boolean => {
    const mine = new Set((labSubjects || []).map(s => String(s).toLowerCase()));
    if (!mine.size) return true;
    const theirs = String(chapterSubject || '').toLowerCase();
    if (!theirs) return true;
    if (theirs === 'science') return mine.has('science') || mine.has('physics') || mine.has('chemistry') || mine.has('biology');
    if (mine.has(theirs)) return true;
    // "environmental studies" in the lower classes holds the biology of those classes.
    if (theirs === 'environmental studies') return mine.has('biology') || mine.has('science');
    return false;
};

/**
 * The chapters an experiment belongs to.
 *
 * Two ways, and only two:
 *  1. the government lists this experiment under the chapter — that is the chapter's lab;
 *  2. the experiment's own name is the chapter's own name.
 *
 * rule: when the government has listed the experiment itself, that answer alone stands. A
 * chapter the government did not name this experiment in is not added to it on a guess,
 * because a student is to be given the labs of the chapter and not those of the chapters
 * that merely talk about the same words.
 *
 * rule: a chapter is not tied to an experiment by the words of its topics. The topics of a
 * chapter are the names of the book's videos and activities, and the same words turn up in
 * chapter after chapter — a match made on them puts an experiment in a chapter it does not
 * belong to. Only the two answers above are kept, so what a student is shown is the lab of
 * the chapter and never the lab of a chapter that merely sounds the same.
 */
export const chaptersOfLab = (lab: { title: string; keywords?: string[]; subjects?: string[] }, syllabus: SyllabusChapter[]): ILabSyllabusRef[] => {
    const title = lab.title || '';
    const titleWords = new Set(words(title));
    const subjects = lab.subjects || [];
    const refs: ILabSyllabusRef[] = [];

    // 1. The government's own list of the labs of the chapters.
    const government: ILabSyllabusRef[] = [];
    for (const ch of syllabus) {
        if (!subjectFits(subjects, ch.subject)) continue;
        // The best of the names the government wrote under this chapter.
        let best = 0;
        for (const l of ch.labs) best = Math.max(best, nameScore(l, title));
        if (best >= 0.6) {
            government.push({
                class: ch.class, subject: ch.subject, chapterNumber: ch.chapterNumber,
                chapterTitle: ch.chapterTitle, chapterId: ch.chapterId, sourceUrl: ch.sourceUrl, match: 'DIKSHA_LAB',
            });
        }
    }
    if (government.length) return dedupe(government);

    // 2. The experiment's own name is the chapter's own name.
    for (const ch of syllabus) {
        if (!subjectFits(subjects, ch.subject)) continue;
        const chapterWords = new Set(words(ch.chapterTitle));
        if (!titleWords.size || !chapterWords.size) continue;
        const hit = [...titleWords].filter(w => chapterWords.has(w)).length;
        if (hit < Math.ceil(titleWords.size * 0.7)) continue;
        refs.push({
            class: ch.class, subject: ch.subject, chapterNumber: ch.chapterNumber,
            chapterTitle: ch.chapterTitle, chapterId: ch.chapterId, sourceUrl: ch.sourceUrl, match: 'TITLE',
        });
    }

    return dedupe(refs);
};

/**
 * One chapter of one class per subject is enough for the list; the best match wins.
 */
const dedupe = (refs: ILabSyllabusRef[]): ILabSyllabusRef[] => {
    const best = new Map<string, ILabSyllabusRef>();
    const rank = { DIKSHA_LAB: 3, TITLE: 2, TOPIC: 1 } as Record<string, number>;
    for (const r of refs) {
        const key = `${r.class}|${r.subject}|${r.chapterNumber}`;
        const held = best.get(key);
        if (!held || rank[r.match] > rank[held.match]) best.set(key, r);
    }
    return Array.from(best.values()).sort((a, b) => a.class.localeCompare(b.class) || a.subject.localeCompare(b.subject) || a.chapterNumber - b.chapterNumber);
};

/**
 * Write down the chapters of every experiment of the catalogue.
 *
 * rule: only the rows that have no chapter yet are written, so the reading is not repeated
 * and the work of the enrichment is not thrown away.
 */
export const mapLabsToSyllabus = async (): Promise<{ labs: number; chapters: number }> => {
    const syllabus = await readSyllabus();
    if (!syllabus.length) return { labs: 0, chapters: 0 };

    const rows = await VirtualLab.find({ $or: [{ syllabusRefs: { $exists: false } }, { syllabusRefs: { $size: 0 } }] })
        .select('labId title keywords subjects syllabusRefs')
        .lean()
        .exec();

    let chapters = 0;
    for (const lab of rows as any[]) {
        const refs = chaptersOfLab(lab, syllabus);
        if (!refs.length) continue;
        await VirtualLab.updateOne({ labId: lab.labId }, { $set: { syllabusRefs: refs } });
        chapters += refs.length;
    }
    logger.info(`[VirtualLab] the chapters of ${rows.length} experiments were written down (${chapters} in all)`);
    return { labs: rows.length, chapters };
};

/**
 * The classes the catalogue has chapters for, with the number of experiments in each.
 * The dropdown of the page is built from this, so it never offers a class the textbooks
 * have no chapter for.
 */
export const classesOfCatalogue = async (): Promise<{ class: string; label: string; count: number }[]> => {
    const rows = await VirtualLab.aggregate([
        { $match: { status: { $in: ['ACTIVE', 'PARTIAL', 'BROKEN'] } } },
        { $unwind: '$syllabusRefs' },
        { $group: { _id: '$syllabusRefs.class', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
    ]).exec();

    // The classes are ordered by the number of the class, so that Class 2 comes before
    // Class 10 and not after it.
    const byNumber = (a: any, b: any) => {
        const na = Number(String(a.class).replace(/\D+/g, '')) || 0;
        const nb = Number(String(b.class).replace(/\D+/g, '')) || 0;
        return na - nb;
    };
    return (rows as any[]).map(r => ({ class: r._id, label: r._id, count: r.count })).sort(byNumber);
};
