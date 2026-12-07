import { askModel } from '../../shared/services/chat/llm';

// The result of a Minerva exam.
//   - An MCQ is marked against its key: KEY.
//   - A written answer gets marks suggested by the AI: AI_ESTIMATE, shown as
//     "AI ka andaaza, teacher jaanchega" until a teacher of the student's school checks it.
//   - When the AI did not answer, the written answer is NOT_GRADED: 0 marks and the teacher grades it.
//     (It used to get 70 % of the marks for any answer longer than 10 letters.)
//   - A teacher's marks (TEACHER) replace the AI's; the totals, percentage and grade are worked out again.

export type MarksSource = 'KEY' | 'AI_ESTIMATE' | 'TEACHER' | 'NOT_GRADED';
export const AI_ESTIMATE_LABEL = 'AI ka andaaza, teacher jaanchega';

export interface GradedAnswer {
    question_number: number;
    student_answer: string;
    obtained_marks: number;
    total_marks: number;
    feedback: string;
    correction: string;
    marks_source: MarksSource;
    ai_suggested_marks?: number | null;
    teacher_marks?: number | null;
    teacher_note?: string;
    reviewed_by?: string;
    reviewed_by_name?: string;
    reviewed_at?: Date | null;
}

// rule: the grade bands of the exam page (percentage → letter)
export const gradeOf = (percentage: number) => percentage >= 90 ? 'A+' : percentage >= 75 ? 'A' : percentage >= 60 ? 'B' : percentage >= 50 ? 'C' : percentage >= 35 ? 'D' : 'F';
// rule: the penalty for leaving the exam tab (1 → 5 %, 2 → 15 %, 3 or more → 30 %)
export const penaltyPct = (switches: number) => switches >= 3 ? 30 : switches === 2 ? 15 : switches === 1 ? 5 : 0;

export const isPending = (a: GradedAnswer) => a.marks_source === 'AI_ESTIMATE' || a.marks_source === 'NOT_GRADED';

/** Totals, percentage, grade and review state from the answers. */
export const totalsOf = (answers: GradedAnswer[], totalMarks: number, tabSwitches: number) => {
    const raw = answers.reduce((s, a) => s + (Number(a.obtained_marks) || 0), 0);
    const pct = penaltyPct(tabSwitches);
    const penalty = Math.round((raw * pct) / 100);
    const final = Math.max(0, raw - penalty);
    const percentage = totalMarks > 0 ? Math.round((final / totalMarks) * 100) : 0;
    const pending = answers.filter(isPending).length;
    return {
        raw, penalty, penaltyPct: pct, final, percentage, grade: gradeOf(percentage),
        pendingReview: pending,
        reviewStatus: pending ? 'AI_ESTIMATE_PENDING_TEACHER' : 'FINAL',
    };
};

const SOURCE_TEXT: Record<MarksSource, string> = {
    KEY: 'marked against the answer key',
    AI_ESTIMATE: AI_ESTIMATE_LABEL,
    TEACHER: 'checked by the teacher',
    NOT_GRADED: 'not graded yet (the AI did not answer); the teacher will grade it',
};

/** The report shown on the result page (written from the stored answers, nothing invented). */
export const reportOf = (exam: { subject?: string; total_marks: number; questions: any[] }, answers: GradedAnswer[], t: ReturnType<typeof totalsOf>, weak: string[], strong: string[], switches: number) => {
    let r = `### Exam Evaluation Report
**Subject:** ${exam.subject || ''}
**Score:** ${t.final} / ${exam.total_marks} (${t.percentage}%)
**Grade:** ${t.grade}${t.pendingReview ? `\n\n> ${t.pendingReview} written answer(s): ${AI_ESTIMATE_LABEL}. The score can change after the teacher checks them.` : ''}

#### Topic Performance Summary:
- **Strong Topics:** ${strong.length ? strong.join(', ') : 'None'}
- **Topics Needing Improvement:** ${weak.length ? weak.join(', ') : 'None'}

#### Section Details:
${answers.map(a => {
        const q = exam.questions.find((x: any) => x.question_number === a.question_number);
        return `**Q${a.question_number}.** ${q?.question || ''}
- *Your Answer:* ${a.student_answer || '(No Answer Provided)'}
- *Marks:* ${a.obtained_marks} / ${a.total_marks} (${SOURCE_TEXT[a.marks_source]})
- *Feedback:* ${a.feedback}${a.teacher_note ? `\n- *Teacher's note:* ${a.teacher_note}` : ''}
${a.correction ? `- *Ideal Correction:* ${a.correction}` : ''}`;
    }).join('\n\n')}`;
    if (switches > 0) r += `\n\n⚠️ **Tab switches:** ${switches}. A penalty of -${t.penalty} marks (${t.penaltyPct}%) is applied to the total.`;
    return r;
};

