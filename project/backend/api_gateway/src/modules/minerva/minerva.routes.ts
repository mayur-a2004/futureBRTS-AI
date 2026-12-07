// Trigger reload 2
import express from 'express';
import { minervaController } from './minerva.controller';
import { exportMinervaAnswer } from '../../shared/services/files/exportRoutes';
import { authMiddleware, guestOrAuthMiddleware, adminMiddleware } from '../../shared/middleware/auth.middleware';

import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

// Phase C imports
import { classTestScheduler } from './services/class_test_scheduler.service';
import { nepBlueprintPresetsService } from './services/nep_blueprint_presets.service';
import { teacherBattleNotesService } from './services/teacher_battle_notes.service';
import { examGeneratorClassTestLink } from './services/exam_generator_class_test_link.service';
import schoolFilesProxyRouter from '../erp_integration/school_files_proxy.service';

const router = express.Router();

// Setup Multer for Minerva student uploads
const uploadDir = path.join(__dirname, '../../../../uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB
});

// ─── OFFICIAL CURRICULUM REGISTRY ─────────────
router.get('/official-chapters', guestOrAuthMiddleware, minervaController.getOfficialChapters);

// ─── PROFILE ───────────────────────────────────
router.get('/profile', authMiddleware, minervaController.getProfile);
router.put('/profile', authMiddleware, minervaController.updateProfile);

// ─── DASHBOARD / STATS ─────────────────────────
router.get('/stats', authMiddleware, minervaController.getStats);
router.get('/student-digest', authMiddleware, minervaController.getStudentDigest);
router.post('/study-time/add', authMiddleware, minervaController.addStudyTime);

// ─── CHAT (Main entry point - Guest Allowed) ───
router.post('/chat', guestOrAuthMiddleware, minervaController.chat);
router.post('/chat/message/:messageId/feedback', authMiddleware, minervaController.logMessageFeedback);
router.get('/chat/message/:messageId/export', authMiddleware, exportMinervaAnswer); // the answer as PDF / Word / Excel
router.get('/chat/history', authMiddleware, minervaController.getChatHistory);
router.get('/chat/sessions', authMiddleware, minervaController.getChatSessions);
router.post('/chat/session', authMiddleware, minervaController.createChatSession);
router.get('/chat/session/:id', authMiddleware, minervaController.getChatSessionMessages);
router.put('/chat/session/:id', authMiddleware, minervaController.renameChatSession);
router.delete('/chat/session/:id', authMiddleware, minervaController.deleteChatSession);
router.put('/chat/session/:id/pin', authMiddleware, minervaController.togglePinChatSession);
router.post('/upload', authMiddleware, upload.single('file'), minervaController.uploadFile);

// ─── SMART BOARD MONGO SESSIONS ───────────────
router.post('/smartboard/save', authMiddleware, minervaController.saveSmartBoardSession);
router.get('/smartboard/history', authMiddleware, minervaController.getSmartBoardSessions);

// ─── SESSIONS ──────────────────────────────────
router.get('/sessions', authMiddleware, minervaController.getSessions);
router.get('/session/:id', authMiddleware, minervaController.getSession);
router.delete('/session/:id', authMiddleware, minervaController.deleteSession);
router.get('/session/:id/certificate', authMiddleware, minervaController.generateCertificate);

// ─── LEARNING (Node/Topic) ──────────────────────
router.post('/node/:id/learn', authMiddleware, minervaController.learnNode);
router.post('/node/:id/regenerate', authMiddleware, minervaController.regenerateNodeContent);
router.put('/node/:id/priority', authMiddleware, minervaController.updateNodePriority);
router.post('/node/:id/viva/evaluate', authMiddleware, minervaController.evaluateVivaAnswer);

// ─── TASKS / HOMEWORK ──────────────────────────
router.post('/task/:id/submit', authMiddleware, minervaController.submitTask);
router.delete('/task/:id', authMiddleware, minervaController.deleteTask);
router.post('/task/custom', authMiddleware, upload.single('attachment'), minervaController.createCustomTask);
router.get('/homework/today', authMiddleware, minervaController.getTodayHomework);
router.get('/tasks/list', authMiddleware, minervaController.getTasks);
router.get('/review/due', authMiddleware, minervaController.getDueReviews);

