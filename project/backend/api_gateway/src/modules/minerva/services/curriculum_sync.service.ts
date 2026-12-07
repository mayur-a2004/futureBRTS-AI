import * as crypto from 'crypto';
import CurriculumSync from '../models/curriculum_sync.model';
import * as diksha from '../curriculum/diksha';

/**
 * The curriculum master (collection `curriculumsyncs`): the chapters of each textbook exactly as the
 * board published them on DIKSHA (diksha.gov.in, Ministry of Education). Nothing is written by an AI
 * or typed into the code.
 *
 * - Asked for a board / medium / class / subject, the master answers from the database; when it has
 *   nothing (or the record is older than a week) it reads DIKSHA directly and saves what it found.
 * - The watcher asks DIKSHA every few minutes which textbooks were published or changed since its
 *   last run; a book we keep that changed is read again and saved as a new version, the old version
 *   is kept, and the change is put in the admin review queue.
 * - When DIKSHA has no textbook for the board (CISCE, IB, Cambridge…) the answer is NOT_AVAILABLE.
 *
 * Status OFFICIAL = as published by the board on DIKSHA (not checked by a person here).
 */

const FRESH_MS = 7 * 24 * 60 * 60 * 1000;
// rule: books on DIKSHA that are not the class textbook (teacher guides, bridge courses, workbooks…)
const SUPPLEMENTARY = /sathi|સાથી|teacher|shikshak|શિક્ષક|शिक्षक|workbook|work book|practice|vedic|વૈદિક|वैदिक|comic|question bank|activity|bridge|સેતુ|setu|cpd|diary|handbook|lab manual|exemplar|special needs|cwsn|विशेष गरज/i;

const hashOf = (chapters: any[]) => crypto.createHash('sha256').update(JSON.stringify(chapters.map(c => [c.number, c.title, c.topics]))).digest('hex');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ci = (s: string) => ({ $regex: `^${esc(s)}$`, $options: 'i' });

const academicYearNow = (): string => {
    const now = new Date();
    const start = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;   // rule: the school year runs April–March
    return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};

const rank = (b: diksha.DikshaBook) =>
    (b.subjects.length === 1 ? 2 : 0) + (b.grades.length === 1 ? 1 : 0) - (SUPPLEMENTARY.test(b.name) ? 5 : 0);

/** The master's filter for a board / medium / class / subject as the user wrote them. */
export const curriculumFilter = (board: string, medium: string, class_: string, subject: string) => {
    const boards = diksha.dikshaBoards(board);
    const grade = diksha.dikshaGrade(class_);
    const filter: any = { board: { $in: boards.map(b => new RegExp(`^${esc(b)}$`, 'i')) }, class: grade, subject: ci(diksha.dikshaSubject(subject)), isActive: true };
    const med = diksha.dikshaMedium(medium);
    if (med) filter.medium = med;
    return { boards, grade, med, filter };
};

const shape = (doc: any) => ({
    status: doc.status,
    curriculumId: doc._id,
    version: doc.version,
    board: doc.board,
    medium: doc.medium,
    class: doc.class,
    subject: doc.subject,
    academicYear: doc.academicYear,
    language: doc.language,
    textbookName: doc.textbookName || '',
    publisher: doc.publisher || '',
    publishedAt: doc.publishedAt,
    source: doc.source,
    sourceUrl: doc.sourceUrl,
    sourceIdentifier: doc.sourceIdentifier,
    chapters: (doc.chapters || []).map((ch: any) => ({
        chapterNumber: ch.chapterNumber,
        chapterId: ch.chapterId,
        title: ch.title,
        titleLocal: ch.titleLocal,
        topics: (ch.topics || []).map((t: any) => ({ topicId: t.topicId, title: t.title, titleLocal: t.titleLocal, subTopics: t.subTopics, learningOutcomes: t.learningOutcomes })),
        sourceRef: ch.sourceRef,
        order: ch.order,
        isOptional: ch.isOptional,
        estimatedHours: ch.estimatedHours,
    })),
    totalChapters: doc.totalChapters,
    totalTopics: doc.totalTopics,
    effectiveFrom: doc.effectiveFrom,
    lastCheckedAt: doc.lastCheckedAt,
});