/** Weak and strong topics from the marks of each question. */
export const areasOf = (exam: { questions: any[] }, answers: GradedAnswer[]) => {
    const weak: string[] = [], strong: string[] = [];
    for (const a of answers) {
        const q = exam.questions.find((x: any) => x.question_number === a.question_number);
        if (!q?.topic) continue;
        const pct = a.total_marks > 0 ? (a.obtained_marks / a.total_marks) * 100 : 0;
        if (pct < 70) { if (!weak.includes(q.topic)) weak.push(q.topic); }
        else if (!strong.includes(q.topic)) strong.push(q.topic);
    }
    return { weak, strong: strong.filter(s => !weak.includes(s)) };
};

/** Marks the AI suggests for written answers; {} when no AI answered (then they are NOT_GRADED). */
export const aiGradeWritten = async (
    items: { question_number: number; question: string; expected_answer?: string; student_answer: string; marks: number; topic: string }[],
    language: string,
    ask = askModel,
): Promise<Record<number, { obtained_marks: number; feedback: string; correction: string }>> => {
    if (!items.length) return {};
    try {
        const res = await ask([
            { role: 'system', content: `You grade written exam answers. For each, compare the student's answer with the reference answer and give marks from 0 to the maximum. A blank or off-topic answer gets 0. Feedback and correction in ${language}. Answer with JSON only: {"grades":{"1":{"obtained_marks":2,"feedback":"…","correction":"…"}}}` },
            { role: 'user', content: JSON.stringify(items) },
        ], { tier: 'answer', json: true, maxTokens: 2500, temperature: 0 });
        const t = String(res.text || '').replace(/```json|```/gi, '').trim();
        const parsed = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
        return parsed?.grades || {};
    } catch {
        return {};
    }
};

/** Marks every answer of a submitted exam. */
export const gradeAnswers = async (exam: { questions: any[] }, answers: Record<string, any>, language: string, ask = askModel): Promise<GradedAnswer[]> => {
    const written = exam.questions.filter((q: any) => q.type !== 'mcq').map((q: any) => ({
        question_number: q.question_number, question: q.question, expected_answer: q.expected_answer || '',
        student_answer: String(answers?.[q.question_number] ?? ''), marks: q.marks, topic: q.topic || '',
    })).filter(x => x.student_answer.trim());
    const ai = await aiGradeWritten(written, language, ask);

    return exam.questions.map((q: any) => {
        const studentAnswer = String(answers?.[q.question_number] ?? '');
        const base = { question_number: q.question_number, student_answer: studentAnswer, total_marks: q.marks, correction: '', teacher_marks: null, ai_suggested_marks: null };
        if (q.type === 'mcq') {
            const expected = String(q.expected_answer || '').trim().toLowerCase();
            const given = studentAnswer.trim().toLowerCase();
            const opts: string[] = (q.options || []).map((o: string) => String(o).trim().toLowerCase());
            const expectedIdx = opts.indexOf(expected);
            const givenIdx = opts.indexOf(given);
            const letter = (i: number) => (i >= 0 ? String.fromCharCode(97 + i) : '');
            const right = !!given && (given === expected || (givenIdx >= 0 && letter(givenIdx) === expected) || (expectedIdx >= 0 && letter(expectedIdx) === given));
            return { ...base, obtained_marks: right ? q.marks : 0, marks_source: 'KEY' as MarksSource, feedback: right ? 'Correct answer.' : `Not correct. The answer is "${q.expected_answer}".` };
        }
        if (!studentAnswer.trim()) return { ...base, obtained_marks: 0, marks_source: 'KEY' as MarksSource, feedback: 'No answer written.' };
        const g = ai[q.question_number] || (ai as any)[String(q.question_number)];
        if (g && Number.isFinite(Number(g.obtained_marks))) {
            const m = Math.min(q.marks, Math.max(0, Number(g.obtained_marks)));
            return { ...base, obtained_marks: m, ai_suggested_marks: m, marks_source: 'AI_ESTIMATE' as MarksSource, feedback: String(g.feedback || ''), correction: String(g.correction || '') };
        }
        return { ...base, obtained_marks: 0, marks_source: 'NOT_GRADED' as MarksSource, feedback: 'Not graded yet: the AI did not answer. Your teacher will grade it.' };
    });
};