// ─── E-BUILDER ─────────────────────────────────
router.post('/builder/generate', authMiddleware, minervaController.generateMaterial);
router.get('/builder/history', authMiddleware, minervaController.getMaterialHistory);
router.delete('/builder/material/:id', authMiddleware, minervaController.deleteBuilderMaterial);

// ─── TRANSLATOR ──────────────────────────────
router.post('/translate', authMiddleware, minervaController.translateText);

// ─── EXAMS ─────────────────────────────────────
router.get('/exams', authMiddleware, minervaController.getExams);
router.post('/exam/generate', authMiddleware, minervaController.generateExam);
router.get('/exam/:id', authMiddleware, minervaController.getExam);
router.get('/exam/:id/peer-comparison', authMiddleware, minervaController.getExamPeerComparison);
router.delete('/exam/:id', authMiddleware, minervaController.deleteExam);
router.post('/exam/:id/submit', authMiddleware, minervaController.submitExam);
router.post('/exam/:id/appeal', authMiddleware, minervaController.appealExamQuestion);
router.post('/exam/:id/proctoring', authMiddleware, minervaController.reportProctoringViolation);
router.get('/leaderboard', authMiddleware, minervaController.getLeaderboard);

// ─── VIRTUAL LAB (Guest Allowed) ────────────────
router.get('/lab/youtube-search', guestOrAuthMiddleware, minervaController.labYoutubeSearch);
router.get('/lab/youtube-search-list', guestOrAuthMiddleware, minervaController.labYoutubeSearchList);
router.get('/lab/sketchfab-search', guestOrAuthMiddleware, minervaController.labSketchfabSearch);
router.get('/lab/sketchfab-search-list', guestOrAuthMiddleware, minervaController.labSketchfabSearchList);

// ─── PARENT VERIFICATION & PORTAL ────────────────
import { parentController } from './parent.controller';
router.put('/parent/details', authMiddleware, minervaController.updateParentDetails);
router.get('/parent/verify', minervaController.verifyParentEmail);
router.post('/parent/resend-verification', authMiddleware, minervaController.resendParentVerification);
router.get('/parent/report/:studentEmail', parentController.getStudentReport);

// ─── PYTHON CODE EXECUTION — DISABLED (SEC-1) ─────
// Python in the Lab runs in the student's browser (frontend/public/lab-runner.js); there is no server route.
// DISABLED 2026-11-23 per owner instruction: SEC-1 remote code execution without login.
// Re-enable only after a proper sandbox exists (Phase F, OD18).

// ─── QUIZ ARENA (Team Battle) ──────────────────────────────
import { battleController } from './battle.controller';
router.post('/battle/room', authMiddleware, battleController.createRoom);
router.post('/battle/room/join', authMiddleware, battleController.joinRoom);
router.post('/battle/room/leave', authMiddleware, battleController.leaveRoom);
router.post('/battle/room/:roomCode/switch-team', authMiddleware, battleController.switchTeam);
router.get('/battle/active', authMiddleware, battleController.myActiveRoom);
router.get('/battle/room/:roomCode', authMiddleware, battleController.getRoom);
router.get('/battle/rooms', authMiddleware, battleController.listActiveRooms);
router.get('/battle/room/:roomCode/monitor', authMiddleware, battleController.monitorRoom);
router.get('/battle/daily-status', authMiddleware, battleController.getDailyChallengeStatus);
// SEC-8: Add authMiddleware to normalize-topic
router.post('/battle/normalize-topic', authMiddleware, battleController.normalizeTopic);
router.get('/battle/teacher/rooms', authMiddleware, battleController.listTeacherRooms);
router.get('/battle/teacher/room/:roomCode/results', authMiddleware, battleController.classroomResults);
router.get('/battle/teacher/search-students', authMiddleware, battleController.searchStudents);
router.post('/battle/teacher/room/:roomCode/stop', authMiddleware, battleController.stopRoom);


