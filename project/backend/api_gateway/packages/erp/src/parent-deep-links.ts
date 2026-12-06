import { logger } from '@future-os/shared/logger';
import { ERPClient, createERPClientCredentialsClient } from './client';
import { SchoolMapping } from '@future-os/db/mongo';
import crypto from 'crypto';

interface DeepLinkPayload {
  type: 'CHILD_DASHBOARD' | 'CHILD_HOMEWORK' | 'CHILD_ATTENDANCE' | 'CHILD_FEES' | 'CHILD_RESULTS' | 'CHILD_TIMETABLE' | 'CHILD_NOTICES' | 'CHILD_CALENDAR' | 'FEE_PAYMENT' | 'HOMEWORK_SUBMISSION' | 'EXAM_RESULTS' | 'ATTENDANCE_REPORT' | 'NOTICE_DETAIL' | 'CALENDAR_EVENT';
  childId: string; // BRTS userId
  erpChildId: string; // ERP student ID
  erpSchoolId: string;
  targetParams?: Record<string, any>;
  expiresAt?: Date;
  maxUses?: number;
}

interface DeepLinkRecord {
  linkId: string;
  token: string;
  parentId: string; // BRTS parent userId
  childId: string; // BRTS child userId
  erpChildId: string;
  erpSchoolId: string;
  type: string;
  targetParams: Record<string, any>;
  expiresAt: Date;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  createdAt: Date;
  lastUsedAt?: Date;
  lastUsedBy?: string;
}

interface DeepLinkResult {
  success: boolean;
  deepLinkUrl?: string;
  token?: string;
  expiresAt?: Date;
  error?: string;
}

/**
 * Parent Deep Links Service
 * Generates secure deep links for parents to access child-specific features
 */
export class ParentDeepLinksService {
  private readonly baseUrl: string;
  private readonly tokenSecret: string;
  private readonly defaultExpiryHours: number;
  private readonly defaultMaxUses: number;

  constructor() {
    this.baseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    this.tokenSecret = process.env.DEEP_LINK_SECRET || process.env.ENCRYPTION_KEY || 'default-secret-change-in-production';
    this.defaultExpiryHours = parseInt(process.env.DEEP_LINK_EXPIRY_HOURS || '168', 10); // 7 days default
    this.defaultMaxUses = parseInt(process.env.DEEP_LINK_MAX_USES || '10', 10);
  }

