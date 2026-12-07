import { dikshaBoards } from './curriculum/diksha';
import mongoose from 'mongoose';
import { Textbook, TextbookPage } from './models/textbook.model';
import { classOf } from './textbooks';
import { askModel, ChatMessage, LlmOptions, LlmResult } from '../../shared/services/chat/llm';
import { evaluate, formatNumber } from '../../shared/services/chat/calc';

// Quiz and exam questions from the pages of the official textbook.
//
//   1. The pages of the chapter are found in the textbooks the admin uploaded (board + class + subject).
//      A school class (1–12) with no uploaded book gets NO_TEXTBOOK: no question is written from AI memory.
//   2. The AI writes each question with the book page it comes from and a short quote of that page.
//   3. The server keeps a question only when:
//        - the quote really is on that page;
//        - a sum (when the answer is a number) gives the marked option on the calculator;
//        - a second, separate reading of the same pages picks the same option.
//      Anything unsure is dropped. Nothing is filled in to make up the count.
//   4. A level with no official book (college, competitive exams, a general topic) gets questions
//      marked AI_GENERAL; the calculator and the second reading still apply.

export type QuestionType = 'MCQ' | 'VSA' | 'SA' | 'LA' | 'CASE_STUDY';

export interface BookPage { bookId: string; page: number; text: string; bookTitle: string; board: string; sourceUrl: string; chapter: string }

export interface CheckedQuestion {
    question: string;
    type: QuestionType;
    options?: string[];
    correctAnswer?: number;
    modelAnswer?: string;
    explanation: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    /** TEXTBOOK: from a page of an official book; AI_GENERAL: no official book for this level. */
    source: 'TEXTBOOK' | 'AI_GENERAL';
    page?: number;
    bookTitle?: string;
    bookBoard?: string;
    sourceUrl?: string;
    chapter?: string;
    evidence?: string;
    /** What the server checked. */
    checks: { quoteOnPage: boolean | null; calculator: 'MATCH' | 'NOT_A_SUM'; secondReading: 'AGREES' | 'NOT_FOR_WRITTEN' };
}

export interface QuestionSet {
    source: 'TEXTBOOK' | 'AI_GENERAL';
    questions: CheckedQuestion[];
    asked: number;
    dropped: { reason: string; question: string }[];
    books: { title: string; board: string; sourceUrl: string; pages: number[] }[];
    note: string;
}

export class NoTextbookError extends Error {
    status = 422; code = 'NO_TEXTBOOK';
    constructor(message: string) { super(message); this.name = 'NoTextbookError'; }
}
export class NoCheckedQuestionsError extends Error {
    status = 503; code = 'NO_CHECKED_QUESTIONS';
    constructor(message: string) { super(message); this.name = 'NoCheckedQuestionsError'; }
}

export type AskFn = (messages: ChatMessage[], o: LlmOptions) => Promise<LlmResult>;

