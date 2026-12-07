import { Request, Response } from 'express';
import LiveExamRoom, { ILiveExamQuestion } from './models/live_exam.model';
import { logger } from '../../shared/utils/logger';
import { questionsFromBook, questionErrorBody } from './bookQuestions';
import { chapterChoiceOf, resolveChapter } from './curriculum/chapterSource';
import { TextbookError } from './textbooks';
const niceMedium = (m: string) => m ? m.charAt(0).toUpperCase() + m.slice(1).toLowerCase() : 'English';

// The questions of a live exam: from the pages of the official textbook, each with its page, and
// checked by the server (quote on the page, calculator, a second reading). No uploaded book for a
// school class → NO_TEXTBOOK; nothing is written from AI memory.
const generateLiveExamQuestions = async (
    subject: string,
    standard: string,
    topic: string,
    board: string,
    totalQuestions: number,
    language: string = 'English'
): Promise<ILiveExamQuestion[]> => {
    const set = await questionsFromBook({ board, standard, subject, topic, language, count: totalQuestions, type: 'MCQ' });
    if (set.dropped.length) logger.info(`[LiveExam] ${set.dropped.length} unsure question(s) dropped`);
    return set.questions.map((q, idx) => ({
        question_number: idx + 1,
        question: q.question,
        options: q.options!,
        correctAnswer: q.correctAnswer!,
        marks: 1,
        topic,
        explanation: q.explanation,
        source: q.source,
        page: q.page,
        bookTitle: q.bookTitle,
        sourceUrl: q.sourceUrl,
        chapter: q.chapter,
        evidence: q.evidence,
    } as any));
};

const serverError = (res: Response, err: any) => {
    const ref = Math.random().toString(36).slice(2, 10);
    logger.error(`[LiveExam] ref ${ref}: ${err?.stack || err}`);
    return res.status(500).json({ success: false, message: `Something went wrong (ref ${ref})` });
};

// The answers (and the explanation and book words that hold them) are shown to a person only
// once they cannot change their answers: after they submitted, after the exam ended, or to the
// teacher who runs a class exam and does not sit it.
const roomFor = (room: any, user: any) => {
    const plain = typeof room?.toObject === 'function' ? room.toObject() : room;
    const uid = String(user?._id || '');
    const me = (plain.participants || []).find((p: any) => String(p.userId) === uid);
    const isTeacherHost = String(plain.hostId) === uid && plain.mode === 'TEACHER_CLASS';
    const canSee = plain.status === 'FINISHED' || !!me?.submittedAt || isTeacherHost;
    if (canSee) return plain;
    return { ...plain, questions: (plain.questions || []).map((q: any) => { const { correctAnswer, explanation, evidence, ...safe } = q; return safe; }) };
};

