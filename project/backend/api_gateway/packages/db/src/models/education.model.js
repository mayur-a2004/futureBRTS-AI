"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExamAttempt = exports.Exam = exports.QuizBattleParticipant = exports.QuizBattle = exports.SRCard = exports.ConceptMastery = exports.StudyMaterial = exports.Task = exports.LearningPath = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const LearningPathSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, maxlength: 200 },
    type: {
        type: String,
        enum: ['SCHOOL_SYLLABUS', 'COMPETITIVE', 'CUSTOM', 'SKILL'],
        required: true,
        index: true
    },
    source: {
        type: String,
        enum: ['ERP_CURRICULUM', 'AI_GENERATED', 'USER_CREATED'],
        required: true
    },
    targetDate: { type: Date },
    erpClassId: { type: String, index: true },
    erpSectionId: { type: String, index: true },
    erpTrackId: { type: String, index: true },
    nodes: [{
            id: { type: String, required: true },
            conceptId: { type: String, required: true, index: true },
            prerequisites: [{ type: String }],
            weight: { type: Number, default: 1 },
            order: { type: Number, required: true },
            masteryScore: { type: Number },
            completedAt: { type: Date },
        }],
    currentNodeId: { type: String },
    progress: { type: Number, default: 0 },
    masteryAvg: { type: Number, default: 0 },
    estimatedDays: { type: Number },
    isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });
LearningPathSchema.plugin(mongo_1.softDeletePlugin);
LearningPathSchema.index({ userId: 1, type: 1, isActive: 1, updatedAt: -1 });
LearningPathSchema.index({ userId: 1, 'nodes.conceptId': 1 });
const TaskSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workspaceId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Workspace', index: true },
    learningPathId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'LearningPath', index: true },
    title: { type: String, required: true, maxlength: 300 },
    description: { type: String },
    type: {
        type: String,
        enum: ['HOMEWORK', 'PRACTICE', 'REVISION', 'CHAPTER_TEST', 'MOCK_TEST', 'PROJECT', 'READING', 'FLASHCARDS', 'MINDMAP'],
        required: true,
        index: true
    },
    source: {
        type: String,
        enum: ['ERP_HOMEWORK', 'ROADMAP_PRACTICE', 'ROADMAP_REVISION', 'CHAPTER_TEST', 'MOCK_TEST', 'PROJECT', 'READING', 'USER_CREATED'],
        required: true,
        index: true
    },
    erpAssignmentId: { type: String, index: true },
    erpSubmissionId: { type: String, index: true },
    dueDate: { type: Date, index: true },
    startDate: { type: Date },
    estimatedMinutes: { type: Number },
    content: { type: mongoose_1.Schema.Types.Mixed },
    attachments: [{
            type: { type: String, enum: ['image', 'pdf', 'document', 'code', 'audio', 'video'] },
            url: { type: String },
            name: { type: String },
            size: { type: Number },
            mimeType: { type: String },
        }],
    status: {
        type: String,
        enum: ['PENDING', 'IN_PROGRESS', 'SUBMITTED', 'GRADED', 'COMPLETED', 'OVERDUE'],
        default: 'PENDING',
        index: true
    },
    submittedAt: { type: Date },
    gradedAt: { type: Date },
    score: { type: Number },
    maxScore: { type: Number },
    feedback: { type: String },
    aiChecked: { type: Boolean, default: false },
    aiCheckId: { type: String },
    isRecurring: { type: Boolean, default: false },
    recurrenceRule: { type: String },
}, { timestamps: true });
TaskSchema.plugin(mongo_1.softDeletePlugin);
TaskSchema.index({ userId: 1, status: 1, dueDate: 1 });
TaskSchema.index({ userId: 1, learningPathId: 1 });
TaskSchema.index({ erpAssignmentId: 1 });
TaskSchema.index({ source: 1, status: 1 });
const StudyMaterialSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workspaceId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Workspace', index: true },
    learningPathId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'LearningPath', index: true },
    conceptId: { type: String, index: true },
    title: { type: String, required: true, maxlength: 300 },
    type: {
        type: String,
        enum: ['NOTES', 'MINDMAP', 'FLASHCARDS', 'SUMMARY', 'FORMULA_SHEET', 'DIAGRAM_LABELS', 'PYQ', 'PRACTICE_SHEET', 'VIDEO_PLAYLIST'],
        required: true,
        index: true
    },
    format: {
        type: String,
        enum: ['MARKDOWN', 'MERMAID', 'ANKI', 'PDF', 'PNG', 'JSON', 'HTML'],
        required: true
    },
    content: { type: String, required: true },
    contentHtml: { type: String },
    generatedBy: { type: String, required: true },
    prompt: { type: String },
    sourceMaterial: { type: mongoose_1.Schema.Types.Mixed },
    tags: [{ type: String, index: true }],
    subject: { type: String, required: true, index: true },
    topic: { type: String, required: true, index: true },
    chapter: { type: String, index: true },
    board: { type: String, index: true },
    class: { type: String, index: true },
    isPublic: { type: Boolean, default: false },
    viewCount: { type: Number, default: 0 },
}, { timestamps: true });
StudyMaterialSchema.plugin(mongo_1.softDeletePlugin);
StudyMaterialSchema.index({ userId: 1, type: 1, createdAt: -1 });
StudyMaterialSchema.index({ userId: 1, conceptId: 1 });
StudyMaterialSchema.index({ subject: 1, topic: 1 });
StudyMaterialSchema.index({ isPublic: 1, viewCount: -1 });
const ConceptMasterySchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    conceptId: { type: String, required: true, index: true },
    subject: { type: String, required: true, index: true },
    topic: { type: String, required: true, index: true },
    chapter: { type: String, index: true },
    board: { type: String, index: true },
    class: { type: String, index: true },
    theta: { type: Number, default: 0 },
    thetaSE: { type: Number, default: 1 },
    masteryScore: { type: Number, default: 0 },
    confidence: { type: Number, default: 0 },
    easinessFactor: { type: Number, default: 2.5 },
    interval: { type: Number, default: 0 },
    repetitions: { type: Number, default: 0 },
    nextReview: { type: Date, default: Date.now, index: true },
    lastReviewed: { type: Date },
    evidence: { type: mongoose_1.Schema.Types.Mixed },
}, { timestamps: true });
ConceptMasterySchema.plugin(mongo_1.softDeletePlugin);
ConceptMasterySchema.index({ userId: 1, conceptId: 1 }, { unique: true });
ConceptMasterySchema.index({ userId: 1, nextReview: 1 });
ConceptMasterySchema.index({ userId: 1, subject: 1, topic: 1 });
const SRCardSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    conceptId: { type: String, required: true, index: true },
    question: { type: String, required: true },
    answer: { type: String, required: true },
    difficulty: { type: Number, required: true },
    questionType: {
        type: String,
        enum: ['MCQ', 'SUBJECTIVE', 'VIVA', 'DIAGRAM'],
        required: true
    },
    easinessFactor: { type: Number, default: 2.5 },
    interval: { type: Number, default: 0 },
    repetitions: { type: Number, default: 0 },
    nextReview: { type: Date, default: Date.now, index: true },
    lastReviewed: { type: Date },
    lastGrade: { type: String, enum: ['AGAIN', 'HARD', 'GOOD', 'EASY'] },
}, { timestamps: true });
SRCardSchema.plugin(mongo_1.softDeletePlugin);
SRCardSchema.index({ userId: 1, nextReview: 1 });
SRCardSchema.index({ conceptId: 1 });
const QuizBattleSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, maxlength: 200 },
    subject: { type: String, required: true, index: true },
    topic: { type: String, required: true },
    class: { type: String, required: true },
    board: { type: String, required: true },
    medium: { type: String, required: true },
    mode: {
        type: String,
        enum: ['CLASS_BATTLE', 'ARENA_1V1', 'ARENA_4PLAYER', 'TOURNAMENT', 'PRACTICE'],
        required: true,
        index: true
    },
    status: {
        type: String,
        enum: ['SCHEDULED', 'ACTIVE', 'ENDED', 'CANCELLED'],
        default: 'SCHEDULED',
        index: true
    },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    erpSectionId: { type: String, index: true },
    erpTeacherId: { type: String },
    durationMinutes: { type: Number, default: 15 },
    totalQuestions: { type: Number, default: 20 },
    numberOfSets: { type: Number, default: 4 },
    language: { type: String, default: 'english' },
    questions: [{
            questionNumber: { type: Number, required: true },
            type: { type: String, enum: ['MCQ', 'SUBJECTIVE', 'VIVA', 'DIAGRAM'], required: true },
            question: { type: String, required: true },
            options: [{ type: String }],
            correctAnswer: { type: mongoose_1.Schema.Types.Mixed, required: true },
            marks: { type: Number, default: 1 },
            conceptId: { type: String },
            difficulty: { type: Number, default: 0.5 },
        }],
    answerKey: { type: mongoose_1.Schema.Types.Mixed, required: true },
    sets: [{
            setCode: { type: String, required: true },
            studentIds: [{ type: mongoose_1.Schema.Types.ObjectId, ref: 'User' }],
        }],
    scheduledAt: { type: Date, required: true, index: true },
    startedAt: { type: Date },
    endedAt: { type: Date },
    results: [{
            studentId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User' },
            permanentBrtsId: { type: String },
            setCode: { type: String },
            score: { type: Number },
            percentage: { type: Number },
            rank: { type: Number },
            answers: { type: mongoose_1.Schema.Types.Mixed },
            timeSpentMs: { type: Number },
        }],
    syncedToERP: { type: Boolean, default: false },
    erpSyncAt: { type: Date },
    erpQuizSummaryId: { type: String },
}, { timestamps: true });
QuizBattleSchema.plugin(mongo_1.softDeletePlugin);
QuizBattleSchema.index({ createdBy: 1, status: 1 });
QuizBattleSchema.index({ erpSectionId: 1, status: 1 });
QuizBattleSchema.index({ mode: 1, status: 1 });
const QuizBattleParticipantSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    battleId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'QuizBattle', required: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    permanentBrtsId: { type: String, required: true },
    setCode: { type: String, required: true },
    joinedAt: { type: Date, default: Date.now },
    submittedAt: { type: Date },
    score: { type: Number },
    percentage: { type: Number },
    rank: { type: Number },
    answers: { type: mongoose_1.Schema.Types.Mixed },
}, { timestamps: { createdAt: 'joinedAt', updatedAt: false } });
QuizBattleParticipantSchema.index({ battleId: 1, userId: 1 }, { unique: true });
const ExamSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, maxlength: 200 },
    type: {
        type: String,
        enum: ['ADAPTIVE_CAT', 'BOARD_PATTERN', 'VIVA', 'CHAPTER_TEST', 'MOCK_TEST'],
        required: true,
        index: true
    },
    status: {
        type: String,
        enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'],
        default: 'DRAFT',
        index: true
    },
    subject: { type: String, required: true, index: true },
    topic: { type: String, index: true },
    chapter: { type: String, index: true },
    board: { type: String, index: true },
    class: { type: String, index: true },
    medium: { type: String },
    blueprint: { type: mongoose_1.Schema.Types.Mixed },
    totalMarks: { type: Number },
    durationMinutes: { type: Number },
    negativeMarking: { type: Number },
    targetSE: { type: Number },
    maxQuestions: { type: Number },
    minQuestions: { type: Number },
    questions: [{
            questionNumber: { type: Number, required: true },
            type: { type: String, enum: ['MCQ', 'SUBJECTIVE', 'VIVA', 'DIAGRAM'], required: true },
            question: { type: String, required: true },
            options: [{ type: String }],
            correctAnswer: { type: mongoose_1.Schema.Types.Mixed, required: true },
            marks: { type: Number, required: true },
            conceptId: { type: String },
            difficulty: { type: Number, required: true },
            chapter: { type: String },
        }],
    answerKey: { type: mongoose_1.Schema.Types.Mixed },
    proctoringEnabled: { type: Boolean, default: false },
    proctoringConfig: { type: mongoose_1.Schema.Types.Mixed },
    vivaConfig: { type: mongoose_1.Schema.Types.Mixed },
    isPublic: { type: Boolean, default: false },
    accessCode: { type: String },
    createdBy: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', index: true },
}, { timestamps: true });
ExamSchema.plugin(mongo_1.softDeletePlugin);
ExamSchema.index({ type: 1, status: 1 });
ExamSchema.index({ board: 1, class: 1, subject: 1 });
const ExamAttemptSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    examId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Exam', required: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
        type: String,
        enum: ['IN_PROGRESS', 'SUBMITTED', 'GRADED', 'ABANDONED', 'FLAGGED'],
        default: 'IN_PROGRESS',
        index: true
    },
    startedAt: { type: Date, default: Date.now },
    submittedAt: { type: Date },
    timeSpentMinutes: { type: Number },
    currentTheta: { type: Number },
    currentSE: { type: Number },
    questionsAsked: { type: Number, default: 0 },
    questionsCorrect: { type: Number, default: 0 },
    answers: [{
            questionNumber: { type: Number, required: true },
            answer: { type: mongoose_1.Schema.Types.Mixed },
            timeSpentMs: { type: Number, required: true },
            isCorrect: { type: Boolean },
            marksObtained: { type: Number },
            conceptId: { type: String },
        }],
    proctoringEvents: [{
            timestamp: { type: Number, required: true },
            type: { type: String, enum: ['TAB_SWITCH', 'FACE_ABSENT', 'MULTIPLE_FACES', 'PHONE_DETECTED'], required: true },
            details: { type: mongoose_1.Schema.Types.Mixed },
        }],
    integrityScore: { type: Number },
    score: { type: Number },
    maxScore: { type: Number },
    percentage: { type: Number },
    percentile: { type: Number },
    rank: { type: Number },
    masteryUpdates: [{
            conceptId: { type: String, required: true },
            thetaDelta: { type: Number },
            evidence: { type: mongoose_1.Schema.Types.Mixed },
        }],
    vivaRecordingUrl: { type: String },
    vivaTranscript: { type: String },
    vivaScores: [{
            criterion: { type: String },
            score: { type: Number },
            feedback: { type: String },
        }],
    syncedToERP: { type: Boolean, default: false },
    erpSyncAt: { type: Date },
    erpResultId: { type: String },
}, { timestamps: true });
ExamAttemptSchema.plugin(mongo_1.softDeletePlugin);
ExamAttemptSchema.index({ userId: 1, examId: 1 });
ExamAttemptSchema.index({ status: 1 });
ExamAttemptSchema.index({ syncedToERP: 1 });
exports.LearningPath = mongoose_1.default.model('LearningPath', LearningPathSchema);
exports.Task = mongoose_1.default.model('Task', TaskSchema);
exports.StudyMaterial = mongoose_1.default.model('StudyMaterial', StudyMaterialSchema);
exports.ConceptMastery = mongoose_1.default.model('ConceptMastery', ConceptMasterySchema);
exports.SRCard = mongoose_1.default.model('SRCard', SRCardSchema);
exports.QuizBattle = mongoose_1.default.model('QuizBattle', QuizBattleSchema);
exports.QuizBattleParticipant = mongoose_1.default.model('QuizBattleParticipant', QuizBattleParticipantSchema);
exports.Exam = mongoose_1.default.model('Exam', ExamSchema);
exports.ExamAttempt = mongoose_1.default.model('ExamAttempt', ExamAttemptSchema);
exports.default = {
    LearningPath: exports.LearningPath,
    Task: exports.Task,
    StudyMaterial: exports.StudyMaterial,
    ConceptMastery: exports.ConceptMastery,
    SRCard: exports.SRCard,
    QuizBattle: exports.QuizBattle,
    QuizBattleParticipant: exports.QuizBattleParticipant,
    Exam: exports.Exam,
    ExamAttempt: exports.ExamAttempt,
};
//# sourceMappingURL=education.model.js.map