// ─── SCHOOL LEADERBOARD (Public + City-filtered) ───────────────────────────
router.get('/school/leaderboard', battleController.getSchoolLeaderboard); // Public — no auth needed
router.get('/school/cities', battleController.getCities);
router.get('/school/by-city', battleController.getSchoolsByCity);
router.get('/battle/my-stats', authMiddleware, battleController.getMyBattleStats);

// ─── LIVE GROUP EXAM ARENA ───────────────────────────────────
import { liveExamController } from './live_exam.controller';
router.post('/live-exam/room', authMiddleware, liveExamController.createRoom);
router.post('/live-exam/room/:roomCode/join', authMiddleware, liveExamController.joinRoom);
router.get('/live-exam/room/:roomCode', authMiddleware, liveExamController.getRoom);
router.post('/live-exam/room/:roomCode/start', authMiddleware, liveExamController.startExam);
router.post('/live-exam/room/:roomCode/submit', authMiddleware, liveExamController.submitExam);
router.post('/live-exam/room/:roomCode/end', authMiddleware, liveExamController.endExam);
// ─── MARKET-DOMINANT ADVANCED FEATURES ───────────────────────
import { MinervaVoiceService } from './minerva_voice_service';
import { StudentKnowledgeGraphService } from './student_knowledge_graph.service';
import { SpacedRepetitionEngine } from './spaced_repetition_engine';

router.post('/voice/stream', authMiddleware, MinervaVoiceService.handleVoiceStream);
router.get('/knowledge-graph/memory', authMiddleware, async (req: any, res: any) => {
    try {
        const userId = req.user?.id || req.user?._id;
        const memory = await StudentKnowledgeGraphService.getStudentMemoryContext(userId);
        res.json({ success: true, memory });
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch knowledge memory' });
    }
});
router.get('/spaced-repetition/due-reviews', authMiddleware, async (req: any, res: any) => {
    try {
        const userId = req.user?.id || req.user?._id;
        const dueReviews = await SpacedRepetitionEngine.getDueReviews(userId);
        res.json({ success: true, dueReviews });
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch due reviews' });
    }
});

// ─── CHAPTER PDF GENERATOR & SEARCH ─────────────────────────
router.get('/chapter-pdf/download', minervaController.generateChapterPdf);
router.get('/chapter-pdf/details', minervaController.getChapterPdfDetails);

// ─── CURRICULUM MASTER (official textbooks from DIKSHA) ───────
import { curriculumSyncService } from './services/curriculum_sync.service';
const curriculumFail = (res: any, err: any) => {
    const ref = Math.random().toString(36).slice(2, 10);
    console.error(`[curriculum] ref ${ref}`, err);
    res.status(500).json({ success: false, message: `Something went wrong (ref ${ref})` });
};
// the change watcher, run now (admin): which textbooks changed on DIKSHA since the last run
router.post('/curriculum/sync/run', authMiddleware, adminMiddleware, async (_req: any, res: any) => {
    try { res.json({ success: true, ...(await curriculumSyncService.runDailySync()) }); } catch (err) { curriculumFail(res, err); }
});
// what DIKSHA has (boards, mediums, classes, subjects with their number of textbooks), for the dropdowns
router.get('/curriculum/catalog', guestOrAuthMiddleware, async (req: any, res: any) => {
    try {
        const q = req.query || {};
        res.json({ success: true, catalog: await curriculumSyncService.catalog({ board: q.board ? String(q.board) : undefined, medium: q.medium ? String(q.medium) : undefined, class: q.class ? String(q.class) : undefined }) });
    } catch (err: any) {
        res.status(502).json({ success: false, code: 'SOURCE_UNAVAILABLE', message: 'DIKSHA did not answer. Try again in a few minutes.' });
    }
});
router.get('/curriculum/sources', authMiddleware, (_req: any, res: any) => {
    res.json({ success: true, sources: curriculumSyncService.getSourceRegistry() });
});
// the chapters of one board / medium / class / subject (?book= picks one of the textbooks found)
router.get('/curriculum/:board/:medium/:class/:subject', guestOrAuthMiddleware, async (req: any, res: any) => {
    try {
        const { board, medium, class: class_, subject } = req.params;
        const curriculum = await curriculumSyncService.getCurriculum(board, medium === '-' ? '' : medium, class_, subject, req.query?.book ? String(req.query.book) : undefined);
        res.status(curriculum.status === 'NOT_AVAILABLE' ? 404 : 200).json({ success: curriculum.status !== 'NOT_AVAILABLE', curriculum });
    } catch (err) { curriculumFail(res, err); }
});

