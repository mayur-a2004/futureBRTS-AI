import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

// ============================================================
// SCHOOL MAPPING
// ============================================================

export interface ISchoolMapping extends Document {
  _id: mongoose.Types.ObjectId;
  brtsSchoolId: string;
  erpSchoolId: string;
  erpTrustId: string;
  erpPlatformId: string;
  name: string;
  udiseCode: string;
  board: string;
  medium: string;
  isPremium: boolean;
  premiumExpiresAt?: Date;
  syncStatus: 'ACTIVE' | 'PAUSED' | 'ERROR';
  lastSyncAt: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const SchoolMappingSchema = new Schema<ISchoolMapping>({
  brtsSchoolId: { type: String, required: true, unique: true, index: true },
  erpSchoolId: { type: String, required: true, unique: true, index: true },
  erpTrustId: { type: String, required: true },
  erpPlatformId: { type: String, required: true },
  name: { type: String, required: true },
  udiseCode: { type: String, required: true, index: true },
  board: { type: String, required: true },
  medium: { type: String, required: true },
  isPremium: { type: Boolean, default: false, index: true },
  premiumExpiresAt: { type: Date },
  syncStatus: {
    type: String,
    enum: ['ACTIVE', 'PAUSED', 'ERROR'],
    default: 'ACTIVE',
    index: true
  },
  lastSyncAt: { type: Date, default: Date.now },
}, { timestamps: true });

SchoolMappingSchema.plugin(softDeletePlugin);
SchoolMappingSchema.index({ brtsSchoolId: 1 }, { unique: true });
SchoolMappingSchema.index({ erpSchoolId: 1 }, { unique: true });

// ============================================================
// ERP OUTBOX EVENT
// ============================================================

export interface IERPOutboxEvent extends Document {
  _id: mongoose.Types.ObjectId;
  eventId: string; // Replaces prismaId - unique event identifier
  eventType: 'LINK' | 'RESULT' | 'USAGE';
  payload: Record<string, unknown>;
  idempotencyKey: string;
  signature: string;
  timestamp: Date;
  status: 'PENDING' | 'SENT' | 'ACKNOWLEDGED' | 'FAILED' | 'DEAD_LETTER';
  attempts: number;
  nextRetryAt: Date;
  ackReceivedAt?: Date;
  errorLog: string[];
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const ERPOutboxEventSchema = new Schema<IERPOutboxEvent>({
  eventId: { type: String, required: true, unique: true, index: true },
  eventType: {
    type: String,
    enum: ['LINK', 'RESULT', 'USAGE'],
    required: true,
    index: true
  },
  payload: { type: Schema.Types.Mixed, required: true },
  idempotencyKey: { type: String, required: true, unique: true, index: true },
  signature: { type: String, required: true },
  timestamp: { type: Date, required: true, default: Date.now },
  status: {
    type: String,
    enum: ['PENDING', 'SENT', 'ACKNOWLEDGED', 'FAILED', 'DEAD_LETTER'],
    default: 'PENDING',
    index: true
  },
  attempts: { type: Number, default: 0 },
  nextRetryAt: { type: Date, required: true, default: Date.now, index: true },
  ackReceivedAt: { type: Date },
  errorLog: [{ type: String }],
}, { timestamps: true });

ERPOutboxEventSchema.plugin(softDeletePlugin);
ERPOutboxEventSchema.index({ status: 1, nextRetryAt: 1 });
ERPOutboxEventSchema.index({ eventType: 1, status: 1 });

// ============================================================
// ERP SYNC LOG
// ============================================================

export interface IERPSyncLog extends Document {
  _id: mongoose.Types.ObjectId;
  schoolId: string;
  syncType: 'CURRICULUM' | 'HOMEWORK' | 'EXAM_RESULTS' | 'ATTENDANCE' | 'FEES' | 'NOTICES' | 'TIMETABLE' | 'TEACHERS' | 'STUDENTS';
  status: 'SUCCESS' | 'PARTIAL_FAILED' | 'FAILED';
  recordsProcessed: number;
  recordsFailed: number;
  errorDetails?: Record<string, unknown>;
  startedAt: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const ERPSyncLogSchema = new Schema<IERPSyncLog>({
  schoolId: { type: String, required: true, index: true },
  syncType: {
    type: String,
    enum: ['CURRICULUM', 'HOMEWORK', 'EXAM_RESULTS', 'ATTENDANCE', 'FEES', 'NOTICES', 'TIMETABLE', 'TEACHERS', 'STUDENTS'],
    required: true,
    index: true
  },
  status: {
    type: String,
    enum: ['SUCCESS', 'PARTIAL_FAILED', 'FAILED'],
    required: true,
    index: true
  },
  recordsProcessed: { type: Number, required: true },
  recordsFailed: { type: Number, required: true },
  errorDetails: { type: Schema.Types.Mixed },
  startedAt: { type: Date, required: true },
  completedAt: { type: Date },
}, { timestamps: true });

ERPSyncLogSchema.plugin(softDeletePlugin);
ERPSyncLogSchema.index({ schoolId: 1, syncType: 1, startedAt: -1 });

// ============================================================
// CLASS TEST SUBMISSION
// ============================================================

export interface IClassTestSubmission extends Document {
  _id: mongoose.Types.ObjectId;
  testId: string;
  studentId: mongoose.Types.ObjectId;
  permanentBrtsId: string;
  erpStudentId: string;
  erpSectionId: string;
  setCode: string;
  answers: Record<number, unknown>;
  score: number;
  percentage: number;
  rank: number;
  submittedAt: Date;
  syncedToERP: boolean;
  erpSyncAt?: Date;
  erpResultId?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const ClassTestSubmissionSchema = new Schema<IClassTestSubmission>({
  testId: { type: String, required: true, index: true },
  studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  permanentBrtsId: { type: String, required: true, index: true },
  erpStudentId: { type: String, required: true },
  erpSectionId: { type: String, required: true, index: true },
  setCode: { type: String, required: true },
  answers: { type: Schema.Types.Mixed, required: true },
  score: { type: Number, required: true },
  percentage: { type: Number, required: true },
  rank: { type: Number, required: true },
  submittedAt: { type: Date, required: true, default: Date.now },
  syncedToERP: { type: Boolean, default: false, index: true },
  erpSyncAt: { type: Date },
  erpResultId: { type: String },
}, { timestamps: true });

ClassTestSubmissionSchema.plugin(softDeletePlugin);
ClassTestSubmissionSchema.index({ testId: 1, studentId: 1 });
ClassTestSubmissionSchema.index({ permanentBrtsId: 1 });
ClassTestSubmissionSchema.index({ syncedToERP: 1 });

// ============================================================
// HOMEWORK AI CHECK
// ============================================================

export interface IHomeworkAICheck extends Document {
  _id: mongoose.Types.ObjectId;
  assignmentId: string;
  submissionId: string;
  studentId: mongoose.Types.ObjectId;
  permanentBrtsId: string;
  erpStudentId: string;
  aiScore: number;
  maxMarks: number;
  aiFeedbackSummary: string;
  breakdown: Array<{
    criterion: string;
    aiMarks: number;
    maxMarks: number;
    comment: string;
  }>;
  aiConfidenceScore: number;
  checkedAt: Date;
  model: string;
  calibration: boolean;
  syncedToERP: boolean;
  erpSyncAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const HomeworkAICheckSchema = new Schema<IHomeworkAICheck>({
  assignmentId: { type: String, required: true, index: true },
  submissionId: { type: String, required: true, index: true },
  studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  permanentBrtsId: { type: String, required: true },
  erpStudentId: { type: String, required: true },
  aiScore: { type: Number, required: true },
  maxMarks: { type: Number, required: true },
  aiFeedbackSummary: { type: String, required: true },
  breakdown: [{
    criterion: { type: String, required: true },
    aiMarks: { type: Number, required: true },
    maxMarks: { type: Number, required: true },
    comment: { type: String },
  }],
  aiConfidenceScore: { type: Number, required: true },
  checkedAt: { type: Date, required: true, default: Date.now },
  model: { type: String, default: 'BRTS_HOMEWORK_CHECKER_v1' },
  calibration: { type: Boolean, default: false },
  syncedToERP: { type: Boolean, default: false, index: true },
  erpSyncAt: { type: Date },
}, { timestamps: true });

HomeworkAICheckSchema.plugin(softDeletePlugin);
HomeworkAICheckSchema.index({ assignmentId: 1, submissionId: 1 });
HomeworkAICheckSchema.index({ syncedToERP: 1 });

// ============================================================
// ATTENDANCE SYNC
// ============================================================

export interface IAttendanceSync extends Document {
  _id: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  permanentBrtsId: string;
  erpStudentId: string;
  erpSectionId: string;
  date: Date;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  source: 'LAB' | 'MANUAL' | 'ERP';
  syncedToERP: boolean;
  erpSyncAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const AttendanceSyncSchema = new Schema<IAttendanceSync>({
  studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  permanentBrtsId: { type: String, required: true },
  erpStudentId: { type: String, required: true },
  erpSectionId: { type: String, required: true, index: true },
  date: { type: Date, required: true, index: true },
  status: {
    type: String,
    enum: ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'],
    required: true
  },
  source: {
    type: String,
    enum: ['LAB', 'MANUAL', 'ERP'],
    default: 'LAB'
  },
  syncedToERP: { type: Boolean, default: false, index: true },
  erpSyncAt: { type: Date },
}, { timestamps: true });

AttendanceSyncSchema.plugin(softDeletePlugin);
AttendanceSyncSchema.index({ studentId: 1, date: 1, erpSectionId: 1 }, { unique: true });
AttendanceSyncSchema.index({ syncedToERP: 1 });

export const SchoolMapping = mongoose.model('SchoolMapping', SchoolMappingSchema);
export const ERPOutboxEvent = mongoose.model('ERPOutboxEvent', ERPOutboxEventSchema);
export const ERPSyncLog = mongoose.model('ERPSyncLog', ERPSyncLogSchema);
export const ClassTestSubmission = mongoose.model('ClassTestSubmission', ClassTestSubmissionSchema);
export const HomeworkAICheck = mongoose.model('HomeworkAICheck', HomeworkAICheckSchema);
export const AttendanceSync = mongoose.model('AttendanceSync', AttendanceSyncSchema);

export default {
  SchoolMapping,
  ERPOutboxEvent,
  ERPSyncLog,
  ClassTestSubmission,
  HomeworkAICheck,
  AttendanceSync,
};