/** Read one DIKSHA textbook and save it (a new version only when its chapters changed). */
const saveBook = async (book: diksha.DikshaBook, want: { board?: string; medium?: string; grade?: string; subject?: string } = {}) => {
    const read = await diksha.chaptersOf(book.identifier);
    const url = diksha.bookUrl(book.identifier);
    const chapters = read.chapters.map((c, i) => ({
        chapterNumber: c.number,
        chapterId: c.unitId || `${book.identifier}#${i + 1}`,
        title: c.title,
        topics: c.topics.map((t, j) => ({ topicId: `${c.unitId || i + 1}#${j + 1}`, title: t, sourceRef: { documentUrl: url }, order: j })),
        sourceRef: { documentUrl: url, sectionId: c.unitId },
        order: i,
    }));
    const hash = hashOf(read.chapters);
    const now = new Date();
    const current: any = await CurriculumSync.findOne({ sourceIdentifier: book.identifier, isActive: true }).sort({ version: -1 });
    if (current && current.rawContentHash === hash) {
        current.lastCheckedAt = now;
        current.lastSyncAt = now;
        await current.save();
        return { doc: current, changed: false, previous: null as any };
    }
    if (!chapters.length) return { doc: null, changed: false, previous: null as any };
    const board = want.board || book.boards[0] || '';
    const medium = want.medium || book.mediums[0] || '';
    const doc = await CurriculumSync.create({
        source: 'DIKSHA',
        sourceUrl: url,
        sourceIdentifier: book.identifier,
        board,
        medium,
        class: want.grade || book.grades[0] || '',
        subject: (want.subject || book.subjects[0] || '').toLowerCase(),
        academicYear: academicYearNow(),
        textbookName: read.name || book.name,
        singleClass: book.grades.length === 1 && book.subjects.length === 1,
        publisher: book.publisher,
        publishedAt: read.lastPublishedOn || book.lastPublishedOn ? new Date((read.lastPublishedOn || book.lastPublishedOn).replace('+0000', 'Z')) : undefined,
        chapters,
        rawContentHash: hash,
        extractedAt: now,
        extractedBy: 'DIKSHA_API',
        status: 'OFFICIAL',
        version: (current?.version || 0) + 1,
        previousVersionId: current?._id,
        effectiveFrom: now,
        language: medium,
        totalChapters: chapters.length,
        totalTopics: chapters.reduce((n, c) => n + c.topics.length, 0),
        isActive: true,
        lastCheckedAt: now,
        lastSyncAt: now,
    });
    if (current) {
        current.isActive = false;
        current.effectiveUntil = now;
        await current.save();
    }
    return { doc, changed: Boolean(current), previous: current };
};

let lastWatch: Date | null = null;
let watching = false;
let facetCache: { at: number; data: any } | null = null;

