import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

export interface IDeepLink extends Document {
  _id: mongoose.Types.ObjectId;
  linkId: string;
  token: string;
  parentId: string;
  childId: string;
  erpChildId: string;
  erpSchoolId: string;
  type: string;
  targetParams: Record<string, any>;
  expiresAt: Date;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  lastUsedAt?: Date;
  lastUsedBy?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const DeepLinkSchema = new Schema({
  linkId: { type: String, required: true, unique: true, index: true },
  token: { type: String, required: true, unique: true, index: true },
  parentId: { type: String, required: true, index: true },
  childId: { type: String, required: true, index: true },
  erpChildId: { type: String, required: true },
  erpSchoolId: { type: String, required: true, index: true },
  type: { type: String, required: true, index: true },
  targetParams: { type: Schema.Types.Mixed, default: {} },
  expiresAt: { type: Date, required: true, index: true },
  maxUses: { type: Number, default: 10 },
  usedCount: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true, index: true },
  lastUsedAt: { type: Date },
  lastUsedBy: { type: String },
}, { timestamps: true });

DeepLinkSchema.index({ parentId: 1, isActive: 1, expiresAt: 1 });
DeepLinkSchema.index({ token: 1 }, { unique: true });
DeepLinkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

DeepLinkSchema.plugin(require('../mongo').softDeletePlugin);

export const DeepLink = mongoose.model('DeepLink', DeepLinkSchema);
export default DeepLink;