// ─── PHASE B: MEDIA & LANGUAGE ENGINE (Track V) ───────────────
import { mediaLanguageEngine } from './services/media_language_engine.service';
router.get('/media/youtube/search', authMiddleware, async (req: any, res: any) => {
    try {
        const { query, language = 'english', maxResults = 5 } = req.query;
        if (!query) return res.status(400).json({ success: false, error: 'query required' });
        const results = await mediaLanguageEngine.searchYouTube(query as string, language as string, Number(maxResults));
        res.json({ success: true, results });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/media/sketchfab/search', authMiddleware, async (req: any, res: any) => {
    try {
        const { query, language = 'english', maxResults = 10 } = req.query;
        if (!query) return res.status(400).json({ success: false, error: 'query required' });
        const results = await mediaLanguageEngine.searchSketchfab(query as string, language as string, Number(maxResults));
        res.json({ success: true, results });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/media/mermaid/generate', authMiddleware, async (req: any, res: any) => {
    try {
        const { prompt, language = 'english' } = req.body;
        if (!prompt) return res.status(400).json({ success: false, error: 'prompt required' });
        const diagram = await mediaLanguageEngine.generateMermaidWithRetry(prompt, language as string);
        res.json({ success: true, diagram });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/media/smartboard/steps', authMiddleware, async (req: any, res: any) => {
    try {
        const { topic, language = 'english' } = req.body;
        if (!topic) return res.status(400).json({ success: false, error: 'topic required' });
        const steps = mediaLanguageEngine.getDrawingTemplate(topic, language as string);
        res.json({ success: true, steps });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/media/language/preference', authMiddleware, async (req: any, res: any) => {
    try {
        const userId = req.user?.id || req.user?._id;
        const language = await mediaLanguageEngine.getUserLanguagePreference(userId);
        res.json({ success: true, language });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.put('/media/language/preference', authMiddleware, async (req: any, res: any) => {
    try {
        const userId = req.user?.id || req.user?._id;
        const { language } = req.body;
        await mediaLanguageEngine.setUserLanguagePreference(userId, language);
        res.json({ success: true, message: 'Language preference updated' });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ─── PHASE B: EXAM SYSTEM (Track X) ────────────────────────────
import { examSystemService } from './services/exam_system.service';
router.post('/exam/blueprint', authMiddleware, async (req: any, res: any) => {
    try {
        const { board, medium, class: class_, subject, overrides } = req.body;
        const blueprint = await examSystemService.generateBlueprint(board, medium, class_, subject, overrides);
        res.json({ success: true, blueprint });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/exam/generate', authMiddleware, async (req: any, res: any) => {
    try {
        const { blueprint, seed, language = 'english' } = req.body;
        const exam = await examSystemService.generateExamFromBlueprint(blueprint, seed, language);
        res.json({ success: true, exam });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/exam/class-test/create', authMiddleware, async (req: any, res: any) => {
    try {
        const { blueprint, assignedSections, startTime, endTime, allowRetake, shuffleQuestions } = req.body;
        const test = await examSystemService.createClassTest(req.user.id, { blueprint, assignedSections, startTime, endTime, allowRetake, shuffleQuestions });
        res.json({ success: true, test });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/exam/class-test/:testId/submit', authMiddleware, async (req: any, res: any) => {
    try {
        const { testId } = req.params;
        const { answers } = req.body;
        const result = await examSystemService.submitClassTest(testId, req.user.id, answers);
        res.json({ success: true, result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/exam/battle-paper', authMiddleware, async (req: any, res: any) => {
    try {
        const { subject, board, class: class_, topic, difficulty, totalQuestions, seed } = req.body;
        const exam = await examSystemService.generateBattlePaper({ subject, board, class: class_, topic, difficulty, totalQuestions, seed });
        res.json({ success: true, exam });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ─── PHASE B: VIRTUAL LAB CONTENT (Track Y) ───────────────────
import { virtualLabContent } from './services/virtual_lab_content.service';
router.get('/lab/phet/catalog', authMiddleware, async (req: any, res: any) => {
    try {
        const { subject, grade, language = 'english' } = req.query;
        let results = virtualLabContent.phetCatalog;
        if (subject) results = results.filter(s => s.category === subject);
        if (grade) results = results.filter(s => s.gradeLevel.includes(grade as string));
        if (language) results = results.filter(s => s.languages.includes(language as string));
        res.json({ success: true, simulations: results });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/lab/module', authMiddleware, async (req: any, res: any) => {
    try {
        const { board, medium, class: class_, subject, chapter, concepts, language = 'english' } = req.query;
        if (!board || !class_ || !subject || !chapter) {
            return res.status(400).json({ success: false, error: 'board, class, subject, chapter required' });
        }
        const module = await virtualLabContent.buildLabModule({
            board: board as string,
            medium: medium as string,
            class: class_ as string,
            subject: subject as string,
            chapter: chapter as string,
            concepts: (concepts as string).split(','),
            language: language as string
        });
        res.json({ success: true, module });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/lab/phet/embed/:simulationId', authMiddleware, async (req: any, res: any) => {
    try {
        const { simulationId } = req.params;
        const { language = 'en' } = req.query;
        const url = virtualLabContent.getPhetEmbedUrl(simulationId, language as string);
        res.json({ success: true, embedUrl: url });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ─── PHASE B: HOMEWORK CHECKER (Track Z) ──────────────────────
import { homeworkCheckerService } from './services/homework_checker.service';
router.post('/homework/grade', authMiddleware, async (req: any, res: any) => {
    try {
        const submission = req.body;
        submission.studentId = req.user.id;
        const result = await homeworkCheckerService.gradeNotebookImage(submission);
        res.json({ success: true, result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/homework/calibrate', authMiddleware, async (req: any, res: any) => {
    try {
        const calibration = req.body;
        calibration.teacherId = req.user.id;
        const result = await homeworkCheckerService.calibrateGrade(calibration);
        res.json({ success: true, result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/homework/batch-grade', authMiddleware, async (req: any, res: any) => {
    try {
        const { submissions } = req.body;
        const results = await homeworkCheckerService.batchGrade(submissions.map((s: any) => ({ ...s, studentId: req.user.id })));
        res.json({ success: true, results });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/homework/stats', authMiddleware, async (req: any, res: any) => {
    try {
        const { assignmentId } = req.query;
        const stats = await homeworkCheckerService.getGradingStats(req.user.id, assignmentId as string);
        res.json({ success: true, stats });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ─── CHAPTER PDF GENERATOR & SEARCH ─────────────────────────
router.get('/chapter-pdf/download', minervaController.generateChapterPdf);
router.get('/chapter-pdf/details', minervaController.getChapterPdfDetails);

// ─── PHASE C: CLASS TEST SCHEDULER (B-15) ───────────────────────
router.post('/class-test/schedule', authMiddleware, async (req: any, res: any) => {
    try {
        const config = req.body;
        config.teacherId = req.user.id;
        const result = await classTestScheduler.scheduleClassTest(req.user.id, config);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/class-test/:testId/generate', authMiddleware, async (req: any, res: any) => {
    try {
        const { testId } = req.params;
        const result = await classTestScheduler.generatePapersAtMinus30(testId);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/class-test/:testId/retry', authMiddleware, async (req: any, res: any) => {
    try {
        const { testId } = req.params;
        const result = await classTestScheduler.retryGeneration(testId);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/class-test/:testId/review', authMiddleware, async (req: any, res: any) => {
    try {
        const { testId } = req.params;
        const { action, data } = req.body;
        const result = await classTestScheduler.teacherReview(testId, req.user.id, action, data);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/class-test/:testId/student', authMiddleware, async (req: any, res: any) => {
    try {
        const { testId } = req.params;
        const result = await classTestScheduler.getStudentTest(testId, req.user.id);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/class-test/:testId/submit', authMiddleware, async (req: any, res: any) => {
    try {
        const { testId } = req.params;
        const { answers, timeTakenMinutes, tabSwitchCount, proctoringFlags } = req.body;
        const result = await classTestScheduler.submitStudentTest(testId, req.user.id, answers, {
            timeTakenMinutes,
            tabSwitchCount,
            proctoringFlags
        });
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/class-test/:testId/publish', authMiddleware, async (req: any, res: any) => {
    try {
        const { testId } = req.params;
        const result = await classTestScheduler.publishResults(testId, req.user.id);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/class-test/:testId/results', authMiddleware, async (req: any, res: any) => {
    try {
        const { testId } = req.params;
        const ClassTestSubmission = require('./models/class_test_submission.model').default;
        const submissions = await ClassTestSubmission.find({ testId }).populate('studentId', 'firstName lastName').lean();
        res.json({ success: true, submissions });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ─── PHASE C: NEP BLUEPRINT PRESETS (B-16) ──────────────────────
router.get('/nep/presets', authMiddleware, async (req: any, res: any) => {
    try {
        const { board, class: class_, subject, officialOnly } = req.query;
        if (!board || !class_ || !subject) {
            return res.status(400).json({ success: false, error: 'board, class, subject required' });
        }
        const presets = await nepBlueprintPresetsService.getPresets(board as string, class_ as string, subject as string, officialOnly === 'true');
        res.json({ success: true, presets });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/nep/presets/:presetId', authMiddleware, async (req: any, res: any) => {
    try {
        const { presetId } = req.params;
        const preset = await nepBlueprintPresetsService.getPreset(presetId);
        res.json({ success: true, preset });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/nep/presets', authMiddleware, async (req: any, res: any) => {
    try {
        const data = req.body;
        data.createdBy = req.user.id;
        const preset = await nepBlueprintPresetsService.createPreset(data);
        res.json({ success: true, preset });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.put('/nep/presets/:presetId', authMiddleware, async (req: any, res: any) => {
    try {
        const { presetId } = req.params;
        const preset = await nepBlueprintPresetsService.updatePreset(presetId, req.user.id, req.body);
        res.json({ success: true, preset });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.delete('/nep/presets/:presetId', authMiddleware, async (req: any, res: any) => {
    try {
        const { presetId } = req.params;
        await nepBlueprintPresetsService.deletePreset(presetId, req.user.id);
        res.json({ success: true, message: 'Preset deleted' });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/nep/presets/:presetId/generate', authMiddleware, async (req: any, res: any) => {
    try {
        const { presetId } = req.params;
        const { seed, language } = req.body;
        const exam = await nepBlueprintPresetsService.generateFromPreset(presetId, seed, language);
        res.json({ success: true, exam });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/nep/boards', authMiddleware, async (req: any, res: any) => {
    try {
        const boards = await nepBlueprintPresetsService.getAvailableBoards();
        res.json({ success: true, boards });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/nep/subjects', authMiddleware, async (req: any, res: any) => {
    try {
        const { board, class: class_ } = req.query;
        if (!board || !class_) {
            return res.status(400).json({ success: false, error: 'board and class required' });
        }
        const subjects = await nepBlueprintPresetsService.getSubjectsForBoardClass(board as string, class_ as string);
        res.json({ success: true, subjects });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ─── PHASE C: TEACHER CLASS BATTLE & NOTES (B-18) ───────────────
router.post('/teacher/notes/share', authMiddleware, async (req: any, res: any) => {
    try {
        const data = req.body;
        data.sharedBy = req.user.id;
        const result = await teacherBattleNotesService.shareNote(req.user.id, data);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/teacher/notes', authMiddleware, async (req: any, res: any) => {
    try {
        const notes = await teacherBattleNotesService.getTeacherSharedNotes(req.user.id);
        res.json({ success: true, notes });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/notes/student', authMiddleware, async (req: any, res: any) => {
    try {
        const notes = await teacherBattleNotesService.getNotesForStudent(req.user.id);
        res.json({ success: true, notes });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/notes/:noteId/view', authMiddleware, async (req: any, res: any) => {
    try {
        const { noteId } = req.params;
        await teacherBattleNotesService.recordNoteView(noteId);
        res.json({ success: true });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/notes/:noteId/deactivate', authMiddleware, async (req: any, res: any) => {
    try {
        const { noteId } = req.params;
        await teacherBattleNotesService.deactivateNote(noteId, req.user.id);
        res.json({ success: true, message: 'Note deactivated' });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/teacher/battle/create', authMiddleware, async (req: any, res: any) => {
    try {
        const data = req.body;
        const result = await teacherBattleNotesService.createClassBattle(req.user.id, data);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/teacher/battle/:battleId/start', authMiddleware, async (req: any, res: any) => {
    try {
        const { battleId } = req.params;
        const result = await teacherBattleNotesService.startClassBattle(battleId, req.user.id);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/battle/:battleId/join', authMiddleware, async (req: any, res: any) => {
    try {
        const { battleId } = req.params;
        const result = await teacherBattleNotesService.joinClassBattle(battleId, req.user.id);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/battle/:battleId/submit', authMiddleware, async (req: any, res: any) => {
    try {
        const { battleId } = req.params;
        const { answers } = req.body;
        const result = await teacherBattleNotesService.submitBattleAnswers(battleId, req.user.id, answers);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/teacher/battle/:battleId/end', authMiddleware, async (req: any, res: any) => {
    try {
        const { battleId } = req.params;
        const result = await teacherBattleNotesService.endClassBattle(battleId, req.user.id);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/teacher/battle/:battleId/results', authMiddleware, async (req: any, res: any) => {
    try {
        const { battleId } = req.params;
        const result = await teacherBattleNotesService.getBattleResults(battleId, req.user.id);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/teacher/battles', authMiddleware, async (req: any, res: any) => {
    try {
        const { status } = req.query;
        const battles = await teacherBattleNotesService.getTeacherBattles(req.user.id, status as string);
        res.json({ success: true, battles });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ─── PHASE C: EXAM GENERATOR <-> CLASS TEST LINK (B-19) ─────────
router.post('/exam-generator/paper/save', authMiddleware, async (req: any, res: any) => {
    try {
        const data = req.body;
        data.teacherId = req.user.id;
        const result = await examGeneratorClassTestLink.saveGeneratedPaper(req.user.id, data);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.get('/exam-generator/papers', authMiddleware, async (req: any, res: any) => {
    try {
        const { status } = req.query;
        const papers = await examGeneratorClassTestLink.getTeacherPapers(req.user.id, status as string);
        res.json({ success: true, papers });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/exam-generator/paper/:paperId/use-as-test', authMiddleware, async (req: any, res: any) => {
    try {
        const { paperId } = req.params;
        const classTestConfig = req.body;
        const result = await examGeneratorClassTestLink.createClassTestFromPaper(req.user.id, { paperId, classTestConfig });
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/exam-generator/paper/from-syllabus', authMiddleware, async (req: any, res: any) => {
    try {
        const data = req.body;
        data.teacherId = req.user.id;
        const result = await examGeneratorClassTestLink.generateFromSyllabus(req.user.id, data);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});
router.post('/exam-generator/paper/from-old-paper', authMiddleware, async (req: any, res: any) => {
    try {
        const data = req.body;
        data.teacherId = req.user.id;
        const result = await examGeneratorClassTestLink.generateFromOldPaper(req.user.id, data);
        res.json({ success: true, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ─── PHASE C: SCHOOL FILES PROXY (B-17) ─────────────────────────
router.use('/school/files', schoolFilesProxyRouter);


export default router;
// Touched for rebuild