export const curriculumSyncService = {
    academicYearNow,

    /** Where the master comes from (shown in the admin screen). */
    getSourceRegistry() {
        return [{ source: 'DIKSHA', url: 'https://diksha.gov.in', api: 'public content search + textbook hierarchy (no key)', covers: 'NCERT, CBSE, NIOS and the state boards' }];
    },

    /**
     * The chapters of a board / medium / class / subject. `bookId` picks one of the textbooks found.
     * Returns status NOT_AVAILABLE (with the reason) when there is no official textbook.
     */
    async getCurriculum(board: string, medium: string, class_: string, subject: string, bookId?: string): Promise<any> {
        const { boards, grade, med, filter } = curriculumFilter(board, medium, class_, subject);
        const none = (message: string) => ({ status: 'NOT_AVAILABLE', message, board, medium, class: class_, subject, academicYear: academicYearNow(), chapters: [], books: [] });
        if (!boards.length) return none(`${board || 'This board'} has no textbooks on DIKSHA. The admin can upload the official textbook.`);
        if (!grade || !diksha.dikshaSubject(subject)) return none('Choose the class and the subject.');

        let docs: any[] = await CurriculumSync.find(filter).sort({ publishedAt: -1 }).lean();
        const stale = !docs.length || docs.some(d => Date.now() - new Date(d.lastCheckedAt).getTime() > FRESH_MS);
        if (stale) {
            try {
                const matching = (await diksha.findTextbooks({ boards, medium: med || undefined, grade, subject: diksha.dikshaSubject(subject) }))
                    .filter(b => b.grades.includes(grade) && b.subjects.some(s => s.toLowerCase() === diksha.dikshaSubject(subject)));
                // the class textbooks (one class, one subject) when there are any; books for many
                // classes or subjects only when there is nothing else
                const single = matching.filter(b => b.grades.length === 1 && b.subjects.length === 1);
                const found = (single.length ? single : matching).sort((a, b) => rank(b) - rank(a)).slice(0, 3);
                for (const b of found) {
                    await saveBook(b, { board: b.boards.find(x => boards.some(y => y.toLowerCase() === x.toLowerCase())) || boards[0], medium: med || b.mediums[0], grade, subject: diksha.dikshaSubject(subject) });
                }
                docs = await CurriculumSync.find(filter).sort({ publishedAt: -1 }).lean();
            } catch (err: any) {
                if (!docs.length) return none(`DIKSHA did not answer (${err.message}). Try again in a few minutes.`);
            }
        }
        if (!docs.length) return none(`DIKSHA has no ${grade} ${subject} textbook for ${board}${med ? ` in ${med}` : ''} yet.`);

        // the class textbook first (one subject, one class, not a teacher guide or workbook)
        const score = (d: any) => (SUPPLEMENTARY.test(d.textbookName || '') ? -5 : 0) + (d.singleClass ? 3 : 0) + (d.totalChapters > 3 ? 1 : 0);
        docs.sort((a, b) => score(b) - score(a));
        const pick = (bookId && docs.find(d => d.sourceIdentifier === bookId || String(d._id) === bookId)) || docs[0];
        return {
            ...shape(pick),
            books: docs.map(d => ({ id: d.sourceIdentifier, name: d.textbookName, chapters: d.totalChapters, publishedAt: d.publishedAt, url: d.sourceUrl })),
        };
    },

    /** What DIKSHA has, for the dropdowns (cached 6 hours). */
    async catalog(filters: { board?: string; medium?: string; class?: string } = {}) {
        const f: Record<string, string[]> = {};
        if (filters.board) { const b = diksha.dikshaBoards(filters.board); if (!b.length) return { total: 0, se_mediums: [], se_gradeLevels: [], se_subjects: [], se_boards: [] }; f.se_boards = b; }
        if (filters.medium) f.se_mediums = [diksha.dikshaMedium(filters.medium)];
        if (filters.class) f.se_gradeLevels = [diksha.dikshaGrade(filters.class)];
        const key = JSON.stringify(f);
        if (!Object.keys(f).length && facetCache && Date.now() - facetCache.at < 6 * 3600 * 1000) return facetCache.data;
        const data = await diksha.facets(f);
        if (!Object.keys(f).length) facetCache = { at: Date.now(), data };
        return { ...data, filters: key };
    },

    /**
     * The change watcher: the textbooks DIKSHA published or changed since the last run. A book the
     * master keeps is read again; a changed one becomes a new version and goes to the review queue.
     */
    async watchChanges(): Promise<{ checked: number; kept: number; updated: number; errors: string[] }> {
        if (watching) return { checked: 0, kept: 0, updated: 0, errors: ['already running'] };
        watching = true;
        const errors: string[] = [];
        let kept = 0;
        let updated = 0;
        try {
            const newest: any = await CurriculumSync.findOne({}).sort({ lastCheckedAt: -1 }).select('lastCheckedAt').lean();
            const since = new Date((lastWatch || newest?.lastCheckedAt || new Date(Date.now() - 24 * 3600 * 1000)).getTime() - 60 * 60 * 1000);
            const startedAt = new Date();
            const changed = await diksha.changedSince(since);
            const ids = new Set((await CurriculumSync.find({ sourceIdentifier: { $in: changed.map(b => b.identifier) }, isActive: true }).select('sourceIdentifier').lean()).map((d: any) => d.sourceIdentifier));
            for (const book of changed.filter(b => ids.has(b.identifier))) {
                kept++;
                try {
                    const cur: any = await CurriculumSync.findOne({ sourceIdentifier: book.identifier, isActive: true }).lean();
                    const r = await saveBook(book, { board: cur?.board, medium: cur?.medium, grade: cur?.class, subject: cur?.subject });
                    if (r.changed && r.doc) { updated++; await this.notifySyllabusChange(r.doc, r.previous); }
                } catch (e: any) { errors.push(`${book.identifier}: ${e.message}`); }
            }
            lastWatch = startedAt;
            return { checked: changed.length, kept, updated, errors };
        } catch (e: any) {
            errors.push(e.message);
            return { checked: 0, kept, updated, errors };
        } finally { watching = false; }
    },

    /** Kept for the old route name. */
    async runDailySync() {
        const r = await this.watchChanges();
        return { processed: r.kept, updated: r.updated, errors: r.errors, checked: r.checked };
    },

    getCurrentAcademicYear: academicYearNow,

    /** A changed textbook goes to the admin review queue with what changed. */
    async notifySyllabusChange(doc: any, previous: any): Promise<void> {
        const before = new Set((previous?.chapters || []).map((c: any) => c.title));
        const after = new Set((doc.chapters || []).map((c: any) => c.title));
        const added = [...after].filter(t => !before.has(t));
        const removed = [...before].filter(t => !after.has(t));
        const Settings = require('../../admin/settings.model').default;
        await Settings.findOneAndUpdate(
            { key: 'CURRICULUM_REVIEW_QUEUE' },
            { $push: { value: { $each: [{ curriculumId: doc._id, textbook: doc.textbookName, board: doc.board, class: doc.class, subject: doc.subject, version: doc.version, added, removed, at: new Date() }], $slice: -200 } } },
            { upsert: true },
        );
        console.log(`[Curriculum] ${doc.board} ${doc.class} ${doc.subject} "${doc.textbookName}" changed on DIKSHA: version ${doc.version} (+${added.length} / -${removed.length} chapters)`);
    },
};

/** Start the watcher (every CURRICULUM_WATCH_MINUTES, default 20; "off" turns it off). */
export const startCurriculumWatcher = () => {
    const v = String(process.env.CURRICULUM_WATCH_MINUTES || '20');
    if (v === 'off' || v === '0') return null;
    const minutes = Math.max(5, Number(v) || 20);
    const run = () => curriculumSyncService.watchChanges()
        .then(r => { if (r.updated || r.errors.length) console.log(`[Curriculum watcher] DIKSHA changes ${r.checked}, ours ${r.kept}, updated ${r.updated}${r.errors.length ? `, errors: ${r.errors.slice(0, 3).join('; ')}` : ''}`); })
        .catch(() => undefined);
    const timer = setInterval(run, minutes * 60 * 1000);
    timer.unref?.();
    return timer;
};
