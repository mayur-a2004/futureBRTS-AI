import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

export interface IAuditExportJob extends Document {
  _id: mongoose.Types.ObjectId;
  jobId: string;
  erpSchoolId?: string;
  requestedBy: string;
  dateFrom: Date;
  dateTo: Date;
  eventTypes: ('LINK' | 'RESULT' | 'USAGE')[];
  format: 'CSV' | 'JSON' | 'XLSX' | 'ZIP';
  includeOutboxEvents: boolean;
  includeSyncLogs: boolean;
  compress: boolean;
  password?: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  startedAt: Date;
  completedAt?: Date;
  filePath?: string;
  fileSize?: number;
  recordCount?: number;
  downloadUrl?: string;
  expiresAt?: Date;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const AuditExportJobSchema = new Schema({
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

export const AuditExportJob = mongoose.model('AuditExportJob', AuditExportJobSchema);
export default AuditExportJob;