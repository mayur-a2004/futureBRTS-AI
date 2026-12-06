import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

/**
 * Notice Sync Model
 * Stores notices synced from ERP for BRTS display
 */
export interface INoticeSync extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  noticeId: string;
  erpSchoolId: string;
  title: string;
  content: string;
  summary?: string;
  category: 'ANNOUNCEMENT' | 'HOLIDAY' | 'EXAM' | 'EVENT' | 'URGENT' | 'ACADEMIC' | 'ADMIN' | 'SPORTS' | 'CULTURAL';
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  targetAudience: 'ALL' | 'STUDENTS' | 'TEACHERS' | 'PARENTS' | 'STAFF' | 'CLASS' | 'SECTION';
  targetClasses: string[];
  targetSections: string[];
  publishedAt: Date;
  expiresAt?: Date;
  attachments: Array<{
    name: string;
    url: string;
    type: string;
    size: number;
  }>;
  authorId?: string;
  authorName?: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' | 'EXPIRED';
  isPinned: boolean;
  viewCount: number;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const NoticeSyncSchema = new Schema<INoticeSync>({
  prismaId: { type: String, required: true, unique: true, index: true },
  noticeId: { type: String, required: true, unique: true, index: true },
  erpSchoolId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  content: { type: String, required: true },
  summary: { type: String },
  category: {
    type: String,
    enum: ['ANNOUNCEMENT', 'HOLIDAY', 'EXAM', 'EVENT', 'URGENT', 'ACADEMIC', 'ADMIN', 'SPORTS', 'CULTURAL'],
    default: 'ANNOUNCEMENT',
    index: true,
  },
  priority: {
    type: String,
    enum: ['LOW', 'NORMAL', 'HIGH', 'URGENT'],
    default: 'NORMAL',
    index: true,
  },
  targetAudience: {
    type: String,
    enum: ['ALL', 'STUDENTS', 'TEACHERS', 'PARENTS', 'STAFF', 'CLASS', 'SECTION'],
    default: 'ALL',
    index: true,
  },
  targetClasses: [{ type: String }],
  targetSections: [{ type: String }],
  publishedAt: { type: Date, required: true, index: true },
  expiresAt: { type: Date, index: true },
  attachments: [{
    name: { type: String },
    url: { type: String },
    type: { type: String },
    size: { type: Number },
  }],
  authorId: { type: String },
  authorName: { type: String },
  status: {
    type: String,
    enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED', 'EXPIRED'],
    default: 'PUBLISHED',
    index: true,
  },
  isPinned: { type: Boolean, default: false, index: true },
  viewCount: { type: Number, default: 0 },
  tags: [{ type: String }],
}, { timestamps: true });

NoticeSyncSchema.plugin(softDeletePlugin);

// Indexes
NoticeSyncSchema.index({ erpSchoolId: 1, status: 1, publishedAt: -1 });
NoticeSyncSchema.index({ erpSchoolId: 1, targetAudience: 1, publishedAt: -1 });
NoticeSyncSchema.index({ erpSchoolId: 1, category: 1, publishedAt: -1 });
NoticeSyncSchema.index({ erpSchoolId: 1, isPinned: 1, publishedAt: -1 });
NoticeSyncSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL for expired notices

// Virtual for checking if notice is active
NoticeSyncSchema.virtual('isActive').get(function() {
  const now = new Date();
  return this.status === 'PUBLISHED' &&
    this.publishedAt <= now &&
    (!this.expiresAt || this.expiresAt > now);
});

// Methods
NoticeSyncSchema.methods.incrementViewCount = async function() {
  this.viewCount += 1;
  return this.save();
};

NoticeSyncSchema.methods.canView = function(userRole: string, userSections: string[], userClasses: string[]): boolean {
  if (this.targetAudience === 'ALL') return true;
  if (this.targetAudience === userRole.toUpperCase()) return true;
  if (this.targetAudience === 'CLASS' && this.targetClasses.some(c => userClasses.includes(c))) return true;
  if (this.targetAudience === 'SECTION' && this.targetSections.some(s => userSections.includes(s))) return true;
  return false;
};

// Statics
NoticeSyncSchema.statics.findActiveForUser = function(
  erpSchoolId: string,
  userRole: string,
  userSections: string[],
  userClasses: string[],
  limit: number = 20
) {
  const now = new Date();
  return this.find({
    erpSchoolId,
    status: 'PUBLISHED',
    publishedAt: { $lte: new Date() },
    $or: [
      { expiresAt: { $exists: false } },
      { expiresAt: null },
      { expiresAt: { $gt: new Date() } },
    ],
    $or: [
      { targetAudience: 'ALL' },
      { targetAudience: userRole.toUpperCase() },
      { targetAudience: 'CLASS', targetClasses: { $in: userClasses } },
      { targetAudience: 'SECTION', targetSections: { $in: userSections } },
    ],
    deletedAt: null,
  })
  .sort({ isPinned: -1, publishedAt: -1 })
  .limit(limit);
};

NoticeSyncSchema.statics.getPinnedNotices = function(erpSchoolId: string, limit: number = 5) {
  return this.find({
    erpSchoolId,
    isPinned: true,
    status: 'PUBLISHED',
    deletedAt: null,
  })
  .sort({ publishedAt: -1 })
  .limit(limit);
};

NoticeSyncSchema.statics.getNoticesByCategory = function(
  erpSchoolId: string,
  category: string,
  limit: number = 20
) {
  return this.find({
    erpSchoolId,
    category: category.toUpperCase(),
    status: 'PUBLISHED',
    deletedAt: null,
  })
  .sort({ isPinned: -1, publishedAt: -1 })
  .limit(limit);
};

export const NoticeSync = mongoose.model<INoticeSync>('NoticeSync', NoticeSyncSchema);
export default NoticeSync;