export const liveExamController = {
    // ─── Create Live Exam Room ───────────────────────────────────────────────
    createRoom: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            if (!user) {
                return res.status(401).json({ success: false, message: 'Unauthorized' });
            }
            // a chapter chosen from the curriculum (board → medium → class → subject → textbook →
            // chapter): checked against DIKSHA on the server, its official PDF read, and the board /
            // class / subject / chapter of the room taken from there (not from the browser)
            if (req.body?.bookId || req.body?.unitId) {
                const c = chapterChoiceOf({ board: req.body.board, medium: req.body.medium, class: req.body.standard, subject: req.body.subject, bookId: req.body.bookId, unitId: req.body.unitId });
                if ('error' in c) return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', message: c.error });
                let ch;
                try { ch = await resolveChapter(c, String(user._id || user.id)); }
                catch (e: any) {
                    if (e instanceof TextbookError) return res.status(e.status).json({ success: false, code: e.code, message: e.message }); // safe-error: typed user-facing error
                    throw e;
                }
                req.body = { ...req.body, board: ch.board, standard: ch.classLevel, subject: ch.subject, topic: ch.chapterTitle, language: niceMedium(ch.medium),
                    title: `${ch.subjectName} — Chapter ${ch.chapterNumber}: ${ch.chapterTitle}` };
            }

            const {
                mode = 'PEER_GROUP',
                standard,
                board,
                subject,
                topic,
                totalQuestions = 10,
                durationMinutes = 15,
                language = 'English',
                title
            } = req.body;

            if (!standard || !board || !subject || !topic) {
                return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', message: 'standard, board, subject and topic are required.' });
            }
            const roomCode = 'LIVE-' + Math.floor(1000 + Math.random() * 9000);
            let questions: ILiveExamQuestion[];
            try {
                questions = await generateLiveExamQuestions(subject, standard, topic, board, Math.max(1, Math.min(Number(totalQuestions) || 10, 30)), language);
            } catch (e: any) {
                const known = questionErrorBody(e);
                if (known) return res.status(known.status).json(known.body);
                throw e;
            }

            const room = new LiveExamRoom({
                roomCode,
                hostId: user._id,
                hostName: user.firstName || 'Teacher/Host',
                mode,
                status: 'WAITING',
                title: title || `${subject}: ${topic} Live Assessment (${language})`,
                standard,
                board,
                subject,
                topic,
                language,
                totalQuestions: questions.length,
                totalMarks: questions.length,
                durationMinutes: Number(durationMinutes) || 15,
                questions,
                participants: [{
                    userId: user._id,
                    firstName: user.firstName || 'Host Student',
                    grade: standard,
                    board,
                    answers: {},
                    score: 0,
                    percentage: 0,
                    rank: 0,
                    timeTakenSeconds: 0
                }]
            });

            await room.save();
            return res.json({ success: true, room: roomFor(room, (req as any).user) });
        } catch (err: any) {
            logger.error('[LiveExamController] createRoom error:', err);
            return serverError(res, err);
        }
    },

    // ─── Join Live Exam Room ────────────────────────────────────────────────
    joinRoom: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const { roomCode } = req.params;

            const room = await LiveExamRoom.findOne({ roomCode: roomCode.toUpperCase() });
            if (!room) {
                return res.status(404).json({ success: false, message: 'Live Exam Room not found' });
            }

            const existing = room.participants.find(p => p.userId.toString() === user._id.toString());
            if (!existing) {
                room.participants.push({
                    userId: user._id,
                    firstName: user.firstName || 'Student',
                    grade: user.grade || room.standard,
                    board: user.board || room.board,
                    answers: {},
                    score: 0,
                    percentage: 0,
                    rank: 0,
                    timeTakenSeconds: 0
                });
                await room.save();
            }

            return res.json({ success: true, room: roomFor(room, (req as any).user) });
        } catch (err: any) {
            logger.error('[LiveExamController] joinRoom error:', err);
            return serverError(res, err);
        }
    },

    // ─── Get Room Details ──────────────────────────────────────────────────
    getRoom: async (req: Request, res: Response) => {
        try {
            const { roomCode } = req.params;
            const room = await LiveExamRoom.findOne({ roomCode: roomCode.toUpperCase() });
            if (!room) {
                return res.status(404).json({ success: false, message: 'Room not found' });
            }
            return res.json({ success: true, room: roomFor(room, (req as any).user) });
        } catch (err: any) {
            return serverError(res, err);
        }
    },

    // ─── Start Live Exam ───────────────────────────────────────────────────
    startExam: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const { roomCode } = req.params;

            const room = await LiveExamRoom.findOne({ roomCode: roomCode.toUpperCase() });
            if (!room) {
                return res.status(404).json({ success: false, message: 'Room not found' });
            }

            if (room.hostId.toString() !== user._id.toString()) {
                return res.status(403).json({ success: false, message: 'Only host can launch the exam' });
            }

            room.status = 'ACTIVE';
            room.startedAt = new Date();
            await room.save();

            return res.json({ success: true, room: roomFor(room, (req as any).user) });
        } catch (err: any) {
            return serverError(res, err);
        }
    },

    // ─── Submit Live Exam Answers ──────────────────────────────────────────
    submitExam: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const { roomCode } = req.params;
            const { answers = {}, timeTakenSeconds = 0 } = req.body;

            const room = await LiveExamRoom.findOne({ roomCode: roomCode.toUpperCase() });
            if (!room) {
                return res.status(404).json({ success: false, message: 'Room not found' });
            }

            const pIdx = room.participants.findIndex(p => p.userId.toString() === user._id.toString());
            if (pIdx === -1) {
                return res.status(400).json({ success: false, message: 'Participant not in room' });
            }

            // Calculate Score
            let score = 0;
            room.questions.forEach((q, idx) => {
                const userAns = answers[idx] ?? answers[String(idx)];
                if (typeof userAns === 'number' && userAns === q.correctAnswer) {
                    score += q.marks || 1;
                }
            });

            const percentage = Math.round((score / (room.totalMarks || 1)) * 100);

            room.participants[pIdx].answers = answers;
            room.participants[pIdx].submittedAt = new Date();
            room.participants[pIdx].score = score;
            room.participants[pIdx].percentage = percentage;
            room.participants[pIdx].timeTakenSeconds = timeTakenSeconds;

            // Recalculate Ranks for all participants who submitted
            const sorted = [...room.participants]
                .sort((a, b) => b.score - a.score || a.timeTakenSeconds - b.timeTakenSeconds);

            sorted.forEach((p, idx) => {
                const origIdx = room.participants.findIndex(x => x.userId.toString() === p.userId.toString());
                if (origIdx !== -1) {
                    room.participants[origIdx].rank = idx + 1;
                }
            });

            // Auto mark room as FINISHED if all participants submitted
            const allSubmitted = room.participants.every(p => p.submittedAt);
            if (allSubmitted) {
                room.status = 'FINISHED';
                room.finishedAt = new Date();
            }

            room.markModified('participants');
            await room.save();

            const updatedParticipant = room.participants[pIdx];
            return res.json({ success: true, room: roomFor(room, user), result: updatedParticipant });
        } catch (err: any) {
            logger.error('[LiveExamController] submitExam error:', err);
            return serverError(res, err);
        }
    },

    // ─── End Live Exam (Host manual override) ──────────────────────────────
    endExam: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const { roomCode } = req.params;

            const room = await LiveExamRoom.findOne({ roomCode: roomCode.toUpperCase() });
            if (!room) {
                return res.status(404).json({ success: false, message: 'Room not found' });
            }

            if (room.hostId.toString() !== user._id.toString()) {
                return res.status(403).json({ success: false, message: 'Only host can end the exam' });
            }

            room.status = 'FINISHED';
            room.finishedAt = new Date();
            await room.save();

            return res.json({ success: true, room: roomFor(room, (req as any).user) });
        } catch (err: any) {
            logger.error('[LiveExamController] endExam error:', err);
            return serverError(res, err);
        }
    },

    // ─── Get User Live Exam History (Candidate or Host) ───────────────────
    getUserHistory: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            if (!user) {
                return res.status(401).json({ success: false, message: 'Unauthorized' });
            }

            const rooms = await LiveExamRoom.find({
                $or: [
                    { hostId: user._id },
                    { 'participants.userId': user._id }
                ]
            }).sort({ createdAt: -1 }).limit(50);

            return res.json({ success: true, rooms: rooms.map(r => roomFor(r, user)) });
        } catch (err: any) {
            logger.error('[LiveExamController] getUserHistory error:', err);
            return serverError(res, err);
        }
    }
};
