import { Request, Response } from 'express';
import LiveExamRoom, { ILiveExamQuestion } from './models/live_exam.model';
import { logger } from '../../shared/utils/logger';
import { getProviderResponse } from '../../shared/services/openai.service';

const generateLiveExamQuestions = async (
    subject: string,
    standard: string,
    topic: string,
    board: string,
    totalQuestions: number,
    language: string = 'English'
): Promise<ILiveExamQuestion[]> => {
    // 1. Fetch last 3 exams on the same topic to retrieve past questions and exclude them
    let excludeList: string[] = [];
    try {
        const pastRooms = await LiveExamRoom.find({ topic, subject })
            .select('questions')
            .sort({ createdAt: -1 })
            .limit(3);
        if (pastRooms && pastRooms.length > 0) {
            excludeList = pastRooms.flatMap(r => r.questions?.map(q => q.question) || []).filter(Boolean);
        }
    } catch (e) {
        logger.error(`[LiveExamController] Error fetching past questions: ${e}`);
    }

    // the ground: the chapter of the official textbook (curriculum master) and, when uploaded, its pages
    let ground = '';
    let grounded = false;
    try {
        const { findChapterGround, groundBlock } = require('./groundedQuestions');
        const g = await findChapterGround({ board, medium: language, className: standard, subject, topic });
        ground += groundBlock(g);
        grounded = g.found;
        const { bookTool } = require('./textbooks');
        const pages = await bookTool(`${subject} ${topic}`, standard);
        if (pages.ok) { grounded = true; ground += '\n\nTEXTBOOK PAGES (write the questions from these):\n' + pages.items.map((i: any) => `[${i.title}]\n${i.text}`).join('\n\n'); }
    } catch (e) {
        logger.error(`[LiveExamController] ground lookup failed: ${e}`);
    }

    const seed = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const excludeInstructions = excludeList.length > 0
        ? `\nCRITICAL EXCLUSION LIST: You MUST NOT generate any of the following questions (they were already used in recent sessions):\n${excludeList.map((q, idx) => `${idx + 1}. "${q}"`).join('\n')}`
        : '';

    const prompt = `You are an expert exam paper setter for Indian school & competitive education.
Board: ${board}
Class/Standard: ${standard}
Subject: ${subject}
Chapter/Topic: ${topic}
Total Questions: ${totalQuestions}
EXAM MEDIUM / LANGUAGE: ${language}
RANDOM GENERATION SEED: ${seed}

VARIETY & DEPTH REQUIREMENT:
- You MUST generate a completely unique set of questions.
- Rotate through different concepts, mathematical formulas, numerical problems, chemical reactions, experimental observations, and application-based questions within ${topic}.
- Do NOT repeat the same question structure or concept multiple times in this test.
- Every question must test a different subtopic or angle of ${topic} to cover the syllabus comprehensively.${excludeInstructions}

CRITICAL INSTRUCTION: You MUST write the ENTIRE question text, ALL 4 options (A, B, C, D), and the explanation strictly in the "${language}" language (for example, if ${language} is Gujarati write in Gujarati script, if Hindi write in Devanagari Hindi script, if English write in English).

${ground}

Generate exactly ${totalQuestions} Multiple Choice Questions (MCQs) for this topic.${grounded ? ' Use only what the syllabus chapter and the textbook pages above contain.' : ''}
Every question has exactly 4 different options and exactly one correct option; "correctAnswer" is its index (0, 1, 2 or 3). Check the answer before writing it.
Respond ONLY with a raw JSON array. Do NOT use markdown code blocks or backticks.
Format:
[
  {
    "question_number": 1,
    "question": "Question text in ${language} here?",
    "options": ["Option A in ${language}", "Option B in ${language}", "Option C in ${language}", "Option D in ${language}"],
    "correctAnswer": 0,
    "marks": 1,
    "topic": "${topic}",
    "explanation": "Detailed solution explanation in ${language} here."
  }
]`;

    try {
        const messages = [
            { role: 'system', content: 'You generate accurate curriculum-aligned MCQ exam papers in JSON format with maximum question variety.' },
            { role: 'user', content: prompt }
        ];
        // variety comes from the exclusion list and the seed; a low temperature keeps the answers right
        const res = await getProviderResponse(messages, { jsonMode: true, maxTokens: 4000, temperature: 0.4, taskType: 'chat' });
        let text = res?.choices?.[0]?.message?.content || '[]';
        if (text.includes('```')) {
            text = text.replace(/```json/gi, '').replace(/```/g, '').trim();
        }
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : (parsed.questions || parsed.data || []);
        
        if (Array.isArray(list) && list.length > 0) {
            const letter: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };
            const mapped = list
                .map((q: any) => {
                    const options = Array.isArray(q.options) ? q.options.map((o: any) => String(o ?? '').trim()) : [];
                    const raw = q.correctAnswer;
                    const answer = typeof raw === 'number' ? raw : typeof raw === 'string' && /^[0-3]$/.test(raw.trim()) ? Number(raw.trim()) : letter[String(raw || '').trim().toUpperCase()];
                    const question = String(q.question || '').trim();
                    const valid = question && options.length === 4 && options.every((o: string) => o) && new Set(options.map((o: string) => o.toLowerCase())).size === 4
                        && Number.isInteger(answer) && answer >= 0 && answer <= 3;
                    return valid ? { question, options, correctAnswer: answer, marks: Number(q.marks) > 0 ? Number(q.marks) : 1, topic: q.topic || topic, explanation: String(q.explanation || '').trim() } : null;
                })
                .filter(Boolean)
                .map((q: any, idx: number) => ({ question_number: idx + 1, ...q }));
            if (mapped.length < list.length) logger.warn(`[LiveExamController] ${list.length - mapped.length} question(s) without a valid answer key were dropped`);

            return mapped.slice(0, totalQuestions);
        }
    } catch (err: any) {
        logger.error(`[LiveExamController] AI question generation error: ${err.message}`);
    }

    return [];
};

