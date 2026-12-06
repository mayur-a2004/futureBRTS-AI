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
exports.AttendanceSync = exports.HomeworkAICheck = exports.ClassTestSubmission = exports.ERPSyncLog = exports.ERPOutboxEvent = exports.SchoolMapping = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const SchoolMappingSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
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
SchoolMappingSchema.plugin(mongo_1.softDeletePlugin);
SchoolMappingSchema.index({ brtsSchoolId: 1 }, { unique: true });
SchoolMappingSchema.index({ erpSchoolId: 1 }, { unique: true });
const ERPOutboxEventSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    eventType: {
        type: String,
        enum: ['LINK', 'RESULT', 'USAGE'],
        required: true,
        index: true
    },
    payload: { type: mongoose_1.Schema.Types.Mixed, required: true },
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
ERPOutboxEventSchema.plugin(mongo_1.softDeletePlugin);
ERPOutboxEventSchema.index({ status: 1, nextRetryAt: 1 });
ERPOutboxEventSchema.index({ eventType: 1, status: 1 });
const ERPSyncLogSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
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
    errorDetails: { type: mongoose_1.Schema.Types.Mixed },
    startedAt: { type: Date, required: true },
    completedAt: { type: Date },
}, { timestamps: true });
ERPSyncLogSchema.plugin(mongo_1.softDeletePlugin);
ERPSyncLogSchema.index({ schoolId: 1, syncType: 1, startedAt: -1 });
const ClassTestSubmissionSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    testId: { type: String, required: true, index: true },
    studentId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    permanentBrtsId: { type: String, required: true, index: true },
    erpStudentId: { type: String, required: true },
    erpSectionId: { type: String, required: true, index: true },
    setCode: { type: String, required: true },
    answers: { type: mongoose_1.Schema.Types.Mixed, required: true },
    score: { type: Number, required: true },
    percentage: { type: Number, required: true },
    rank: { type: Number, required: true },
    submittedAt: { type: Date, required: true, default: Date.now },
    syncedToERP: { type: Boolean, default: false, index: true },
    erpSyncAt: { type: Date },
    erpResultId: { type: String },
}, { timestamps: true });
ClassTestSubmissionSchema.plugin(mongo_1.softDeletePlugin);
ClassTestSubmissionSchema.index({ testId: 1, studentId: 1 });
ClassTestSubmissionSchema.index({ permanentBrtsId: 1 });
ClassTestSubmissionSchema.index({ syncedToERP: 1 });
const HomeworkAICheckSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    assignmentId: { type: String, required: true, index: true },
    submissionId: { type: String, required: true, index: true },
    studentId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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
HomeworkAICheckSchema.plugin(mongo_1.softDeletePlugin);
HomeworkAICheckSchema.index({ assignmentId: 1, submissionId: 1 });
HomeworkAICheckSchema.index({ syncedToERP: 1 });
const AttendanceSyncSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    studentId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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
AttendanceSyncSchema.plugin(mongo_1.softDeletePlugin);
AttendanceSyncSchema.index({ studentId: 1, date: 1, erpSectionId: 1 }, { unique: true });
AttendanceSyncSchema.index({ syncedToERP: 1 });
exports.SchoolMapping = mongoose_1.default.model('SchoolMapping', SchoolMappingSchema);
exports.ERPOutboxEvent = mongoose_1.default.model('ERPOutboxEvent', ERPOutboxEventSchema);
exports.ERPSyncLog = mongoose_1.default.model('ERPSyncLog', ERPSyncLogSchema);
exports.ClassTestSubmission = mongoose_1.default.model('ClassTestSubmission', ClassTestSubmissionSchema);
exports.HomeworkAICheck = mongoose_1.default.model('HomeworkAICheck', HomeworkAICheckSchema);
exports.AttendanceSync = mongoose_1.default.model('AttendanceSync', AttendanceSyncSchema);
exports.default = {
    SchoolMapping: exports.SchoolMapping,
    ERPOutboxEvent: exports.ERPOutboxEvent,
    ERPSyncLog: exports.ERPSyncLog,
    ClassTestSubmission: exports.ClassTestSubmission,
    HomeworkAICheck: exports.HomeworkAICheck,
    AttendanceSync: exports.AttendanceSync,
};
//# sourceMappingURL=erp.model.js.map