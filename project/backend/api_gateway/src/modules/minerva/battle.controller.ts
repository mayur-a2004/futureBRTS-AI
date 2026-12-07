import { Request, Response } from 'express';
import { chapterChoiceOf, resolveChapter } from './curriculum/chapterSource';
import { TextbookError } from './textbooks';
import ArenaRoom, { ARENA_MODE_SIZES, calculateTeamHP, IArenaQuestion, BASE_HP_PER_PLAYER } from './models/quiz_battle.model';
import User from '../auth/user.model';
import { logger } from '../../shared/utils/logger';
import { SocketService, roomForPlayers } from '../../services/socket.service';
import MinervaStudentProfile from './models/minerva_student_profile.model';
import { questionsFromBook, questionErrorBody, schoolClass, sameSubject } from './bookQuestions';
import { Textbook } from './models/textbook.model';

// The 500 answer: the raw error goes only to the server log.
const serverError = (res: Response, where: string, err: any) => {
    const ref = Math.random().toString(36).slice(2, 10);
    logger.error(`[Arena] ${where} ref ${ref}: ${err?.stack || err}`);
    return res.status(500).json({ success: false, message: `Something went wrong (ref ${ref})` });
};

// ─── Topic cleaner (extracts plain topic from stringified JSON or cleans brackets) ─
const cleanTopic = (topic: string): string => {
    if (!topic) return '';
    let str = topic.trim();
    // If it is stringified JSON array/object, extract the actual values
    if ((str.startsWith('[') && str.endsWith(']')) || (str.startsWith('{') && str.endsWith('}'))) {
        try {
            const parsed = JSON.parse(str);
            if (Array.isArray(parsed)) {
                const first = parsed[0];
                if (first && typeof first === 'object') {
                    // e.g. [{"html": "HTML"}]
                    str = Object.values(first)[0] as string;
                } else if (typeof first === 'string') {
                    str = first;
                }
            } else if (parsed && typeof parsed === 'object') {
                // e.g. {"html": "HTML"}
                str = Object.values(parsed)[0] as string;
            }
        } catch {
            // ignore and fallback
        }
    }
    // If it is still wrapped in quotes or brackets, strip them
    str = str.replace(/[\[\]{}"]/g, '').trim();
    return str;
};



// Helper to randomly shuffle options and adjust correctAnswer index for dynamic variation
const shuffleQuestionOptions = (questionObj: any) => {
    if (!questionObj.options || !Array.isArray(questionObj.options) || questionObj.options.length === 0) {
        return questionObj;
    }
    const originalOptions = questionObj.options.map((opt: any) => String(opt || '').trim()).filter(Boolean);
    if (originalOptions.length < 2) return questionObj;

    const correctText = originalOptions[questionObj.correctAnswer] || originalOptions[0];
    
    const shuffled = [...originalOptions];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const newCorrectIndex = shuffled.indexOf(correctText);
    return {
        ...questionObj,
        options: shuffled,
        correctAnswer: newCorrectIndex >= 0 ? newCorrectIndex : 0
    };
};

// ─── Questions of a battle ────────────────────────────────────────────────────
// From the pages of the official textbook (each question names its page), checked by the server:
// quote on the page, calculator for number answers, a second reading. A school class with no
// uploaded book gets NO_TEXTBOOK (the screen says "kitab nahi judi"); nothing comes from AI memory.
const generateDynamicQuestions = async (
    subject: string,
    standard: string,
    topic: string,
    board: string,
    difficulty: string,
    totalRounds: number,
    medium?: string
): Promise<IArenaQuestion[]> => {
    const set = await questionsFromBook({
        board, standard, subject, topic: cleanTopic(topic) || topic, language: medium,
        count: totalRounds, difficulty, type: 'MCQ',
    });
    if (set.dropped.length) logger.info(`[Arena] ${set.dropped.length} unsure question(s) dropped for ${board}/${standard}/${subject}`);
    return set.questions.map(q => shuffleQuestionOptions({
        question: q.question,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        difficulty: q.difficulty,
        grade: standard,
        subject,
        board,
        topicRef: topic,
        source: q.source,
        page: q.page,
        bookTitle: q.bookTitle,
        sourceUrl: q.sourceUrl,
        chapter: q.chapter,
        evidence: q.evidence,
    }));
};

/** A joiner's set has as many questions as the room: real checked questions, repeated when fewer came back. */
const fitToRounds = (qs: IArenaQuestion[], rounds: number) => qs.length >= rounds ? qs.slice(0, rounds) : Array.from({ length: rounds }, (_, i) => qs[i % qs.length]);

// ─── Controller ────────────────────────────────────────────────────────────────
export const battleController = {

    // Get current active room for user
    myActiveRoom: async (req: Request, res: Response) => {
        try {
            const hostUser = (req as any).user;
            const userId = hostUser._id || hostUser.id;

            const room = await ArenaRoom.findOne({
                status: { $in: ['WAITING', 'LOBBY_READY', 'ACTIVE'] },
                'players.userId': userId
            })
            .populate('players.userId', 'firstName lastName grade')
            .populate('hostId', 'firstName lastName');

            if (!room) {
                return res.status(200).json({ success: true, room: null });
            }

            res.status(200).json({ success: true, room: roomForPlayers(room) });
        } catch (err: any) {
            logger.error('[Arena] myActiveRoom error:', err);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // Create a new arena room
    createRoom: async (req: Request, res: Response) => {
        try {
            // a chapter chosen from the curriculum (board → medium → class → subject → textbook →
            // chapter): checked on the server against DIKSHA, its official chapter PDF read, and the
            // board / subject / class / chapter of the battle taken from there (not from the browser)
            let chapterSource: any = null;
            if (req.body?.bookId || req.body?.unitId) {
                const c = chapterChoiceOf({ board: req.body.board, medium: req.body.medium || req.body.language, class: req.body.grade, subject: req.body.subject, bookId: req.body.bookId, unitId: req.body.unitId });
                if ('error' in c) return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', message: c.error });
                try {
                    chapterSource = await resolveChapter(c, String((req as any).user?._id || (req as any).user?.id));
                } catch (e: any) {
                    if (e instanceof TextbookError) return res.status(e.status).json({ success: false, code: e.code, message: e.message }); // safe-error: typed user-facing error
                    throw e;
                }
                req.body = { ...req.body, board: chapterSource.board, subject: chapterSource.subject, topic: chapterSource.chapterTitle, grade: chapterSource.classLevel, language: chapterSource.medium };
            }
            const {
                mode,
                subject,
                topic,
                difficulty,
                totalRounds,
                aiDifficulty,
                grade,
                isDaily,
                battleStyle,
                board,
                semester,
                roomType,
                invitedStudentIds,
                language
            } = req.body;
            const hostUser = (req as any).user;

            if (!mode || !subject) {
                return res.status(400).json({ success: false, message: 'mode and subject are required.' });
            }

            // ─── Clean & validate topic (strip any JSON artifacts) ───────────────
            // the daily challenge reads the whole book of the subject; any other battle needs its chapter
            const cleanedTopic = cleanTopic(topic);
            if (!cleanedTopic && !isDaily) {
                return res.status(400).json({ success: false, message: 'Topic/Chapter is required to start a battle!' });
            }
            if (!board || !board.trim()) {
                return res.status(400).json({ success: false, message: 'Exam Board is required!' });
            }

            const sizes = ARENA_MODE_SIZES[mode];
            if (!sizes) {
                return res.status(400).json({ success: false, message: `Unknown mode: ${mode}` });
            }

            // Daily challenge limit check
            const User = require('../auth/user.model').default;
            const fullUser = await User.findById(hostUser._id || hostUser.id);
            if (isDaily && fullUser?.lastDailyChallengePlayedAt) {
                const today = new Date().toDateString();
                const lastPlayed = new Date(fullUser.lastDailyChallengePlayedAt).toDateString();
                if (today === lastPlayed) {
                    return res.status(400).json({
                        success: false,
                        message: 'You have already completed today\'s Daily Challenge. Come back tomorrow!'
                    });
                }
            }

            const [teamASize, teamBSize] = sizes;
            const wantedRounds = Math.max(1, Math.min(Number(totalRounds) || 10, 30)); // rule: 10 rounds unless chosen, at most 30
            const diff = difficulty || 'Medium';
            const hostGrade = grade || hostUser.grade || '';
            if (!String(hostGrade).trim()) {
                return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', message: 'Choose the class (standard) for the battle.' });
            }

            const teamAHp = calculateTeamHP(teamASize, teamBSize === 0 ? 1 : teamBSize);
            const teamBHp = mode === 'SOLO_VS_AI' ? teamAHp : calculateTeamHP(teamBSize, teamASize);

            const prefix = roomType === 'TEACHER_ROOM' ? 'TEACH-' : (isDaily ? 'DAILY-' : 'ARENA-');
            const code = prefix + Math.floor(100000 + Math.random() * 900000).toString();

            const normalized = cleanedTopic;
            const shownTopic = cleanedTopic || `${subject} (whole book)`;

            const hostProfile = await MinervaStudentProfile.findOne({ userId: hostUser._id });
            const hostMedium = language || hostProfile?.language_preference || hostProfile?.medium || 'english';

            // the host's questions, from the official textbook (NO_TEXTBOOK when it is not uploaded)
            let hostQuestions: IArenaQuestion[];
            try {
                hostQuestions = await generateDynamicQuestions(subject, String(hostGrade), normalized, board, diff, wantedRounds, hostMedium);
            } catch (e: any) {
                const known = questionErrorBody(e);
                if (known) return res.status(known.status).json(known.body);
                throw e;
            }
            // only checked questions: the battle has as many rounds as passed the checks
            const rounds = hostQuestions.length;

            const playerQuestionsMap: Record<string, IArenaQuestion[]> = {
                [hostUser._id.toString()]: hostQuestions
            };

            // Track shared question sets by "teamLabel-grade" key
            const sharedSets: Record<string, IArenaQuestion[]> = {
                [`A-${hostGrade}`]: hostQuestions
            };

            const initialTeams = new Map();
            const labels: ('A'|'B'|'C'|'D'|'E'|'F')[] = ['A', 'B', 'C', 'D', 'E', 'F'];
            for (const label of labels) {
                initialTeams.set(label, {
                    label,
                    hp: label === 'A' ? 1000 : 0,
                    maxHp: label === 'A' ? 1000 : 0,
                    playerIds: label === 'A' ? [hostUser._id] : []
                });
            }

            const room = await ArenaRoom.create({
                roomCode: code,
                hostId: hostUser._id,
                status: 'WAITING',
                mode,
                battleStyle: battleStyle || 'SPEED_RACE',
                currentTurn: 'A',
                teamASizeTarget: mode === 'CUSTOM_BATTLE' ? 4 : teamASize,
                teamBSizeTarget: mode === 'CUSTOM_BATTLE' ? 4 : (teamBSize === 0 ? 1 : teamBSize),
                subject,
                standard: String(hostGrade),
                board: board,
                topic: shownTopic,
                topicConcept: normalized,
                topicRaw: cleanedTopic,
                semester: semester || undefined,
                roomType: roomType || 'OPEN_ARENA',
                invitedStudentIds: invitedStudentIds || [],
                playerQuestions: playerQuestionsMap,
                sharedQuestionSets: sharedSets,
                players: [{
                    userId: hostUser._id,
                    firstName: hostUser.firstName,
                    grade: hostGrade,
                    board: board,
                    team: 'A',
                    hp: BASE_HP_PER_PLAYER,
                    score: 0,
                    answersRecord: [],
                    powerups: { shield: true, doubleStrike: true, freeze: true, fiftyFifty: true },
                    powerupsUsed: [],
                    streakCount: 0,
                    hasFinished: false,
                    isConnected: true
                }],
                teamA: { label: 'A', hp: teamAHp, maxHp: teamAHp, playerIds: [hostUser._id] },
                teamB: { label: 'B', hp: teamBHp, maxHp: teamBHp, playerIds: [] },
                teams: initialTeams,
                roundStates: [],
                currentRound: 0,
                totalRounds: rounds,
                aiDifficulty: mode === 'SOLO_VS_AI' ? (aiDifficulty || 'SCHOLAR') : undefined,
                aiTeam: mode === 'SOLO_VS_AI' ? 'B' : undefined,
                winnerId: null,
                winnerTeam: null
            });

            res.status(200).json({ success: true, room: roomForPlayers(room) });
        } catch (err: any) {
            logger.error('[Arena] createRoom error:', err);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // Get a single room (for joining via code)
    // SEC-5: Strip correctAnswer from questions before returning
    getRoom: async (req: Request, res: Response) => {
        try {
            const { roomCode } = req.params;
            const room = await ArenaRoom.findOne({ roomCode })
                .populate('players.userId', 'firstName lastName grade')
                .populate('hostId', 'firstName lastName');

            if (!room) {
                return res.status(404).json({ success: false, message: 'Room not found.' });
            }

            // SEC-5: the answers (and the book words that hold them) stay on the server
            const roomObj = roomForPlayers(room);
            res.status(200).json({ success: true, room: roomObj });
        } catch (err: any) {
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // List active WAITING rooms (lobby browser)
    listActiveRooms: async (req: Request, res: Response) => {
        try {
            const rooms = await ArenaRoom.find({ status: { $in: ['WAITING', 'LOBBY_READY'] } })
                .populate('hostId', 'firstName lastName grade')
                .sort({ createdAt: -1 })
                .limit(20);
            res.status(200).json({ success: true, rooms: rooms.map(r => roomForPlayers(r)) });
        } catch (err: any) {
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // Join a room by code (Team assignment)
    joinRoom: async (req: Request, res: Response) => {
        try {
            const { roomCode, team, grade, board, subject, topic, joinMode } = req.body;  // team: 'A' | 'B', grade/board/subject/topic: optional overrides
            const joiningUser = (req as any).user;

            const room = await ArenaRoom.findOne({ roomCode });
            if (!room) {
                return res.status(404).json({ success: false, message: 'Room not found.' });
            }

            const alreadyJoined = room.players.some(
                (p: any) => p.userId.toString() === joiningUser._id.toString()
            );

            if (alreadyJoined) {
                if (room.status === 'FINISHED') {
                    return res.status(400).json({ success: false, message: 'Match already finished.' });
                }

                // Mark player as connected
                const player = room.players.find((p: any) => p.userId.toString() === joiningUser._id.toString());
                if (player) {
                    player.isConnected = true;
                }
                await room.save();

                const updatedRoom = await ArenaRoom.findOne({ roomCode })
                    .populate('players.userId', 'firstName lastName grade')
                    .populate('hostId', 'firstName lastName');

                return res.status(200).json({ success: true, room: updatedRoom ? roomForPlayers(updatedRoom) : null, reconnected: true });
            }

            if (room.status === 'ACTIVE' || room.status === 'FINISHED') {
                return res.status(400).json({ success: false, message: 'Match already started or finished.' });
            }

            const targetTeam = team || 'B';
            const teamPlayers = room.players.filter((p: any) => p.team === targetTeam);
            const targetSize = room.mode === 'CUSTOM_BATTLE' ? 4 : (targetTeam === 'A' ? room.teamASizeTarget : room.teamBSizeTarget);

            if (teamPlayers.length >= targetSize) {
                return res.status(400).json({ success: false, message: `Team ${targetTeam} is already full.` });
            }

            // the joiner's own class and board, else the room's (never an invented one)
            const joinerGrade = grade || joiningUser.grade || room.standard;
            const joinerBoard = board || joiningUser.board || room.board;
            // Custom overrides: joiner can specify their own subject & topic in 'CUSTOM' mode
            const joinerSubject = (joinMode === 'CUSTOM' && subject) ? subject : room.subject;
            const joinerTopic = (joinMode === 'CUSTOM' && topic && topic.trim()) ? topic.trim() : (room.topicConcept || room.topic);
            const diff = (room as any).difficulty || 'Medium';

            const joinerProfile = await MinervaStudentProfile.findOne({ userId: joiningUser._id });
            const joinerMedium = joinerProfile?.medium || 'english';

            let gradeQuestions: IArenaQuestion[] = [];

            if (room.roomType === 'TEACHER_ROOM') {
                // In a teacher room, all students get the host's questions (teacher-defined board)
                const hostQuestions = (room.playerQuestions as any).get(room.hostId.toString());
                gradeQuestions = hostQuestions;

                if (!gradeQuestions || gradeQuestions.length === 0) {
                    const sharedKey = `shared-${room.board}`;
                    gradeQuestions = (room.sharedQuestionSets as any).get(sharedKey);
                    if (!gradeQuestions || gradeQuestions.length === 0) {
                        const hostProfile = await MinervaStudentProfile.findOne({ userId: room.hostId });
                        const hostMedium = hostProfile?.medium || 'english';

                        gradeQuestions = fitToRounds(await generateDynamicQuestions(
                            room.subject, String(room.standard), room.topicConcept, room.board, diff, room.totalRounds, hostMedium
                        ), room.totalRounds);
                        (room.sharedQuestionSets as any).set(sharedKey, gradeQuestions);
                    }
                }
            } else {
                // In an open arena: if joiner is in SAME mode AND shares host's grade/board/subject/topic, reuse host questions
                const hostQuestions = (room.playerQuestions as any).get(room.hostId.toString());
                const sameAsHost = 
                    joinMode !== 'CUSTOM' &&
                    hostQuestions && 
                    hostQuestions.length > 0 && 
                    String(joinerGrade) === String(room.standard) && 
                    joinerBoard === room.board &&
                    joinerSubject === room.subject &&
                    joinerTopic === (room.topicConcept || room.topic);

                if (sameAsHost) {
                    gradeQuestions = hostQuestions;
                } else {
                    // Generate personalized questions based on joiner's chosen settings
                    logger.info(`[Arena] Generating custom questions for ${joiningUser.firstName}: ${joinerSubject}/${joinerTopic}/${joinerBoard}/${joinerGrade}`);
                    gradeQuestions = fitToRounds(await generateDynamicQuestions(
                        joinerSubject, String(joinerGrade), joinerTopic, joinerBoard, diff, room.totalRounds, joinerMedium
                    ), room.totalRounds);
                }
            }

            (room.playerQuestions as any).set(joiningUser._id.toString(), gradeQuestions);

            // Add player
            room.players.push({
                userId: joiningUser._id,
                firstName: joiningUser.firstName,
                grade: joinerGrade,
                board: room.roomType === 'TEACHER_ROOM' ? room.board : joinerBoard, // Store relevant board
                team: targetTeam as 'A' | 'B',
                hp: BASE_HP_PER_PLAYER,
                score: 0,
                answersRecord: [],
                powerups: { shield: true, doubleStrike: true, freeze: true, fiftyFifty: true },
                powerupsUsed: [],
                streakCount: 0,
                hasFinished: false,
                isConnected: true
            } as any);

            if (room.mode === 'CUSTOM_BATTLE') {
                const tState = room.teams.get(targetTeam);
                if (tState) {
                    tState.playerIds.push(joiningUser._id);
                }
            } else {
                if (targetTeam === 'A') {
                    room.teamA.playerIds.push(joiningUser._id);
                } else {
                    room.teamB.playerIds.push(joiningUser._id);
                }
            }

            // Check if room is LOBBY_READY (all slots filled)
            const totalNeeded = room.teamASizeTarget + room.teamBSizeTarget;
            if (room.players.length >= totalNeeded) {
                room.status = 'LOBBY_READY';
            }

            await room.save();

            const updatedRoom = await ArenaRoom.findOne({ roomCode })
                .populate('players.userId', 'firstName lastName grade')
                .populate('hostId', 'firstName lastName');

            res.status(200).json({ success: true, room: updatedRoom ? roomForPlayers(updatedRoom) : null });
        } catch (err: any) {
            logger.error('[Arena] joinRoom error:', err);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // Switch team (Team Alpha <-> Team Omega) in lobby before match starts
    switchTeam: async (req: Request, res: Response) => {
        try {
            const { roomCode } = req.params;
            const { targetTeam } = req.body; // 'A' | 'B'
            const user = (req as any).user;
            const userIdStr = (user._id || user.id).toString();

            const room = await ArenaRoom.findOne({ roomCode });
            if (!room) {
                return res.status(404).json({ success: false, message: 'Room not found.' });
            }

            const isCustom = room.mode === 'CUSTOM_BATTLE';
            const allowedTeams = isCustom ? ['A', 'B', 'C', 'D', 'E', 'F'] : ['A', 'B'];

            if (!targetTeam || !allowedTeams.includes(targetTeam)) {
                return res.status(400).json({ success: false, message: 'Invalid target team.' });
            }

            if (room.status !== 'WAITING' && room.status !== 'LOBBY_READY') {
                return res.status(400).json({ success: false, message: 'Cannot switch teams after match has started.' });
            }

            const player = room.players.find((p: any) => p.userId.toString() === userIdStr);
            if (!player) {
                return res.status(404).json({ success: false, message: 'You are not in this room.' });
            }

            if (player.team === targetTeam) {
                return res.status(400).json({ success: false, message: `You are already on Team ${targetTeam}.` });
            }

            const targetTeamPlayers = room.players.filter((p: any) => p.team === targetTeam);
            const targetSize = isCustom ? 4 : (targetTeam === 'A' ? room.teamASizeTarget : room.teamBSizeTarget);

            if (targetTeamPlayers.length >= targetSize) {
                return res.status(400).json({ success: false, message: `Team ${targetTeam} is full.` });
            }

            // Move player to target team
            const oldTeam = player.team;
            player.team = targetTeam as any;

            if (isCustom) {
                const oldTeamState = room.teams.get(oldTeam);
                if (oldTeamState) {
                    oldTeamState.playerIds = oldTeamState.playerIds.filter((id: any) => id.toString() !== userIdStr);
                }
                const newTeamState = room.teams.get(targetTeam);
                if (newTeamState) {
                    newTeamState.playerIds.push(user._id || user.id);
                }
            } else {
                if (oldTeam === 'A') {
                    room.teamA.playerIds = room.teamA.playerIds.filter((id: any) => id.toString() !== userIdStr);
                } else {
                    room.teamB.playerIds = room.teamB.playerIds.filter((id: any) => id.toString() !== userIdStr);
                }

                if (targetTeam === 'A') {
                    room.teamA.playerIds.push(user._id || user.id);
                } else {
                    room.teamB.playerIds.push(user._id || user.id);
                }
            }

            // Recalculate HPs
            if (isCustom) {
                const labels: ('A'|'B'|'C'|'D'|'E'|'F')[] = ['A', 'B', 'C', 'D', 'E', 'F'];
                for (const label of labels) {
                    const tState = room.teams.get(label);
                    if (tState) {
                        const count = room.players.filter((p: any) => p.team === label).length;
                        tState.hp = count * BASE_HP_PER_PLAYER;
                        tState.maxHp = count * BASE_HP_PER_PLAYER;
                    }
                }
            } else {
                const teamAPlayersCount = room.players.filter((p: any) => p.team === 'A').length;
                const teamBPlayersCount = room.players.filter((p: any) => p.team === 'B').length;
                const newTeamAHp = calculateTeamHP(teamAPlayersCount || 1, teamBPlayersCount || 1);
                const newTeamBHp = room.mode === 'SOLO_VS_AI' ? newTeamAHp : calculateTeamHP(teamBPlayersCount || 1, teamAPlayersCount || 1);

                room.teamA.hp = newTeamAHp;
                room.teamA.maxHp = newTeamAHp;
                room.teamB.hp = newTeamBHp;
                room.teamB.maxHp = newTeamBHp;
            }

            await room.save();

            const updatedRoom = await ArenaRoom.findOne({ roomCode })
                .populate('players.userId', 'firstName lastName grade')
                .populate('hostId', 'firstName lastName');

            // Notify all room members via Socket Service
            try {
                const { SocketService } = require('../../services/socket.service');
                SocketService.getIO()?.to(roomCode).emit('arena_room_updated', roomForPlayers(updatedRoom || room));
            } catch (err: any) {
                logger.error('[Arena] Socket broadcast error on switchTeam:', err.message);
            }

            return res.status(200).json({ success: true, room: updatedRoom ? roomForPlayers(updatedRoom) : null });
        } catch (err: any) {
            logger.error('[Arena] switchTeam error:', err);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── School Leaderboard (Public) ─────────────────────────────────────────
    getSchoolLeaderboard: async (req: Request, res: Response) => {
        try {
            const { city, period = 'all' } = req.query;
            const User = require('../auth/user.model').default;

            // Build date filter for weekly/monthly periods
            const dateFilter: any = {};
            if (period === 'weekly') {
                const weekAgo = new Date();
                weekAgo.setDate(weekAgo.getDate() - 7);
                dateFilter.createdAt = { $gte: weekAgo };
            } else if (period === 'monthly') {
                const monthAgo = new Date();
                monthAgo.setMonth(monthAgo.getMonth() - 1);
                dateFilter.createdAt = { $gte: monthAgo };
            }

            // Build city filter
            const matchFilter: any = { schoolName: { $exists: true, $ne: '' }, ...dateFilter };
            if (city) matchFilter.city = { $regex: city as string, $options: 'i' };

            // Aggregate XP per school
            const schools = await User.aggregate([
                { $match: matchFilter },
                {
                    $group: {
                        _id: { schoolName: '$schoolName', city: '$city' },
                        totalXP: { $sum: '$xp' },
                        studentCount: { $sum: 1 },
                        totalBattles: { $sum: '$battleStats.totalBattles' },
                        totalWins: { $sum: '$battleStats.wins' },
                    }
                },
                { $sort: { totalXP: -1 } },
                { $limit: 50 },
                {
                    $project: {
                        _id: 0,
                        schoolName: '$_id.schoolName',
                        city: '$_id.city',
                        totalXP: 1,
                        studentCount: 1,
                        totalBattles: 1,
                        totalWins: 1,
                    }
                }
            ]);

            // Add rank
            const ranked = schools.map((s: any, i: number) => ({ ...s, rank: i + 1 }));
            res.status(200).json({ success: true, leaderboard: ranked, period, city: city || 'all' });
        } catch (err: any) {
            logger.error('[Arena] getSchoolLeaderboard error:', err);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── My Personal Battle Stats ─────────────────────────────────────────────
    getMyBattleStats: async (req: Request, res: Response) => {
        try {
            const userId = (req as any).user?.userId || (req as any).user?._id || (req as any).user?.id;

            // Find all finished rooms where the user was a player
            const rooms = await ArenaRoom.find({
                status: 'FINISHED',
                'players.userId': userId
            })
            .populate('players.userId', 'firstName lastName')
            .sort({ createdAt: -1 });

            let totalGames = 0;
            let wins = 0;
            let losses = 0;
            let draws = 0;

            const history = rooms.map(room => {
                totalGames++;
                
                // Find user's player record
                const myPlayer = room.players.find(p => p.userId && (p.userId as any)._id.toString() === userId.toString());
                const myTeam = myPlayer ? myPlayer.team : null;
                const myScore = myPlayer ? myPlayer.score : 0;

                // Determine if user won
                let isWinner = false;
                if (room.winnerTeam === 'DRAW') {
                    draws++;
                } else if (room.winnerTeam === myTeam) {
                    isWinner = true;
                    wins++;
                } else if (room.winnerId && room.winnerId.toString() === userId.toString()) {
                    isWinner = true;
                    wins++;
                } else {
                    losses++;
                }

                // Compile other participants
                const participants = room.players.map(p => {
                    const pUser = p.userId as any;
                    return {
                        name: pUser && pUser.firstName ? `${pUser.firstName} ${pUser.lastName || ''}` : p.firstName || 'Anonymous',
                        team: p.team,
                        score: p.score,
                        isSelf: pUser ? pUser._id.toString() === userId.toString() : false
                    };
                });

                return {
                    roomCode: room.roomCode,
                    subject: room.subject,
                    topic: room.topic || 'General Practice',
                    mode: room.mode,
                    battleStyle: room.battleStyle,
                    myTeam,
                    myScore,
                    winnerTeam: room.winnerTeam,
                    isWinner,
                    isDraw: room.winnerTeam === 'DRAW',
                    date: room.createdAt,
                    participants
                };
            });

            // Fetch User details for total XP
            const userDoc = await User.findById(userId).select('xp');
            const totalXp = userDoc ? (userDoc.xp || 0) : 0;

            res.status(200).json({
                success: true,
                stats: {
                    totalGames,
                    wins,
                    losses,
                    draws,
                    winRate: totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0,
                    totalXp
                },
                history
            });
        } catch (err: any) {
            logger.error('[Arena Stats] getMyBattleStats error:', err);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── Teacher Room Monitor (Real-time student progress tracking) ───────────
    monitorRoom: async (req: Request, res: Response) => {
        try {
            const { roomCode } = req.params;
            const room = await ArenaRoom.findOne({ roomCode });
            if (!room) {
                return res.status(404).json({ success: false, message: 'Room not found.' });
            }

            const playersInfo = room.players.map((p: any) => {
                const total = p.answersRecord?.length || 0;
                const correct = p.answersRecord?.filter((a: any) => a.isCorrect).length || 0;
                const wrong = total - correct;
                
                // Calculate average response time
                const totalTime = p.answersRecord?.reduce((sum: number, a: any) => sum + (a.timeMs || 0), 0) || 0;
                const avgSpeed = total > 0 ? Math.round(totalTime / total) / 1000 : 0; // in seconds

                return {
                    userId: p.userId,
                    name: p.firstName,
                    grade: p.grade,
                    team: p.team,
                    score: p.score,
                    totalAnswers: total,
                    correctAnswers: correct,
                    wrongAnswers: wrong,
                    avgSpeedSeconds: avgSpeed,
                    needsAttention: wrong >= 3
                };
            });

            res.status(200).json({
                success: true,
                roomCode: room.roomCode,
                subject: room.subject,
                topic: room.topic,
                status: room.status,
                battleStyle: (room as any).battleStyle,
                currentTurn: (room as any).currentTurn,
                currentRound: room.currentRound,
                totalRounds: room.totalRounds,
                teamAHp: room.teamA.hp,
                teamBHp: room.teamB.hp,
                players: playersInfo
            });
        } catch (err: any) {
            logger.error('[Arena Monitor] Error monitoring room:', err.message);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── Daily Challenge Status Checker ─────────────────────────────────────
    getDailyChallengeStatus: async (req: Request, res: Response) => {
        try {
            const userId = (req as any).user?.userId || (req as any).user?._id;
            const User = require('../auth/user.model').default;
            const userDoc = await User.findById(userId);

            let alreadyPlayed = false;
            if (userDoc?.lastDailyChallengePlayedAt) {
                const today = new Date().toDateString();
                const lastPlayed = new Date(userDoc.lastDailyChallengePlayedAt).toDateString();
                if (today === lastPlayed) {
                    alreadyPlayed = true;
                }
            }

            const SUBJECTS_ROTATION = ['Physics', 'Chemistry', 'Biology', 'Mathematics', 'History', 'Geography', 'Science', 'English', 'Social Studies'];
            const dayIndex = new Date().getDate() % SUBJECTS_ROTATION.length;
            const subject = SUBJECTS_ROTATION[dayIndex];

            res.status(200).json({
                success: true,
                alreadyPlayed,
                subject,
                difficulty: 'Medium',
                totalRounds: 10
            });
        } catch (err: any) {
            logger.error('[Daily Challenge] Error getting status:', err.message);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── Get Registered Schools by City ─────────────────────────────────────
    getSchoolsByCity: async (req: Request, res: Response) => {
        try {
            const { city } = req.query;
            if (!city) {
                return res.status(400).json({ success: false, message: 'City is required' });
            }
            const User = require('../auth/user.model').default;
            const schools = await User.distinct('schoolName', {
                city: { $regex: city as string, $options: 'i' },
                schoolName: { $exists: true, $ne: '' }
            });
            res.status(200).json({ success: true, schools });
        } catch (err: any) {
            logger.error('[Arena Schools] Error getting schools by city:', err.message);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── Get All Cities with Registered Users ─────────────────────────────────
    getCities: async (req: Request, res: Response) => {
        try {
            const User = require('../auth/user.model').default;
            const cities = await User.distinct('city', {
                city: { $exists: true, $ne: '' }
            });
            res.status(200).json({ success: true, cities });
        } catch (err: any) {
            logger.error('[Arena Cities] Error getting cities:', err.message);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── Leave or Disband Battle Room Lobby ─────────────────────────────────────
    leaveRoom: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const userId = user._id || user.id;

            const room = await ArenaRoom.findOne({
                status: { $in: ['WAITING', 'LOBBY_READY', 'ACTIVE'] },
                'players.userId': userId
            });

            if (!room) {
                return res.status(200).json({ success: true, message: 'Not in any active room' });
            }

            // Handle active battle forfeit / leave
            if (room.status === 'ACTIVE') {
                const leavingPlayer = room.players.find((p: any) => (p.userId._id || p.userId).toString() === userId.toString());
                if (leavingPlayer) {
                    leavingPlayer.isConnected = false;
                }

                // Check if all players from one team disconnected/forfeited
                if (room.mode === 'CUSTOM_BATTLE') {
                    const activeTeamsConnected = Array.from(new Set(
                        room.players
                            .filter((p: any) => (p as any).isConnected)
                            .map((p: any) => p.team)
                    ));

                    if (activeTeamsConnected.length <= 1) {
                        room.status = 'FINISHED';
                        room.winnerTeam = (activeTeamsConnected[0] || 'DRAW') as any;
                        if (SocketService) {
                            await SocketService._awardXP(room);
                        }
                    }
                } else {
                    const teamAConnected = room.players.filter((p: any) => p.team === 'A' && (p as any).isConnected).length;
                    const teamBConnected = room.players.filter((p: any) => p.team === 'B' && (p as any).isConnected).length;

                    if (room.mode === 'SOLO_VS_AI') {
                        room.status = 'FINISHED';
                        room.winnerTeam = 'B' as any; // AI wins
                    } else if (teamAConnected === 0 && teamBConnected > 0) {
                        room.status = 'FINISHED';
                        room.winnerTeam = 'B' as any;
                        if (SocketService) {
                            await SocketService._awardXP(room);
                        }
                    } else if (teamBConnected === 0 && teamAConnected > 0) {
                        room.status = 'FINISHED';
                        room.winnerTeam = 'A' as any;
                        if (SocketService) {
                            await SocketService._awardXP(room);
                        }
                    } else if (teamAConnected === 0 && teamBConnected === 0) {
                        room.status = 'FINISHED';
                        room.winnerTeam = 'DRAW' as any;
                    }
                }

                await room.save();

                if (SocketService) {
                    SocketService.emitToSession(room.roomCode, 'arena_forfeit', {
                        room: roomForPlayers(room),
                        forfeitedBy: userId,
                        forfeitedTeam: leavingPlayer?.team || 'A'
                    });
                }

                return res.status(200).json({ success: true, message: 'Forfeited battle successfully' });
            }

            const isHost = room.hostId.toString() === userId.toString();

            if (isHost) {
                room.status = 'FINISHED';
                room.winnerTeam = 'DRAW';
                await room.save();
                
                if (SocketService) {
                    SocketService.emitToSession(room.roomCode, 'arena_disbanded', { roomCode: room.roomCode });
                }
            } else {
                room.players = room.players.filter((p: any) => p.userId.toString() !== userId.toString()) as any;
                if (room.mode === 'CUSTOM_BATTLE') {
                    const labels: ('A'|'B'|'C'|'D'|'E'|'F')[] = ['A', 'B', 'C', 'D', 'E', 'F'];
                    for (const label of labels) {
                        const tState = room.teams.get(label);
                        if (tState) {
                            tState.playerIds = tState.playerIds.filter((id: any) => id.toString() !== userId.toString());
                        }
                    }
                } else {
                    room.teamA.playerIds = room.teamA.playerIds.filter((id: any) => id.toString() !== userId.toString());
                    room.teamB.playerIds = room.teamB.playerIds.filter((id: any) => id.toString() !== userId.toString());
                }

                if (room.status === 'LOBBY_READY') {
                    room.status = 'WAITING';
                }

                await room.save();

                const updatedRoom = await ArenaRoom.findOne({ roomCode: room.roomCode })
                    .populate('players.userId', 'firstName lastName grade')
                    .populate('hostId', 'firstName lastName');

                if (SocketService && updatedRoom) {
                    SocketService.emitToSession(room.roomCode, 'arena_lobby_update', { room: roomForPlayers(updatedRoom) });
                }
            }

            res.status(200).json({ success: true, message: isHost ? 'Room cancelled' : 'Left room successfully' });
        } catch (err: any) {
            logger.error('[Arena] leaveRoom error:', err);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── Normalize Topic Endpoint ──────────────────────────────────────────
    normalizeTopic: async (req: Request, res: Response) => {
        try {
            const { topic, subject, standard } = req.body;
            const cleaned = cleanTopic(topic);
            if (!cleaned) {
                return res.status(400).json({ success: false, message: 'Topic is required.' });
            }
            // The chapter of the uploaded textbook that the words point to (no AI, nothing invented):
            // "metals" → "Metals and Non-metals" when that chapter is uploaded; else the words as typed.
            const cls = schoolClass(String(standard || ''));
            const books = cls ? (await Textbook.find({ classLevel: cls, chapterName: { $exists: true, $ne: '' } }).select('subject chapterName chapterNumber board').lean()) : [];
            const want = cleaned.toLowerCase();
            const hit: any = books.find((b: any) => (!subject || sameSubject(b.subject, subject)) && String(b.chapterName).toLowerCase().includes(want))
                || books.find((b: any) => (!subject || sameSubject(b.subject, subject)) && want.includes(String(b.chapterName).toLowerCase()));
            res.status(200).json({ success: true, normalizedTopic: hit ? hit.chapterName : cleaned, matchedChapter: hit ? { chapterName: hit.chapterName, chapterNumber: hit.chapterNumber, board: hit.board } : null });
        } catch (err: any) {
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── Get Teacher Classroom Quiz Room Results ─────────────────────────────
    // SEC-6: Only host (teacher) can see results; emails only shown to host
    classroomResults: async (req: Request, res: Response) => {
        try {
            const { roomCode } = req.params;
            const user = (req as any).user;
            const userId = user._id || user.id;

            const room = await ArenaRoom.findOne({ roomCode, roomType: 'TEACHER_ROOM' })
                .populate('players.userId', 'firstName lastName email grade board')
                .populate('hostId', 'firstName lastName');

            if (!room) {
                return res.status(404).json({ success: false, message: 'Classroom quiz room not found.' });
            }

            // SEC-6: Only host can view results
            if (room.hostId.toString() !== userId.toString()) {
                return res.status(403).json({ success: false, message: 'Only the host teacher can view classroom results.' });
            }

            // Aggregate statistics
            const results = room.players.map((player: any) => {
                const totalQuestions = room.totalRounds;
                const correctCount = player.answersRecord.filter((a: any) => a.isCorrect).length;
                const wrongCount = player.answersRecord.filter((a: any) => !a.isCorrect && a.selectedOption !== null).length;
                const unansweredCount = totalQuestions - player.answersRecord.length;

                const avgTimeMs = player.answersRecord.length > 0
                    ? Math.round(player.answersRecord.reduce((acc: number, cur: any) => acc + cur.timeMs, 0) / player.answersRecord.length)
                    : 0;

                // SEC-6: Only include email for host viewing
                return {
                    userId: player.userId?._id,
                    name: `${player.userId?.firstName || player.firstName} ${player.userId?.lastName || ''}`.trim(),
                    email: player.userId?.email, // Host sees emails
                    board: player.board,
                    grade: player.grade,
                    score: player.score,
                    correctCount,
                    wrongCount,
                    unansweredCount,
                    avgTimeSec: +(avgTimeMs / 1000).toFixed(1),
                    hasFinished: player.hasFinished
                };
            }).sort((a, b) => b.score - a.score);

            // Compute question-wise analysis (find hardest question)
            const questionStats: Record<number, { text: string; correct: number; total: number }> = {};
            
            // Populate questions text
            const hostQuestions = (room.playerQuestions as any).get(room.hostId.toString()) || [];
            hostQuestions.forEach((q: any, idx: number) => {
                questionStats[idx] = { text: q.question, correct: 0, total: 0 };
            });

            room.players.forEach((player: any) => {
                player.answersRecord.forEach((ans: any) => {
                    const qIdx = ans.questionId;
                    if (questionStats[qIdx]) {
                        questionStats[qIdx].total += 1;
                        if (ans.isCorrect) {
                            questionStats[qIdx].correct += 1;
                        }
                    }
                });
            });

            const questionAnalysis = Object.entries(questionStats).map(([idx, stats]) => ({
                questionIndex: +idx,
                questionText: stats.text,
                correctPercentage: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
                totalAnswers: stats.total
            })).sort((a, b) => a.correctPercentage - b.correctPercentage); // lowest percentage (hardest) first

            res.status(200).json({
                success: true,
                roomInfo: {
                    roomCode: room.roomCode,
                    subject: room.subject,
                    topicConcept: room.topicConcept,
                    standard: room.standard,
                    difficulty: (room as any).difficulty || 'Medium',
                    createdAt: room.createdAt,
                    status: room.status
                },
                results,
                questionAnalysis
            });
        } catch (err: any) {
            logger.error('[Arena] classroomResults error:', err);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── Get Classroom Quizzes for Teacher ───────────────────────────────────
    listTeacherRooms: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const userId = user._id || user.id;

            const rooms = await ArenaRoom.find({ hostId: userId, roomType: 'TEACHER_ROOM' })
                .populate('players.userId', 'firstName lastName')
                .sort({ createdAt: -1 });

            res.status(200).json({ success: true, rooms });
        } catch (err: any) {
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── Search Students to Invite (Classroom Quiz) ──────────────────────────
    // SEC-7: Escape regex, require auth, only show name/grade (no emails to other users)
    searchStudents: async (req: Request, res: Response) => {
        try {
            const { q, grade } = req.query;
            const filter: any = { status: 'active' }; // Only active users

            if (q) {
                const escapedQuery = String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // Escape regex
                filter.$or = [
                    { firstName: { $regex: escapedQuery, $options: 'i' } },
                    { lastName: { $regex: escapedQuery, $options: 'i' } }
                ];
                // Don't search by email - privacy
            }
            if (grade) {
                filter.grade = grade;
            }
            const students = await User.find(filter)
                .select('_id firstName lastName grade board') // SEC-7: No email exposed
                .limit(20);
            res.status(200).json({ success: true, students });
        } catch (err: any) {
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    },

    // ─── TEACHER FORCE STOP QUIZ ─────────────────────────────────────────────
    stopRoom: async (req: Request, res: Response) => {
        try {
            const { roomCode } = req.params;
            const teacher = (req as any).user;

            const room = await ArenaRoom.findOne({ roomCode });
            if (!room) {
                return res.status(404).json({ success: false, message: 'Room not found.' });
            }
            if (room.hostId.toString() !== (teacher._id || teacher.id).toString()) {
                return res.status(403).json({ success: false, message: 'Only the host teacher can stop this quiz.' });
            }
            if (room.status === 'CANCELLED' || room.status === 'FINISHED') {
                return res.status(400).json({ success: false, message: 'Room is already closed.' });
            }

            // Cancel the room
            room.status = 'CANCELLED' as any;
            await room.save();

            // Broadcast via Socket.io to all players so they get kicked out in real-time
            const { SocketService } = require('../../services/socket.service');
            SocketService.emitToSession(roomCode, 'arena_teacher_stopped', {
                roomCode,
                message: 'Quiz has been stopped by the teacher.',
                stoppedAt: new Date().toISOString()
            });

            logger.info(`[Arena] Teacher stopped room: ${roomCode} by ${teacher._id || teacher.id}`);
            res.status(200).json({ success: true, message: 'Quiz stopped and all students have been removed.' });
        } catch (err: any) {
            logger.error('[Arena] stopRoom error:', err);
            { const known = questionErrorBody(err); if (known) return res.status(known.status).json(known.body); return serverError(res, 'request', err); }
        }
    }
};





