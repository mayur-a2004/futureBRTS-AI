import { curriculumSyncService } from '../services/curriculum_sync.service';
import { textbooks, TextbookError, classOf } from '../textbooks';

/**
 * One chapter the student chose (board → medium → class → subject → textbook → chapter), checked
 * against the curriculum master (DIKSHA) on the server: the chapter must be a chapter of that
 * textbook; the names the browser sent are not used. Its official chapter PDF is then read once
 * (textbooks.fromDiksha) so the quiz / exam is written from its pages.
 */
export interface ChapterChoice { board: string; medium: string; class: string; subject: string; bookId: string; unitId: string }

// DIKSHA writes names in small letters ("science", "state (gujarat)"): the way people read them
const SHORT = new Set(['cbse', 'ncert', 'nios', 'ut', 'bosem', 'dnh', 'dd']);
export const displayName = (v: string) => String(v || '').split(/(\s+|\(|\))/).map(w => SHORT.has(w.toLowerCase()) ? w.toUpperCase() : (w && /[a-z]/.test(w[0]) ? w[0].toUpperCase() + w.slice(1) : w)).join('');

export const chapterChoiceOf = (body: any): ChapterChoice | { error: string } => {
    const c: any = {};
    for (const k of ['board', 'medium', 'class', 'subject', 'bookId', 'unitId']) c[k] = String(body?.[k] ?? '').trim().slice(0, 160);
    const missing = ['board', 'medium', 'class', 'subject', 'bookId', 'unitId'].filter(k => !c[k]);
    if (missing.length) return { error: `Missing: ${missing.join(', ')}.` };
    if (!/^do_[0-9a-z]+$/i.test(c.bookId)) return { error: 'bookId is not a DIKSHA textbook id.' };
    if (!/^do_[0-9a-z]+$/i.test(c.unitId)) return { error: 'unitId is not a DIKSHA chapter id.' };
    return c as ChapterChoice;
};

export const resolveChapter = async (c: ChapterChoice, userId: string) => {
    const cur: any = await curriculumSyncService.getCurriculum(c.board, c.medium, c.class, c.subject, c.bookId);
    if (cur.status === 'NOT_AVAILABLE') throw new TextbookError(404, 'NOT_AVAILABLE', cur.message);
    if (cur.sourceIdentifier !== c.bookId) throw new TextbookError(404, 'NOT_FOUND', 'This textbook is not in the curriculum of the chosen board, medium, class and subject.');
    const ch = (cur.chapters || []).find((x: any) => x.chapterId === c.unitId);
    if (!ch) throw new TextbookError(404, 'NOT_FOUND', 'This chapter is not in the chosen textbook.');
    const cls = classOf(cur.class || c.class);
    const book = await textbooks.fromDiksha({
        bookId: c.bookId, unitId: c.unitId, board: cur.board, medium: cur.medium || c.medium, classLevel: cls,
        subject: cur.subject || c.subject, bookName: cur.textbookName || '', chapterNumber: ch.chapterNumber, chapterName: ch.title,
    }, userId);
    return {
        board: cur.board as string, medium: (cur.medium || c.medium) as string, classLevel: cls, subject: (cur.subject || c.subject) as string,
        subjectName: displayName(cur.subject || c.subject), boardName: displayName(cur.board),
        chapterNumber: ch.chapterNumber as number, chapterTitle: ch.title as string, textbookName: (cur.textbookName || '') as string,
        textbook: { id: book.id, title: book.title, pageCount: book.pageCount, sourceUrl: book.sourceUrl, reused: book.reused },
    };
};