export const liveExamController = {
    // ─── Create Live Exam Room ───────────────────────────────────────────────
    createRoom: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            if (!user) {
                return res.status(401).json({ success: false, message: 'Unauthorized' });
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
            const questions = await generateLiveExamQuestions(subject, standard, topic, board, Number(totalQuestions) || 10, language);
            if (!questions.length) {
                return res.status(503).json({ success: false, code: 'NO_QUESTIONS', message: 'The questions could not be made right now (the AI is not connected or gave no checked answers). Try again.' });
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
            return res.json({ success: true, room });
        } catch (err: any) {
            logger.error('[LiveExamController] createRoom error:', err);
            return res.status(500).json({ success: false, message: err.message || 'Failed to create live exam room' });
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

            return res.json({ success: true, room });
        } catch (err: any) {
            logger.error('[LiveExamController] joinRoom error:', err);
            return res.status(500).json({ success: false, message: err.message || 'Failed to join live exam room' });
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
            return res.json({ success: true, room });
        } catch (err: any) {
            return res.status(500).json({ success: false, message: err.message });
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

            return res.json({ success: true, room });
        } catch (err: any) {
            return res.status(500).json({ success: false, message: err.message });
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
            return res.json({ success: true, room, result: updatedParticipant });
        } catch (err: any) {
            logger.error('[LiveExamController] submitExam error:', err);
            return res.status(500).json({ success: false, message: err.message });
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

            return res.json({ success: true, room });
        } catch (err: any) {
            logger.error('[LiveExamController] endExam error:', err);
            return res.status(500).json({ success: false, message: err.message });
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

            return res.json({ success: true, rooms });
        } catch (err: any) {
            logger.error('[LiveExamController] getUserHistory error:', err);
            return res.status(500).json({ success: false, message: err.message });
        }
    }
};
