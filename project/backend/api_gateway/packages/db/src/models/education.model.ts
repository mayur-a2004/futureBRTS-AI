import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

// ============================================================
// LEARNING PATH (Roadmap)
// ============================================================

export interface ILearningPath extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  userId: mongoose.Types.ObjectId;
  name: string;
  type: 'SCHOOL_SYLLABUS' | 'COMPETITIVE' | 'CUSTOM' | 'SKILL';
  source: 'ERP_CURRICULUM' | 'AI_GENERATED' | 'USER_CREATED';
  targetDate?: Date;
  erpClassId?: string;
  erpSectionId?: string;
  erpTrackId?: string;
  nodes: Array<{
    id: string;
    conceptId: string;
    prerequisites: string[];
    weight: number;
    order: number;
    masteryScore?: number;
    completedAt?: Date;
  }>;
  currentNodeId?: string;
  progress: number;
  masteryAvg: number;
  estimatedDays?: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const LearningPathSchema = new Schema<ILearningPath>({
  prismaId: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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

LearningPathSchema.plugin(softDeletePlugin);
LearningPathSchema.index({ userId: 1, type: 1, isActive: 1, updatedAt: -1 });
LearningPathSchema.index({ userId: 1, 'nodes.conceptId': 1 });

// ============================================================
// TASKS
// ============================================================

export interface ITask extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  userId: mongoose.Types.ObjectId;
  workspaceId?: mongoose.Types.ObjectId;
  learningPathId?: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  type: 'HOMEWORK' | 'PRACTICE' | 'REVISION' | 'CHAPTER_TEST' | 'MOCK_TEST' | 'PROJECT' | 'READING' | 'FLASHCARDS' | 'MINDMAP';
  source: 'ERP_HOMEWORK' | 'ROADMAP_PRACTICE' | 'ROADMAP_REVISION' | 'CHAPTER_TEST' | 'MOCK_TEST' | 'PROJECT' | 'READING' | 'USER_CREATED';
  erpAssignmentId?: string;
  erpSubmissionId?: string;
  dueDate?: Date;
  startDate?: Date;
  estimatedMinutes?: number;
  content?: Record<string, unknown>;
  attachments?: Array<{
    type: 'image' | 'pdf' | 'document' | 'code' | 'audio' | 'video';
    url: string;
    name: string;
    size: number;
    mimeType: string;
  }>;
  status: 'PENDING' | 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED' | 'COMPLETED' | 'OVERDUE';
  submittedAt?: Date;
  gradedAt?: Date;
  score?: number;
  maxScore?: number;
  feedback?: string;
  aiChecked: boolean;
  aiCheckId?: string;
  isRecurring: boolean;
  recurrenceRule?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const TaskSchema = new Schema<ITask>({
  prismaId: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', index: true },
  learningPathId: { type: Schema.Types.ObjectId, ref: 'LearningPath', index: true },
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
  content: { type: Schema.Types.Mixed },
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

TaskSchema.plugin(softDeletePlugin);
TaskSchema.index({ userId: 1, status: 1, dueDate: 1 });
TaskSchema.index({ userId: 1, learningPathId: 1 });
TaskSchema.index({ erpAssignmentId: 1 });
TaskSchema.index({ source: 1, status: 1 });

// ============================================================
// STUDY MATERIAL (E-Builder)
// ============================================================

export interface IStudyMaterial extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  userId: mongoose.Types.ObjectId;
  workspaceId?: mongoose.Types.ObjectId;
  learningPathId?: mongoose.Types.ObjectId;
  conceptId?: string;
  title: string;
  type: 'NOTES' | 'MINDMAP' | 'FLASHCARDS' | 'SUMMARY' | 'FORMULA_SHEET' | 'DIAGRAM_LABELS' | 'PYQ' | 'PRACTICE_SHEET' | 'VIDEO_PLAYLIST';
  format: 'MARKDOWN' | 'MERMAID' | 'ANKI' | 'PDF' | 'PNG' | 'JSON' | 'HTML';
  content: string;
  contentHtml?: string;
  generatedBy: string;
  prompt?: string;
  sourceMaterial?: Record<string, unknown>;
  tags: string[];
  subject: string;
  topic: string;
  chapter?: string;
  board?: string;
  class?: string;
  isPublic: boolean;
  viewCount: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const StudyMaterialSchema = new Schema<IStudyMaterial>({
  prismaId: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', index: true },
  learningPathId: { type: Schema.Types.ObjectId, ref: 'LearningPath', index: true },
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
  sourceMaterial: { type: Schema.Types.Mixed },
  tags: [{ type: String, index: true }],
  subject: { type: String, required: true, index: true },
  topic: { type: String, required: true, index: true },
  chapter: { type: String, index: true },
  board: { type: String, index: true },
  class: { type: String, index: true },
  isPublic: { type: Boolean, default: false },
  viewCount: { type: Number, default: 0 },
}, { timestamps: true });

StudyMaterialSchema.plugin(softDeletePlugin);
StudyMaterialSchema.index({ userId: 1, type: 1, createdAt: -1 });
StudyMaterialSchema.index({ userId: 1, conceptId: 1 });
StudyMaterialSchema.index({ subject: 1, topic: 1 });
StudyMaterialSchema.index({ isPublic: 1, viewCount: -1 });

// ============================================================
// CONCEPT MASTERY
// ============================================================

export interface IConceptMastery extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  userId: mongoose.Types.ObjectId;
  conceptId: string;
  subject: string;
  topic: string;
  chapter?: string;
  board?: string;
  class?: string;
  theta: number;
  thetaSE: number;
  masteryScore: number;
  confidence: number;
  easinessFactor: number;
  interval: number;
  repetitions: number;
  nextReview: Date;
  lastReviewed?: Date;
  evidence?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const ConceptMasterySchema = new Schema<IConceptMastery>({
  prismaId: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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
  evidence: { type: Schema.Types.Mixed },
}, { timestamps: true });

ConceptMasterySchema.plugin(softDeletePlugin);
ConceptMasterySchema.index({ userId: 1, conceptId: 1 }, { unique: true });
ConceptMasterySchema.index({ userId: 1, nextReview: 1 });
ConceptMasterySchema.index({ userId: 1, subject: 1, topic: 1 });

// ============================================================
// SR CARD (Spaced Repetition)
// ============================================================

export interface ISRCard extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  userId: mongoose.Types.ObjectId;
  conceptId: string;
  question: string;
  answer: string;
  difficulty: number;
  questionType: 'MCQ' | 'SUBJECTIVE' | 'VIVA' | 'DIAGRAM';
  easinessFactor: number;
  interval: number;
  repetitions: number;
  nextReview: Date;
  lastReviewed?: Date;
  lastGrade?: 'AGAIN' | 'HARD' | 'GOOD' | 'EASY';
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const SRCardSchema = new Schema<ISRCard>({
  prismaId: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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

SRCardSchema.plugin(softDeletePlugin);
SRCardSchema.index({ userId: 1, nextReview: 1 });
SRCardSchema.index({ conceptId: 1 });

// ============================================================
// QUIZ BATTLE
// ============================================================

export interface IQuizBattle extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  title: string;
  subject: string;
  topic: string;
  class: string;
  board: string;
  medium: string;
  mode: 'CLASS_BATTLE' | 'ARENA_1V1' | 'ARENA_4PLAYER' | 'TOURNAMENT' | 'PRACTICE';
  status: 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'CANCELLED';
  createdBy: mongoose.Types.ObjectId;
  erpSectionId?: string;
  erpTeacherId?: string;
  durationMinutes: number;
  totalQuestions: number;
  numberOfSets: number;
  language: string;
  questions: Array<{
    questionNumber: number;
    type: 'MCQ' | 'SUBJECTIVE' | 'VIVA' | 'DIAGRAM';
    question: string;
    options?: string[];
    correctAnswer: unknown;
    marks: number;
    conceptId?: string;
    difficulty: number;
  }>;
  answerKey: Record<number, unknown>;
  sets: Array<{
    setCode: string;
    studentIds: mongoose.Types.ObjectId[];
  }>;
  scheduledAt: Date;
  startedAt?: Date;
  endedAt?: Date;
  results?: Array<{
    studentId: mongoose.Types.ObjectId;
    permanentBrtsId: string;
    setCode: string;
    score: number;
    percentage: number;
    rank: number;
    answers: Record<number, unknown>;
    timeSpentMs: number;
  }>;
  syncedToERP: boolean;
  erpSyncAt?: Date;
  erpQuizSummaryId?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const QuizBattleSchema = new Schema<IQuizBattle>({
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
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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
    correctAnswer: { type: Schema.Types.Mixed, required: true },
    marks: { type: Number, default: 1 },
    conceptId: { type: String },
    difficulty: { type: Number, default: 0.5 },
  }],
  answerKey: { type: Schema.Types.Mixed, required: true },
  sets: [{
    setCode: { type: String, required: true },
    studentIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  }],
  scheduledAt: { type: Date, required: true, index: true },
  startedAt: { type: Date },
  endedAt: { type: Date },
  results: [{
    studentId: { type: Schema.Types.ObjectId, ref: 'User' },
    permanentBrtsId: { type: String },
    setCode: { type: String },
    score: { type: Number },
    percentage: { type: Number },
    rank: { type: Number },
    answers: { type: Schema.Types.Mixed },
    timeSpentMs: { type: Number },
  }],
  syncedToERP: { type: Boolean, default: false },
  erpSyncAt: { type: Date },
  erpQuizSummaryId: { type: String },
}, { timestamps: true });

QuizBattleSchema.plugin(softDeletePlugin);
QuizBattleSchema.index({ createdBy: 1, status: 1 });
QuizBattleSchema.index({ erpSectionId: 1, status: 1 });
QuizBattleSchema.index({ mode: 1, status: 1 });

export interface IQuizBattleParticipant extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  battleId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  permanentBrtsId: string;
  setCode: string;
  joinedAt: Date;
  submittedAt?: Date;
  score?: number;
  percentage?: number;
  rank?: number;
  answers?: Record<number, unknown>;
}

const QuizBattleParticipantSchema = new Schema<IQuizBattleParticipant>({
  prismaId: { type: String, required: true, unique: true, index: true },
  battleId: { type: Schema.Types.ObjectId, ref: 'QuizBattle', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  permanentBrtsId: { type: String, required: true },
  setCode: { type: String, required: true },
  joinedAt: { type: Date, default: Date.now },
  submittedAt: { type: Date },
  score: { type: Number },
  percentage: { type: Number },
  rank: { type: Number },
  answers: { type: Schema.Types.Mixed },
}, { timestamps: { createdAt: 'joinedAt', updatedAt: false } });

QuizBattleParticipantSchema.index({ battleId: 1, userId: 1 }, { unique: true });

// ============================================================
// EXAMS
// ============================================================

export interface IExam extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  title: string;
  type: 'ADAPTIVE_CAT' | 'BOARD_PATTERN' | 'VIVA' | 'CHAPTER_TEST' | 'MOCK_TEST';
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  subject: string;
  topic?: string;
  chapter?: string;
  board?: string;
  class?: string;
  medium?: string;
  blueprint?: Record<string, unknown>;
  totalMarks?: number;
  durationMinutes?: number;
  negativeMarking?: number;
  targetSE?: number;
  maxQuestions?: number;
  minQuestions?: number;
  questions?: Array<{
    questionNumber: number;
    type: 'MCQ' | 'SUBJECTIVE' | 'VIVA' | 'DIAGRAM';
    question: string;
    options?: string[];
    correctAnswer: unknown;
    marks: number;
    conceptId?: string;
    difficulty: number;
    chapter?: string;
  }>;
  answerKey?: Record<number, unknown>;
  proctoringEnabled: boolean;
  proctoringConfig?: Record<string, unknown>;
  vivaConfig?: Record<string, unknown>;
  isPublic: boolean;
  accessCode?: string;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const ExamSchema = new Schema<IExam>({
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
  blueprint: { type: Schema.Types.Mixed },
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
    correctAnswer: { type: Schema.Types.Mixed, required: true },
    marks: { type: Number, required: true },
    conceptId: { type: String },
    difficulty: { type: Number, required: true },
    chapter: { type: String },
  }],
  answerKey: { type: Schema.Types.Mixed },
  proctoringEnabled: { type: Boolean, default: false },
  proctoringConfig: { type: Schema.Types.Mixed },
  vivaConfig: { type: Schema.Types.Mixed },
  isPublic: { type: Boolean, default: false },
  accessCode: { type: String },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', index: true },
}, { timestamps: true });

ExamSchema.plugin(softDeletePlugin);
ExamSchema.index({ type: 1, status: 1 });
ExamSchema.index({ board: 1, class: 1, subject: 1 });

export interface IExamAttempt extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  examId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED' | 'ABANDONED' | 'FLAGGED';
  startedAt: Date;
  submittedAt?: Date;
  timeSpentMinutes?: number;
  currentTheta?: number;
  currentSE?: number;
  questionsAsked: number;
  questionsCorrect: number;
  answers: Array<{
    questionNumber: number;
    answer: unknown;
    timeSpentMs: number;
    isCorrect?: boolean;
    marksObtained?: number;
    conceptId?: string;
  }>;
  proctoringEvents?: Array<{
    timestamp: number;
    type: 'TAB_SWITCH' | 'FACE_ABSENT' | 'MULTIPLE_FACES' | 'PHONE_DETECTED';
    details?: Record<string, unknown>;
  }>;
  integrityScore?: number;
  score?: number;
  maxScore?: number;
  percentage?: number;
  percentile?: number;
  rank?: number;
  masteryUpdates?: Array<{
    conceptId: string;
    thetaDelta: number;
    evidence: Record<string, unknown>;
  }>;
  vivaRecordingUrl?: string;
  vivaTranscript?: string;
  vivaScores?: Array<{
    criterion: string;
    score: number;
    feedback: string;
  }>;
  syncedToERP: boolean;
  erpSyncAt?: Date;
  erpResultId?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const ExamAttemptSchema = new Schema<IExamAttempt>({
  prismaId: { type: String, required: true, unique: true, index: true },
  examId: { type: Schema.Types.ObjectId, ref: 'Exam', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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
    answer: { type: Schema.Types.Mixed },
    timeSpentMs: { type: Number, required: true },
    isCorrect: { type: Boolean },
    marksObtained: { type: Number },
    conceptId: { type: String },
  }],
  proctoringEvents: [{
    timestamp: { type: Number, required: true },
    type: { type: String, enum: ['TAB_SWITCH', 'FACE_ABSENT', 'MULTIPLE_FACES', 'PHONE_DETECTED'], required: true },
    details: { type: Schema.Types.Mixed },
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
    evidence: { type: Schema.Types.Mixed },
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

ExamAttemptSchema.plugin(softDeletePlugin);
ExamAttemptSchema.index({ userId: 1, examId: 1 });
ExamAttemptSchema.index({ status: 1 });
ExamAttemptSchema.index({ syncedToERP: 1 });

export const LearningPath = mongoose.model('LearningPath', LearningPathSchema);
export const Task = mongoose.model('Task', TaskSchema);
export const StudyMaterial = mongoose.model('StudyMaterial', StudyMaterialSchema);
export const ConceptMastery = mongoose.model('ConceptMastery', ConceptMasterySchema);
export const SRCard = mongoose.model('SRCard', SRCardSchema);
export const QuizBattle = mongoose.model('QuizBattle', QuizBattleSchema);
export const QuizBattleParticipant = mongoose.model('QuizBattleParticipant', QuizBattleParticipantSchema);
export const Exam = mongoose.model('Exam', ExamSchema);
export const ExamAttempt = mongoose.model('ExamAttempt', ExamAttemptSchema);

export default {
  LearningPath,
  Task,
  StudyMaterial,
  ConceptMastery,
  SRCard,
  QuizBattle,
  QuizBattleParticipant,
  Exam,
  ExamAttempt,
};