  /**
   * Generate a deep link for a parent to access child-specific feature
   */
  async generateDeepLink(
    parentId: string,
    childId: string,
    payload: DeepLinkPayload
  ): Promise<DeepLinkResult> {
    try {
      // Verify parent has access to this child
      const hasAccess = await this.verifyParentAccess(parentId, childId);
      if (!hasAccess) {
        return { success: false, error: 'Access denied: Parent not linked to this child' };
      }

      // Verify child belongs to the school
      const childSchoolId = await this.getChildSchoolId(childId);
      if (childSchoolId !== payload.erpSchoolId) {
        return { success: false, error: 'Child does not belong to this school' };
      }

      // Generate secure token
      const token = this.generateSecureToken();
      const linkId = `dpl_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;

      const expiresAt = payload.expiresAt || new Date(Date.now() + this.defaultExpiryHours * 60 * 60 * 1000);
      const maxUses = payload.maxUses || this.defaultMaxUses;

      // Store deep link record
      await this.storeDeepLink({
        linkId,
        token,
        parentId,
        childId,
        erpChildId: payload.erpChildId,
        erpSchoolId: payload.erpSchoolId,
        type: payload.type,
        targetParams: payload.targetParams || {},
        expiresAt,
        maxUses,
        usedCount: 0,
        isActive: true,
        createdAt: new Date(),
      });

      // Build deep link URL
      const deepLinkUrl = this.buildDeepLinkUrl(token, payload.type, payload.targetParams);

      logger.info({ linkId, parentId, childId, type: payload.type }, 'Deep link generated');

      return {
        success: true,
        deepLinkUrl,
        token,
        expiresAt,
      };
    } catch (error) {
      logger.error({ err: error, parentId, childId }, 'Failed to generate deep link');
      return { success: false, error: error instanceof Error ? error.message : 'Failed to generate deep link' };
    }
  }

  /**
   * Generate multiple deep links for a parent (bulk)
   */
  async generateBulkDeepLinks(
    parentId: string,
    childrenPayloads: Array<{ childId: string; payload: DeepLinkPayload }>
  ): Promise<{ success: boolean; links: Array<{ childId: string; result: DeepLinkResult }> }> {
    const results = [];

    for (const { childId, payload } of childrenPayloads) {
      const result = await this.generateDeepLink(parentId, childId, payload);
      results.push({ childId, result });
    }

    return { success: true, links: results };
  }

  /**
   * Validate and consume a deep link token
   */
  async validateAndConsumeToken(token: string, userId: string): Promise<{
    success: boolean;
    payload?: DeepLinkPayload;
    redirectUrl?: string;
    error?: string;
  }> {
    try {
      const record = await this.getDeepLinkByToken(token);

      if (!record) {
        return { success: false, error: 'Invalid or expired deep link' };
      }

      if (!record.isActive) {
        return { success: false, error: 'This link has been deactivated' };
      }

      if (new Date() > record.expiresAt) {
        return { success: false, error: 'This link has expired' };
      }

      if (record.usedCount >= record.maxUses) {
        return { success: false, error: 'This link has reached its usage limit' };
      }

      // Verify the user is the intended parent
      if (record.parentId !== userId) {
        return { success: false, error: 'Unauthorized: This link is not for you' };
      }

      // Increment usage count
      await this.incrementUsage(record.linkId, userId);

      // Build redirect URL
      const redirectUrl = this.buildDeepLinkUrl(record.token, record.type, record.targetParams);

      return {
        success: true,
        payload: {
          type: record.type,
          childId: record.childId,
          erpChildId: record.erpChildId,
          erpSchoolId: record.erpSchoolId,
          targetParams: record.targetParams,
        },
        redirectUrl,
      };
    } catch (error) {
      logger.error({ err: error, token: token.substring(0, 8) + '...' }, 'Deep link validation failed');
      return { success: false, error: 'Failed to validate deep link' };
    }
  }

  /**
   * Revoke a deep link
   */
  async revokeDeepLink(linkId: string, parentId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const record = await this.getDeepLinkById(linkId);

      if (!record) {
        return { success: false, error: 'Deep link not found' };
      }

      if (record.parentId !== parentId) {
        return { success: false, error: 'Unauthorized: Not your link' };
      }

      await this.deactivateDeepLink(record.linkId);

      return { success: true };
    } catch (error) {
      logger.error({ err: error, linkId }, 'Failed to revoke deep link');
      return { success: false, error: 'Failed to revoke deep link' };
    }
  }

  /**
   * Get all active deep links for a parent
   */
  async getParentDeepLinks(parentId: string): Promise<Array<{
    linkId: string;
    childId: string;
    type: string;
    createdAt: Date;
    expiresAt: Date;
    usedCount: number;
    maxUses: number;
    isActive: boolean;
  }>> {
    try {
      const DeepLinkModel = (await import('@future-os/db/mongo')).default.models.DeepLink ||
        (await import('../db/mongo')).DeepLink;

      const links = await DeepLinkModel.find({
        parentId,
        isActive: true,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 }).lean();

      return links.map(link => ({
        linkId: link.linkId,
        childId: link.childId,
        type: link.type,
        createdAt: link.createdAt,
        expiresAt: link.expiresAt,
        usedCount: link.usedCount,
        maxUses: link.maxUses,
        isActive: link.isActive,
      }));
    } catch (error) {
      logger.error({ err: error, parentId }, 'Failed to get parent deep links');
      return [];
    }
  }

  /**
   * Revoke all deep links for a parent
   */
  async revokeAllParentLinks(parentId: string): Promise<{ success: boolean; count: number }> {
    try {
      const DeepLinkModel = (await import('@future-os/db/mongo')).default.models.DeepLink ||
        (await import('../db/mongo')).DeepLink;

      const result = await DeepLinkModel.updateMany(
        { parentId, isActive: true },
        { isActive: false }
      );

      return { success: true, count: result.modifiedCount };
    } catch (error) {
      logger.error({ err: error, parentId }, 'Failed to revoke all parent links');
      return { success: false, count: 0 };
    }
  }

  // Private helper methods
  private generateSecureToken(): string {
    const randomBytes = crypto.randomBytes(32);
    const timestamp = Date.now().toString(36);
    const hash = crypto.createHmac('sha256', this.tokenSecret)
      .update(randomBytes.toString('hex') + timestamp)
      .digest('hex');
    return `${timestamp}.${hash.substring(0, 32)}`;
  }

  private buildDeepLinkUrl(token: string, type: string, params: Record<string, any>): string {
    const basePath = this.getPathForType(type);
    const params = new URLSearchParams({
      token,
      ...Object.fromEntries(
        Object.entries(type).map(([k, v]) => [k, String(v)])
      ),
    });
    return `${this.baseUrl}/deep-link${basePath}?${params.toString()}`;
  }

  private getPathForType(type: string): string {
    const paths: Record<string, string> = {
      'CHILD_DASHBOARD': '/parent/dashboard',
      'CHILD_HOMEWORK': '/parent/homework',
      'CHILD_ATTENDANCE': '/parent/attendance',
      'CHILD_FEES': '/parent/fees',
      'CHILD_RESULTS': '/parent/results',
      'CHILD_TIMETABLE': '/parent/timetable',
      'CHILD_NOTICES': '/parent/notices',
      'CHILD_CALENDAR': '/parent/calendar',
      'FEE_PAYMENT': '/parent/fees/pay',
      'HOMEWORK_SUBMISSION': '/parent/homework/submit',
      'EXAM_RESULTS': '/parent/results/exams',
      'ATTENDANCE_REPORT': '/parent/attendance/report',
      'NOTICE_DETAIL': '/parent/notices/detail',
      'CALENDAR_EVENT': '/parent/calendar/event',
    };
    return paths[type] || '/parent/dashboard';
  }

  private async verifyParentAccess(parentId: string, childId: string): Promise<boolean> {
    try {
      const User = (await import('@future-os/db/mongo')).default.models.User ||
        (await import('../db/mongo')).MongoUser;

      const parent = await User.findById(parentId);
      if (!parent?.linkedStudents) return false;

      return parent.linkedStudents.some(
        (ls: any) => ls.studentId === childId || ls.permanentBrtsId === childId
      );
    } catch {
      return false;
    }
  }

  private async getChildSchoolId(childId: string): Promise<string | null> {
    try {
      const User = (await import('@future-os/db/mongo')).default.models.User ||
        (await import('../db/mongo')).MongoUser;

      const child = await User.findById(childId);
      return child?.erpSchoolId || null;
    } catch {
      return null;
    }
  }

  private async storeDeepLink(data: any): Promise<void> {
    const DeepLinkModel = (await import('@future-os/db/mongo')).default.models.DeepLink ||
      (await import('../db/mongo')).DeepLink;

    await DeepLinkModel.create(data);
  }

  private async getDeepLinkByToken(token: string): Promise<any> {
    const DeepLinkModel = (await import('@future-os/db/mongo')).default.models.DeepLink ||
      (await import('../db/mongo')).DeepLink;

    return DeepLinkModel.findOne({ token, isActive: true, expiresAt: { $gt: new Date() } });
  }

  private async getDeepLinkById(linkId: string): Promise<any> {
    const DeepLinkModel = (await import('@future-os/db/mongo')).default.models.DeepLink ||
      (await import('../db/mongo')).DeepLink;

    return DeepLinkModel.findOne({ linkId });
  }

  private async incrementUsage(linkId: string, usedBy: string): Promise<void> {
    const DeepLinkModel = (await import('@future-os/db/mongo')).default.models.DeepLink ||
      (await import('../db/mongo')).DeepLink;

    await DeepLinkModel.findOneAndUpdate(
      { linkId },
      {
        $inc: { usedCount: 1 },
        $set: { lastUsedAt: new Date(), lastUsedBy: usedBy }
      }
    );
  }

  private async deactivateDeepLink(linkId: string): Promise<void> {
    const DeepLinkModel = (await import('@future-os/db/mongo')).default.models.DeepLink ||
      (await import('../db/mongo')).DeepLink;

    await DeepLinkModel.findOneAndUpdate(
      { linkId },
      { isActive: false }
    );
  }

  // Convenience methods for common deep link types
  async generateChildDashboardLink(parentId: string, childId: string, erpSchoolId: string, erpChildId: string): Promise<DeepLinkResult> {
    return this.generateDeepLink(parentId, childId, {
      type: 'CHILD_DASHBOARD',
      childId,
      erpChildId,
      erpSchoolId,
      targetParams: { tab: 'overview' },
    });
  }

  async generateHomeworkLink(parentId: string, childId: string, erpSchoolId: string, erpChildId: string, assignmentId?: string): Promise<DeepLinkResult> {
    return this.generateDeepLink(parentId, childId, {
      type: 'CHILD_HOMEWORK',
      childId,
      erpChildId,
      erpSchoolId,
      targetParams: assignmentId ? { assignmentId, tab: 'detail' } : { tab: 'list' },
    });
  }

  async generateFeePaymentLink(parentId: string, childId: string, erpSchoolId: string, erpChildId: string, feeId: string): Promise<DeepLinkResult> {
    return this.generateDeepLink(parentId, childId, {
      type: 'FEE_PAYMENT',
      childId,
      erpChildId,
      erpSchoolId,
      targetParams: { feeId, tab: 'payment' },
    });
  }

  async generateHomeworkSubmissionLink(parentId: string, childId: string, erpSchoolId: string, erpChildId: string, assignmentId: string): Promise<DeepLinkResult> {
    return this.generateDeepLink(parentId, childId, {
      type: 'HOMEWORK_SUBMISSION',
      childId,
      erpChildId,
      erpSchoolId,
      targetParams: { assignmentId, tab: 'submit' },
    });
  }

  async generateExamResultsLink(parentId: string, childId: string, erpSchoolId: string, erpChildId: string, examId?: string): Promise<DeepLinkResult> {
    return this.generateDeepLink(parentId, childId, {
      type: 'EXAM_RESULTS',
      childId,
      erpChildId,
      erpSchoolId,
      targetParams: examId ? { examId, tab: 'detail' } : { tab: 'list' },
    });
  }

  async generateAttendanceReportLink(parentId: string, childId: string, erpSchoolId: string, erpChildId: string): Promise<DeepLinkResult> {
    return this.generateDeepLink(parentId, childId, {
      type: 'ATTENDANCE_REPORT',
      childId,
      erpChildId,
      erpSchoolId,
      targetParams: { tab: 'report' },
    });
  }

  async generateNoticeDetailLink(parentId: string, childId: string, erpSchoolId: string, erpChildId: string, noticeId: string): Promise<DeepLinkResult> {
    return this.generateDeepLink(parentId, childId, {
      type: 'NOTICE_DETAIL',
      childId,
      erpChildId,
      erpSchoolId,
      targetParams: { noticeId, tab: 'detail' },
    });
  }

  async generateCalendarEventLink(parentId: string, childId: string, erpSchoolId: string, erpChildId: string, eventId: string): Promise<DeepLinkResult> {
    return this.generateDeepLink(parentId, childId, {
      type: 'CALENDAR_EVENT',
      childId,
      erpChildId,
      erpSchoolId,
      targetParams: { eventId, tab: 'detail' },
    });
  }
}

// Deep Link Model for MongoDB
export interface IDeepLink extends Document {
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
  createdAt: Date;
  lastUsedAt?: Date;
  lastUsedBy?: string;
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

// Indexes
DeepLinkSchema.index({ parentId: 1, isActive: 1, expiresAt: 1 });
DeepLinkSchema.index({ token: 1 }, { unique: true });
DeepLinkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

// Export model
const DeepLinkModel = mongoose.model('DeepLink', DeepLinkSchema);

// Export service and model
export const parentDeepLinksService = new ParentDeepLinksService();

export const DeepLink = mongoose.model('DeepLink', DeepLinkSchema);

export const parentDeepLinksService = new ParentDeepLinksService();

export default {
  parentDeepLinksService,
  DeepLink,
};