// ── The syllabus content of a chapter (the ground of the questions) ────────────
// The quiz used to be written from a topic name alone: the AI had no idea what the chapter
// really contains, so the questions (and their answers) were invented. Now the chapter of the
// curriculum master (board + medium + class + subject) is looked up and put into the prompt.
//
// If there is no curriculum for that class, the caller is told so — the screen then says that
// the questions are not from the syllabus. Nothing is invented silently.
import CurriculumSync from './models/curriculum_sync.model';

export interface ChapterGround {
  /** The chapter of the curriculum master was found. */
  found: boolean;
  /** Why there is no chapter (the screen shows this). */
  reason: string;
  /** The state of the curriculum record (VERIFIED / PARTIAL / PENDING ...). */
  status: string;
  /** The board, class, subject and year of the curriculum that was used. */
  board: string;
  className: string;
  subject: string;
  academicYear: string;
  /** The chapter title and its topics — this is what goes into the prompt. */
  chapterTitle: string;
  topics: string[];
  learningOutcomes: string[];
  /** The address of the source (the teacher can open it). */
  sourceUrl: string;
}

const norm = (v: any) => String(v ?? '').trim().toLowerCase();
const esc = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The chapter whose title or topic matches the wanted topic (or the best match). */
const pickChapter = (chapters: any[], topic: string): any | null => {
  if (!chapters.length) return null;
  const want = norm(topic);
  if (!want) return chapters[0];
  const exact = chapters.find((c: any) => norm(c.title) === want);
  if (exact) return exact;
  const partial = chapters.find((c: any) => norm(c.title).includes(want) || want.includes(norm(c.title)));
  if (partial) return partial;
  const inTopic = chapters.find((c: any) => (c.topics || []).some((t: any) => norm(t.title).includes(want) || want.includes(norm(t.title))));
  if (inTopic) return inTopic;
  return null;
};

/**
 * The syllabus content of the wanted chapter.
 * board / medium / className / subject come from the school (the login), so the content is
 * the one of that school, not of another class.
 */
export const findChapterGround = async (p: {
  board?: string;
  medium?: string;
  className?: string;
  subject?: string;
  topic?: string;
  academicYear?: string;
}): Promise<ChapterGround> => {
  const empty: ChapterGround = {
    found: false,
    reason: 'There is no curriculum for this class yet, so the questions are not from the syllabus.',
    status: 'NOT_AVAILABLE',
    board: String(p.board || ''),
    className: String(p.className || ''),
    subject: String(p.subject || ''),
    academicYear: String(p.academicYear || ''),
    chapterTitle: '',
    topics: [],
    learningOutcomes: [],
    sourceUrl: '',
  };

  const board = norm(p.board);
  const className = norm(p.className);
  const subject = norm(p.subject);
  if (!board || !className || !subject) {
    return { ...empty, reason: 'The board, class or subject is not known, so the questions are not from the syllabus.' };
  }

  // the curriculum of that board, class and subject (the newest one that is in force)
  const filter: any = {
    board: { $regex: `^${esc(board)}$`, $options: 'i' },
    class: { $regex: `^${esc(className)}$`, $options: 'i' },
    subject: { $regex: `^${esc(subject)}$`, $options: 'i' },
    isActive: true,
  };
  if (p.medium) filter.medium = { $regex: `^${esc(norm(p.medium))}$`, $options: 'i' };
  if (p.academicYear) filter.academicYear = { $regex: `^${esc(norm(p.academicYear))}$`, $options: 'i' };

  const docs: any[] = await CurriculumSync.find(filter).sort({ effectiveFrom: -1, version: -1 }).limit(5).lean();
  if (!docs.length) {
    return { ...empty, reason: `There is no curriculum for ${p.board} · class ${p.className} · ${p.subject} yet, so the questions are not from the syllabus.` };
  }

  // the chapter of that curriculum that matches the topic
  for (const doc of docs) {
    const chapter = pickChapter(doc.chapters || [], p.topic || '');
    if (!chapter) continue;
    const topics: string[] = [];
    const outcomes: string[] = [];
    for (const t of chapter.topics || []) {
      if (t.title) topics.push(String(t.title));
      for (const o of t.learningOutcomes || []) outcomes.push(String(o));
      for (const s of t.subTopics || []) topics.push(String(s));
    }
    return {
      found: true,
      reason: '',
      status: String(doc.status || 'PENDING'),
      board: String(doc.board || p.board || ''),
      className: String(doc.class || p.className || ''),
      subject: String(doc.subject || p.subject || ''),
      academicYear: String(doc.academicYear || p.academicYear || ''),
      chapterTitle: String(chapter.title || ''),
      topics,
      learningOutcomes: outcomes,
      sourceUrl: String(doc.sourceUrl || ''),
    };
  }

  const doc = docs[0];
  return {
    ...empty,
    status: String(doc.status || 'PENDING'),
    academicYear: String(doc.academicYear || ''),
    sourceUrl: String(doc.sourceUrl || ''),
    reason: `The curriculum of ${p.board} · class ${p.className} · ${p.subject} has no chapter "${p.topic || ''}", so the questions are not from the syllabus.`,
  };
};

/** The block of text that goes into the prompt (the ground of the questions). */
export const groundBlock = (g: ChapterGround): string => {
  if (!g.found) {
    return [
      '',
      'NO SYLLABUS CONTENT WAS FOUND for this chapter.',
      '- The questions below are GENERAL questions about the topic, NOT from the school syllabus.',
      '- The screen tells the person that the syllabus of this chapter is not available yet.',
    ].join('\n');
  }
  const lines: string[] = [];
  lines.push('');
  lines.push('SOURCE MATERIAL — the syllabus of this chapter (this is the ONLY thing you may ask about):');
  lines.push(`Board: ${g.board} | Class: ${g.className} | Subject: ${g.subject} | Year: ${g.academicYear}`);
  lines.push(`Chapter: ${g.chapterTitle}`);
  if (g.topics.length) {
    lines.push('Topics of this chapter:');
    for (const t of g.topics) lines.push(`- ${t}`);
  }
  if (g.learningOutcomes.length) {
    lines.push('What the student must be able to do after this chapter:');
    for (const o of g.learningOutcomes) lines.push(`- ${o}`);
  }
  lines.push('');
  lines.push('RULES FOR THE QUESTIONS:');
  lines.push('1. Every question MUST be answerable ONLY from the SOURCE MATERIAL above.');
  lines.push('2. Do NOT use general knowledge, do NOT use another chapter, do NOT use another board or class.');
  lines.push('3. If the source material does not cover something, do not ask about it.');
  lines.push('4. The correctAnswer MUST be the answer the source material supports.');
  return lines.join('\n');
};
