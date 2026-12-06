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
exports.AuditExportJob = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const AuditExportJobSchema = new mongoose_1.Schema({
    jobId: { type: String, required: true, unique: true, index: true },
    erpSchoolId: { type: String, index: true },
    requestedBy: { type: String, required: true, index: true },
    dateFrom: { type: Date, required: true },
    dateTo: { type: Date, required: true },
    eventTypes: [{ type: String, enum: ['LINK', 'RESULT', 'USAGE'] }],
    format: { type: String, enum: ['CSV', 'JSON', 'XLSX', 'ZIP'], required: true },
    includeOutboxEvents: { type: Boolean, default: true },
    includeSyncLogs: { type: Boolean, default: true },
    compress: { type: Boolean, default: true },
    password: { type: String },
    status: {
        type: String,
        enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'],
        default: 'PENDING',
        index: true,
    },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date },
    filePath: { type: String },
    fileSize: { type: Number },
    recordCount: { type: Number },
    downloadUrl: { type: String },
    expiresAt: { type: Date, index: true },
    error: { type: String },
}, { timestamps: true });
AuditExportJobSchema.index({ requestedBy: 1, startedAt: -1 });
AuditExportJobSchema.index({ status: 1, startedAt: -1 });
AuditExportJobSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
AuditExportJobSchema.plugin(require('../mongo').softDeletePlugin);
exports.AuditExportJob = mongoose_1.default.model('AuditExportJob', AuditExportJobSchema);
exports.default = exports.AuditExportJob;
//# sourceMappingURL=audit-export.model.js.map