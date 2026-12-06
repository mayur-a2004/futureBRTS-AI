import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

export interface IBulkProvisionJob extends Document {
  _id: mongoose.Types.ObjectId;
  jobId: string;
  erpSchoolId: string;
  requestedBy: string;
  totalUsers: number;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
  startedAt: Date;
  completedAt?: Date;
  results: Array<{
    inputIndex: number;
    email: string;
    success: boolean;
    userId?: string;
    permanentBrtsId?: string;
    erpStudentId?: string;
    temporaryPassword?: string;
    error?: string;
    skipped?: boolean;
    skipReason?: string;
  }>;
  summary: {
    total: number;
    successful: number;
    failed: number;
    skipped: number;
  };
  options?: {
    sendWelcomeEmail?: boolean;
    generatePasswords?: boolean;
    defaultPassword?: string;
    sendCredentialsVia?: 'EMAIL' | 'SMS' | 'BOTH' | 'NONE';
  };
  error?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const ProvisionResultSchema = new Schema({
  inputIndex: { type: Number, required: true },
  email: { type: String, required: true },
  success: { type: Boolean, required: true },
  userId: { type: String },
  permanentBrtsId: { type: String },
  erpStudentId: { type: String },
  temporaryPassword: { type: String },
  error: { type: String },
  skipped: { type: Boolean, default: false },
  skipReason: { type: String },
}, { _id: false });

const BulkProvisionJobSchema = new Schema({
  jobId: { type: String, required: true, unique: true, index: true },
  erpSchoolId: { type: String, required: true, index: true },
  requestedBy: { type: String, required: true, index: true },
  totalUsers: { type: Number, required: true },
  status: {
    type: String,
    enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED'],
    default: 'PENDING',
    index: true,
  },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date },
  results: [ProvisionResultSchema],
  summary: {
    total: { type: Number, required: true },
    successful: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
  },
  options: { type: Schema.Types.Mixed },
  error: { type: String },
}, { timestamps: true });

BulkProvisionJobSchema.index({ erpSchoolId: 1, status: 1, startedAt: -1 });
BulkProvisionJobSchema.index({ requestedBy: 1, startedAt: -1 });
BulkProvisionJobSchema.index({ status: 1, startedAt: -1 });

BulkProvisionJobSchema.plugin(require('../mongo').softDeletePlugin);

export const BulkProvisionJob = mongoose.model('BulkProvisionJob', BulkProvisionJobSchema);
export default BulkProvisionJob;