// ── matching a book to the wanted board / subject ────────────────────────────────────────────
const key = (v: any) => String(v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const BOARD_ALIAS: Record<string, string> = { cbse: 'ncert', ncert: 'ncert', ncertcbse: 'ncert', cbsencert: 'ncert', gujaratboard: 'gseb', gshseb: 'gseb', gseb: 'gseb', maharashtraboard: 'msbshse', msbshse: 'msbshse', icse: 'cisce', cisce: 'cisce', kseeb: 'kseab', kseab: 'kseab', ktbs: 'kseab', karnatakaboard: 'kseab' };
// a board written as the school knows it ("GSEB", "Gujarat board") or as DIKSHA names it
// ("State (Gujarat)") is the same board
const boardKey = (b: string) => { const d = dikshaBoards(b); const k = d.length ? key(d[0]) : key(b); return BOARD_ALIAS[k] || k; };
const SUBJECT_ALIAS: Record<string, string> = { maths: 'mathematics', math: 'mathematics', ganit: 'mathematics', ganith: 'mathematics', vigyan: 'science', evs: 'environmentalstudies' };
const subjectKey = (s: string) => SUBJECT_ALIAS[key(s)] || key(s);
export const sameBoard = (a: string, b: string) => { const x = boardKey(a), y = boardKey(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };
export const sameSubject = (a: string, b: string) => { const x = subjectKey(a), y = subjectKey(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };

/** A school class 1–12 (these must have an official book); anything else is a level with no board book. */
export const schoolClass = (standard: string) => {
    const s = String(standard || '').trim();
    if (/undergrad|postgrad|doctoral|diploma|iti|jee|neet|upsc|ssc|bank|comp_exams|certification|semester|college/i.test(s)) return '';
    return classOf(s);
};

const STOP = new Set('the and for with from that this into are was were chapter class part unit lesson introduction'.split(' '));
const words = (s: string) => [...new Set(String(s || '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w.length >= 3 && !STOP.has(w)))];

const PAGE_CHARS = 1600;
const MAX_PAGES = 6;

/**
 * The pages a question set is written from. Throws NoTextbookError (with a reason the screen
 * shows) when the class has no uploaded book or the chapter is not in it.
 */
export const findBookPages = async (p: { board: string; standard: string; subject: string; topic?: string; language?: string; sample?: number }): Promise<BookPage[]> => {
    const cls = schoolClass(p.standard);
    const label = `${p.board || 'this board'} Class ${cls || p.standard} ${p.subject}`;
    if (mongoose.connection.readyState !== 1) throw new NoTextbookError('The textbooks cannot be read right now.');
    const all = await Textbook.find({ classLevel: cls }).lean();
    let books = all.filter((b: any) => sameSubject(b.subject, p.subject) && (!p.board || sameBoard(b.board, p.board)));
    if (!books.length) throw new NoTextbookError(`The official ${label} textbook is not uploaded yet (kitab nahi judi), so no questions are made. An admin can add it in Admin → AI → Textbooks.`);
    // the medium of the student first, when that book is there
    if (p.language) { const same = books.filter((b: any) => key(b.language) === key(p.language)); if (same.length) books = same; }
    const byId = new Map(books.map((b: any) => [String(b._id), b]));
    const ids = books.map((b: any) => b._id);

    let rows: any[] = [];
    const topic = String(p.topic || '').trim();
    if (topic) {
        // a book (chapter PDF) whose chapter name is the topic: its pages in order
        const t = key(topic);
        // the chapter with exactly this name first ("Light" must not also take "Light: Reflection")
        const exact = books.filter((b: any) => b.chapterName && key(b.chapterName) === t);
        const chapterBooks = exact.length ? exact : books.filter((b: any) => b.chapterName && (key(b.chapterName).includes(t) || t.includes(key(b.chapterName))));
        if (chapterBooks.length) {
            rows = await TextbookPage.find({ bookId: { $in: chapterBooks.map((b: any) => b._id) } }).sort({ page: 1 }).lean();
        } else {
            const terms = words(topic).slice(0, 10);
            if (terms.length) {
                const found = await TextbookPage.find({ bookId: { $in: ids }, $text: { $search: terms.join(' ') } }, { score: { $meta: 'textScore' } })
                    .sort({ score: { $meta: 'textScore' } }).limit(MAX_PAGES * 2).lean();
                const need = Math.min(2, terms.length);
                rows = found.filter((r: any) => terms.filter(w => r.text.toLowerCase().includes(w)).length >= need);
            }
        }
        if (!rows.length) throw new NoTextbookError(`"${topic}" is not found in the uploaded ${label} textbook, so no questions are made from it. Choose a chapter of the book.`);
    } else {
        // no topic (a whole-subject paper): pages spread over the book
        const count = await TextbookPage.countDocuments({ bookId: { $in: ids } });
        if (!count) throw new NoTextbookError(`The ${label} textbook has no readable pages.`);
        rows = await TextbookPage.aggregate([{ $match: { bookId: { $in: ids } } }, { $sample: { size: Math.min(p.sample || MAX_PAGES, MAX_PAGES) } }]);
    }
    // more pages than fit: a random run of them, so a new quiz on the same chapter reads other pages
    if (rows.length > MAX_PAGES) {
        const start = Math.floor(Math.random() * (rows.length - MAX_PAGES + 1));
        rows = rows.slice(start, start + MAX_PAGES);
    }
    return rows.sort((a: any, b: any) => a.page - b.page).map((r: any) => {
        const b: any = byId.get(String(r.bookId));
        return {
            bookId: String(r.bookId), page: r.page, text: String(r.text).slice(0, PAGE_CHARS),
            bookTitle: b?.title || '', board: b?.board || '', sourceUrl: b?.sourceUrl || '',
            chapter: b?.chapterName ? `${b.chapterNumber !== undefined && b.chapterNumber !== null ? `Chapter ${b.chapterNumber}: ` : ''}${b.chapterName}` : '',
        };
    });
};

// ── checks ────────────────────────────────────────────────────────────────────────────────────
const flat = (s: string) => String(s || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** The quote is on the page (ignoring case, punctuation and spacing) and is long enough to mean something. */
export const quoteOnPage = (quote: string, pageText: string) => {
    const q = flat(quote);
    return q.length >= 15 && flat(pageText).includes(q);
};

const NUMBER = /-?\d+(?:[.,]\d+)*(?:\.\d+)?/g;
const numbersIn = (s: string) => (String(s).match(NUMBER) || []).map(n => parseFloat(n.replace(/,/g, ''))).filter(Number.isFinite);
/** An option is a number answer when, apart from a short unit, it is just one number ("44 cm", "3.5", "25%"). */
export const isNumberOption = (o: string) => {
    if (numbersIn(o).length !== 1) return false;
    const rest = String(o).replace(NUMBER, '').replace(/[\s.,:;%°/^()₹$²³\-]/g, '');
    return rest.length <= 6 && /^[\p{L}µΩ]*$/u.test(rest);
};

/** Works out the sum; the answer is MATCH when the marked option holds that number. */
export const calculatorCheck = (calc: string, options: string[], correct: number): 'MATCH' | 'WRONG' | 'NO_SUM' | 'NOT_A_SUM' => {
    const numeric = options.length > 0 && options.every(isNumberOption);
    if (!calc) return numeric ? 'NO_SUM' : 'NOT_A_SUM';
    let v: number;
    try { v = evaluate(calc); } catch { return numeric ? 'NO_SUM' : 'NOT_A_SUM'; }
    const near = (n: number) => Math.abs(n - v) <= Math.max(1e-6, Math.abs(v) * 0.005) || formatNumber(n) === formatNumber(v);
    const hits = options.map(o => numbersIn(o).some(near));
    if (!hits[correct]) return 'WRONG';
    if (hits.filter(Boolean).length > 1) return 'WRONG'; // two options give the same number
    return 'MATCH';
};

// ── the AI ────────────────────────────────────────────────────────────────────────────────────
const parseJson = (text: string): any => {
    const t = String(text || '').replace(/```json|```/gi, '').trim();
    try { return JSON.parse(t); } catch { /* fall through */ }
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* nothing */ } }
    return null;
};

const pagesBlock = (pages: BookPage[]) => pages.map(p => `[PAGE ${p.page}]\n${p.text}`).join('\n\n');

const TYPE_TEXT: Record<QuestionType, string> = {
    MCQ: 'multiple-choice questions with exactly 4 different options and exactly one right option',
    VSA: 'very short answer questions (answer in one line)',
    SA: 'short answer questions (answer in 3–4 lines)',
    LA: 'long answer questions (answer in a paragraph)',
    CASE_STUDY: 'case-based questions (a short case from the page, then a question on it)',
};

const writePrompt = (o: { count: number; type: QuestionType; language: string; difficulty: string; board: string; standard: string; subject: string; topic: string }, pages: BookPage[] | null) => {
    const mcq = o.type === 'MCQ';
    const shape = mcq
        ? '{"question":"…","options":["…","…","…","…"],"correctAnswer":0,"explanation":"…","difficulty":"Easy|Medium|Hard"' + (pages ? ',"page":12,"quote":"exact words copied from that page"' : '') + ',"calc":"only for a number answer: the sum that gives it, e.g. 2*3.14*7"}'
        : '{"question":"…","modelAnswer":"…","explanation":"…","difficulty":"Easy|Medium|Hard"' + (pages ? ',"page":12,"quote":"exact words copied from that page"' : '') + '}';
    return `Write ${o.count} ${TYPE_TEXT[o.type]} for ${o.board} Class ${o.standard} ${o.subject}${o.topic ? `, chapter/topic "${o.topic}"` : ''}. Difficulty: ${o.difficulty}.
Language of the questions${mcq ? ', options' : ', answers'} and explanations: ${o.language}.
${pages
        ? `Use ONLY the textbook pages below. Every question must be answered by what its page says.
For each question give "page" (the number in [PAGE n]) and "quote": 8 to 30 words copied exactly, letter for letter, from that page in the page's own language, that hold the answer.`
        : 'There is no official textbook for this level: write only questions whose answer is certain and standard.'}
${mcq ? 'When the answer is a number worked out from values, give "calc": the plain arithmetic (numbers, + - * / ^, brackets, sqrt) whose result is the right option. The four options must be different numbers.' : ''}
Do not write a question whose answer you are not sure of. No question about the page layout, figures, or exercise numbers.
Answer with JSON only: {"questions":[${shape}]}
${pages ? `\nTEXTBOOK PAGES:\n${pagesBlock(pages)}` : ''}`;
};

const answerPrompt = (qs: { question: string; options: string[] }[], pages: BookPage[] | null) => `${pages ? 'Read the textbook pages, then answer' : 'Answer'} each multiple-choice question below.
For each one give the index (0–3) of the right option${pages ? ' according to the pages' : ''}. When ${pages ? 'the pages do not settle it' : 'you are not certain'}, or two options are right, or none is, give -1.
Answer with JSON only: {"answers":[{"n":1,"answer":0}]}

${qs.map((q, i) => `${i + 1}. ${q.question}\n${q.options.map((o, k) => `   ${k}) ${o}`).join('\n')}`).join('\n\n')}
${pages ? `\nTEXTBOOK PAGES:\n${pagesBlock(pages)}` : ''}`;

const diffOf = (v: any): 'Easy' | 'Medium' | 'Hard' => { const s = String(v || '').toLowerCase(); return s.startsWith('e') ? 'Easy' : s.startsWith('h') ? 'Hard' : 'Medium'; };
const LETTER: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };
const indexOf = (raw: any) => typeof raw === 'number' ? raw : /^\s*[0-3]\s*$/.test(String(raw ?? '')) ? Number(String(raw).trim()) : LETTER[String(raw ?? '').trim().toLowerCase()];

/**
 * Questions from the official book (or, for a level with no book, marked AI_GENERAL), each one
 * checked. Throws NoTextbookError / NoCheckedQuestionsError / LlmUnavailableError.
 */
export const questionsFromBook = async (o: {
    board: string; standard: string; subject: string; topic?: string; language?: string;
    count: number; type?: QuestionType; difficulty?: string; ask?: AskFn;
}): Promise<QuestionSet> => {
    const ask = o.ask || askModel;
    const type: QuestionType = o.type || 'MCQ';
    const count = Math.max(1, Math.min(Number(o.count) || 10, 30));
    const language = o.language || 'English';
    const needBook = !!schoolClass(o.standard);
    const pages = needBook ? await findBookPages({ board: o.board, standard: o.standard, subject: o.subject, topic: o.topic, language }) : null;
    const byPage = new Map((pages || []).map(p => [p.page, p]));

    const kept: CheckedQuestion[] = [];
    const dropped: { reason: string; question: string }[] = [];
    let asked = 0;
    const seen = new Set<string>();

    // a few rounds: each asks for what is still missing (plus some, since unsure ones are dropped)
    for (let round = 0; round < 3 && kept.length < count; round++) {
        const want = Math.min(15, count - kept.length + Math.ceil((count - kept.length) / 3) + 1);
        const prompt = writePrompt({ count: want, type, language, difficulty: o.difficulty || 'Medium', board: o.board, standard: o.standard, subject: o.subject, topic: o.topic || '' }, pages);
        const res = await ask([
            { role: 'system', content: 'You set exam questions for Indian schools and colleges. You write only what the given source supports, and you answer in JSON.' },
            { role: 'user', content: prompt },
        ], { tier: 'answer', json: true, maxTokens: 4000, temperature: 0.4, strong: true });
        const list: any[] = parseJson(res.text)?.questions || [];
        asked += list.length;

        // first checks: shape, quote on the page, calculator
        const candidates: CheckedQuestion[] = [];
        for (const q of list) {
            const question = String(q?.question || '').trim();
            const drop = (reason: string) => dropped.push({ reason, question: question.slice(0, 160) });
            if (!question) { drop('empty question'); continue; }
            if (seen.has(flat(question))) { drop('repeated'); continue; }
            const page = pages ? byPage.get(Number(q.page)) : undefined;
            if (pages && !page) { drop('no page of the given pages named'); continue; }
            if (page && !quoteOnPage(String(q.quote || ''), page.text)) { drop(`quote is not on page ${q.page}`); continue; }
            let checks: CheckedQuestion['checks'] = { quoteOnPage: page ? true : null, calculator: 'NOT_A_SUM', secondReading: 'NOT_FOR_WRITTEN' };
            const base = {
                question, type, explanation: String(q.explanation || '').trim(), difficulty: diffOf(q.difficulty),
                source: (pages ? 'TEXTBOOK' : 'AI_GENERAL') as CheckedQuestion['source'],
                ...(page ? { page: page.page, bookTitle: page.bookTitle, bookBoard: page.board, sourceUrl: page.sourceUrl, chapter: page.chapter, evidence: String(q.quote).trim().slice(0, 400) } : {}),
            };
            if (type === 'MCQ') {
                const options = Array.isArray(q.options) ? q.options.map((x: any) => String(x ?? '').trim()) : [];
                const answer = indexOf(q.correctAnswer);
                if (options.length !== 4 || options.some((x: string) => !x) || new Set(options.map((x: string) => flat(x))).size !== 4) { drop('options are not 4 different ones'); continue; }
                if (!Number.isInteger(answer) || answer < 0 || answer > 3) { drop('no answer marked'); continue; }
                const calc = calculatorCheck(String(q.calc || ''), options, answer);
                if (calc === 'WRONG') { drop('the calculator gives another option'); continue; }
                if (calc === 'NO_SUM') { drop('a number answer without a sum to check it'); continue; }
                checks = { ...checks, calculator: calc, secondReading: 'AGREES' };
                candidates.push({ ...base, options, correctAnswer: answer, checks });
            } else {
                const modelAnswer = String(q.modelAnswer || '').trim();
                if (!modelAnswer) { drop('no model answer'); continue; }
                candidates.push({ ...base, modelAnswer, checks });
            }
            seen.add(flat(question));
        }

        // second reading: the same pages, the questions without their answers
        let agreed = candidates;
        if (type === 'MCQ' && candidates.length) {
            const res2 = await ask([
                { role: 'system', content: 'You answer multiple-choice questions carefully. You answer in JSON.' },
                { role: 'user', content: answerPrompt(candidates.map(c => ({ question: c.question, options: c.options! })), pages) },
            ], { tier: 'answer', json: true, maxTokens: 1500, temperature: 0, strong: true });
            const answers: any[] = parseJson(res2.text)?.answers || [];
            const second = new Map(answers.map((a: any) => [Number(a?.n), indexOf(a?.answer)]));
            agreed = candidates.filter((c, i) => {
                const a = second.get(i + 1);
                if (a === c.correctAnswer) return true;
                dropped.push({ reason: a === -1 || a === undefined ? 'the second reading was not sure' : 'the second reading chose another option', question: c.question.slice(0, 160) });
                return false;
            });
        }
        kept.push(...agreed.slice(0, count - kept.length));
    }

    if (!kept.length) throw new NoCheckedQuestionsError('No question passed the checks (quote on the page, calculator, second reading), so none is given. Try again or choose another chapter.');
    const books = new Map<string, { title: string; board: string; sourceUrl: string; pages: number[] }>();
    for (const q of kept) if (q.page !== undefined) {
        const k = `${q.bookTitle}|${q.sourceUrl}`;
        const b = books.get(k) || { title: q.bookTitle || '', board: q.bookBoard || '', sourceUrl: q.sourceUrl || '', pages: [] };
        if (!b.pages.includes(q.page)) b.pages.push(q.page);
        books.set(k, b);
    }
    return {
        source: pages ? 'TEXTBOOK' : 'AI_GENERAL',
        questions: kept,
        asked,
        dropped,
        books: [...books.values()].map(b => ({ ...b, pages: b.pages.sort((x, y) => x - y) })),
        note: pages
            ? `From the official textbook; each question names its page. ${dropped.length} unsure question(s) were dropped.`
            : 'There is no official textbook for this level: these are AI questions, checked by a second reading, not taken from a book.',
    };
};

/** The answer for a failed question request (NO_TEXTBOOK, AI off, nothing passed the checks). */
export const questionErrorBody = (err: any): { status: number; body: any } | null => {
    if (err instanceof NoTextbookError || err?.code === 'NO_TEXTBOOK') return { status: 422, body: { success: false, code: 'NO_TEXTBOOK', message: err.message } };
    if (err instanceof NoCheckedQuestionsError || err?.code === 'NO_CHECKED_QUESTIONS') return { status: 503, body: { success: false, code: 'NO_CHECKED_QUESTIONS', message: err.message } };
    if (err?.code === 'AI_UNAVAILABLE') return { status: 503, body: { success: false, code: 'AI_UNAVAILABLE', message: err.message } };
    return null;
};
