import { logger } from '@future-os/shared/logger';
import { ERPClient, createERPClientCredentialsClient } from './client';
import { SchoolMapping, BulkProvisionJob, BulkProvisionResult } from '@future-os/db/mongo';
import { User } from '@future-os/db/mongo';
import crypto from 'crypto';

interface ProvisionUserInput {
  email: string;
  firstName: string;
  lastName: string;
  role: 'STUDENT' | 'TEACHER' | 'PARENT' | 'STAFF';
  erpStudentId?: string;
  erpSectionId?: string;
  class?: string;
  section?: string;
  phone?: string;
  dateOfBirth?: Date;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  address?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
}

interface BulkProvisionRequest {
  erpSchoolId: string;
  users: ProvisionUserInput[];
  options?: {
    sendWelcomeEmail?: boolean;
    generatePasswords?: boolean;
    defaultPassword?: string;
    sendCredentialsVia?: 'EMAIL' | 'SMS' | 'BOTH' | 'NONE';
  };
}

interface BulkProvisionJobData {
  jobId: string;
  erpSchoolId: string;
  requestedBy: string;
  totalUsers: number;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
  startedAt: Date;
  completedAt?: Date;
  results: ProvisionResult[];
  summary: {
    total: number;
    successful: number;
    failed: number;
    skipped: number;
  };
  options: BulkProvisionRequest['options'];
  error?: string;
}

interface ProvisionResult {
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
}

interface BulkProvisionJobStatus {
  jobId: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
  progress: {
    total: number;
    processed: number;
    successful: number;
    failed: number;
    skipped: number;
  };
  startedAt: Date;
  completedAt?: Date;
  estimatedCompletion?: Date;
  results: ProvisionResult[];
  error?: string;
}

/**
 * Bulk Provisioning Service
 * Handles bulk user creation and ERP synchronization
 */
export class BulkProvisioningService {
  private readonly defaultPassword = 'FutureOS@2024!';
  private readonly passwordLength = 12;

  /**
   * Create a new bulk provisioning job
   */
  async createProvisionJob(
    erpSchoolId: string,
    requestedBy: string,
    users: ProvisionUserInput[],
    options?: BulkProvisionRequest['options']
  ): Promise<{ jobId: string; status: string }> {
    try {
      // Validate school exists and is premium
      const schoolMapping = await SchoolMapping.findOne({
        erpSchoolId,
        isPremium: true,
        deletedAt: null
      });

      if (!schoolMapping) {
        throw new Error('School not found or not premium');
      }

      // Validate inputs
      const validation = this.validateProvisionUsers(users);
      if (!validation.valid) {
        throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
      }

      // Check for duplicates within the batch
      const duplicateEmails = this.findDuplicateEmails(users);
      if (duplicateEmails.length > 0) {
        throw new Error(`Duplicate emails in batch: ${duplicateEmails.join(', ')}`);
      }

      // Check for existing users in database
      const existingEmails = await this.checkExistingEmails(users.map(u => u.email));
      if (existingEmails.length > 0) {
        throw new Error(`Emails already exist: ${existingEmails.join(', ')}`);
      }

      // Check for existing ERP student IDs
      if (users.some(u => u.erpStudentId)) {
        const existingErpIds = await this.checkExistingErpStudentIds(
          users.filter(u => u.erpStudentId).map(u => u.erpStudentId!)
        );
        if (existingErpIds.length > 0) {
          throw new Error(`ERP Student IDs already exist: ${existingErpIds.join(', ')}`);
        }
      }

      // Create job record
      const jobId = `bp_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const jobData: BulkProvisionJobData = {
        jobId,
        erpSchoolId,
        requestedBy,
        totalUsers: users.length,
        status: 'PENDING',
        startedAt: new Date(),
        results: [],
        summary: { total: users.length, successful: 0, failed: 0, skipped: 0 },
        options: options || {},
      };

      await this.createProvisionJob(jobData);

      // Start processing in background
      this.processProvisionJob(jobId, users, options || {}).catch(err => {
        logger.error({ err: err, jobId }, 'Background provision job failed');
      });

      return { jobId, status: 'PENDING' };
    } catch (error) {
      logger.error({ err: error, erpSchoolId }, 'Failed to create provision job');
      throw error;
    }
  }

  /**
   * Process provisioning job in background
   */
  private async processProvisionJob(
    jobId: string,
    users: ProvisionUserInput[],
    options?: BulkProvisionRequest['options']
  ): Promise<void> {
    const startTime = Date.now();

    try {
      await this.updateJobStatus(jobId, 'PROCESSING');

      const results: ProvisionResult[] = [];
      let successful = 0;
      let failed = 0;
      let skipped = 0;

      // Get ERP client
      const client = await (await import('./client')).createERPClientCredentialsClient();

      for (let i = 0; i < users.length; i++) {
        const user = users[i];

        try {
          // Generate password if needed
          const password = options?.generatePasswords !== false
            ? (options?.defaultPassword || this.generateSecurePassword())
            : this.defaultPassword;

          // Create user in BRTS
          const userResult = await this.createBRTSUser(user, client, password);

          if (!userResult.success) {
            results.push({
              inputIndex: i,
              email: user.email,
              success: false,
              error: userResult.error,
            });
            failed++;
            continue;
          }

          // Sync to ERP if needed
          let erpStudentId = user.erpStudentId;
          if (user.erpStudentId || user.erpSectionId) {
            const erpResult = await this.syncUserToERP(client, userResult.userId!, user, erpSchoolId);
            if (!erpResult.success) {
              results.push({
                inputIndex: i,
                email: user.email,
                success: false,
                error: `ERP sync failed: ${erpResult.error}`,
                userId: userResult.userId,
              });
              failed++;
              continue;
            }
            erpStudentId = erpResult.erpStudentId;
          }

          // Generate temporary password if needed
          const tempPassword = options?.generatePasswords !== false ? password : undefined;

          results.push({
            inputIndex: i,
            email: user.email,
            success: true,
            userId: userResult.userId,
            permanentBrtsId: userResult.permanentBrtsId,
            erpStudentId,
            temporaryPassword: tempPassword,
          });
          successful++;

        } catch (error) {
          results.push({
            inputIndex: i,
            email: user.email,
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
          failed++;
        }

        // Update progress
        await this.updateJobProgress(jobId, results.length, users.length);
      }

      // Complete job
      await this.completeJob(jobId, results);

    } catch (error) {
      await this.failJob(jobId, error instanceof Error ? error.message : 'Unknown error');
    }
  }

  /**
   * Create user in BRTS
   */
  private async createBRTSUser(
    user: ProvisionUserInput,
    client: any,
    password: string
  ): Promise<{ success: boolean; userId?: string; permanentBrtsId?: string; error?: string }> {
    try {
      // Hash password
      const bcrypt = await import('bcryptjs');
      const passwordHash = await bcrypt.hash(password, 12);

      // Generate permanent BRTS ID
      const permanentBrtsId = user.role === 'STUDENT'
        ? `BRTS-STU-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
        : `BRTS-USR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      // Create user in MongoDB
      const userData = {
        email: user.email.toLowerCase(),
        passwordHash,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        persona: user.role === 'STUDENT' ? 'STUDENT' : user.role === 'TEACHER' ? 'ADULT' : 'ADULT',
        complexity: 'STANDARD',
        language: 'EN',
        permanentBrtsId,
        password,
        onboardingCompleted: false,
        onboardingStatus: 'NOT_STARTED',
        subscriptionTier: 'FREE',
        tokenBalance: 1000,
        status: 'active',
        dateOfBirth: user.dateOfBirth,
        gender: user.gender,
        phone: user.phone,
        address: user.address,
        guardianName: user.guardianName,
        guardianPhone: user.guardianPhone,
        guardianEmail: user.guardianEmail,
        // ERP fields
        erpStudentId: user.erpStudentId,
        erpSectionId: user.erpSectionId,
        class: user.class,
        section: user.section,
        guardianName: user.guardianName,
        guardianPhone: user.guardianPhone,
        guardianEmail: user.guardianEmail,
      };

      // Create user in MongoDB
      const User = (await import('@future-os/db/mongo')).default.models.User ||
        (await import('../db/mongo')).MongoUser;

      const newUser = await User.create(userData);

      return {
        success: true,
        userId: newUser._id.toString(),
        permanentBrtsId
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create user'
      };
    }
  }

  /**
   * Sync user to ERP
   */
  private async syncUserToERP(
    client: any,
    userId: string,
    user: ProvisionUserInput,
    erpSchoolId: string
  ): Promise<{ success: boolean; erpStudentId?: string; error?: string }> {
    try {
      // This would call ERP API to create/link user
      // For now, return mock success
      const erpStudentId = `ERP-STU-${Date.now()}`;
      return { success: true, erpStudentId };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'ERP sync failed'
      };
    }
  }

  // Helper methods
  private validateProvisionUsers(users: ProvisionUserInput[]): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    users.forEach((user, index) => {
      if (!user.email || !user.email.includes('@')) {
        errors.push(`Row ${index + 1}: Invalid email`);
      }
      if (!user.firstName || !user.lastName) {
        errors.push(`Row ${index + 1}: Missing first/last name`);
      }
      if (!['STUDENT', 'TEACHER', 'PARENT', 'STAFF'].includes(user.role)) {
        errors.push(`Row ${index + 1}: Invalid role`);
      }
      if (user.erpStudentId && !/^ERP-STU-\d+$/.test(user.erpStudentId)) {
        errors.push(`Row ${index + 1}: Invalid ERP student ID format`);
      }
    });

    return { valid: errors.length === 0, errors };
  }

  private findDuplicateEmails(users: ProvisionUserInput[]): string[] {
    const seen = new Set<string>();
    const duplicates = new Set<string>();

    users.forEach(u => {
      const email = u.email.toLowerCase();
      if (seen.has(email)) duplicates.add(email);
      seen.add(email);
    });

    return Array.from(duplicates);
  }

  private async checkExistingEmails(emails: string[]): Promise<string[]> {
    const User = (await import('@future-os/db/mongo')).default.models.User ||
      (await import('../db/mongo')).MongoUser;

    const existing = await User.find({
      email: { $in: emails.map(e => e.toLowerCase()) },
      deletedAt: { $ne: null },
    }).select('email').lean();

    return existing.map(u => u.email);
  }

  private async checkExistingErpStudentIds(erpIds: string[]): Promise<string[]> {
    const User = (await import('@future-os/db/mongo')).default.models.User ||
      (await import('../db/mongo')).MongoUser;

    const existing = await User.find({
      erpStudentId: { $in: erpIds },
      deletedAt: { $ne: null },
    }).select('erpStudentId').lean();

    return existing.map(u => u.erpStudentId!);
  }

  private async createProvisionJob(jobData: any): Promise<void> {
    const BulkProvisionJob = (await import('@future-os/db/mongo')).default.models.BulkProvisionJob ||
      (await import('../db/mongo')).BulkProvisionJob;

    await BulkProvisionJob.create(jobData);
  }

  private async updateJobStatus(jobId: string, status: string): Promise<void> {
    const BulkProvisionJob = (await import('@future-os/db/mongo')).default.models.BulkProvisionJob ||
      (await import('../db/mongo')).BulkProvisionJob;

    await BulkProvisionJob.findOneAndUpdate(
      { jobId },
      {
        status,
        startedAt: status === 'PROCESSING' ? new Date() : undefined,
        completedAt: ['COMPLETED', 'PARTIAL', 'FAILED'].includes(status) ? new Date() : undefined,
      }
    );
  }

  private async updateJobProgress(jobId: string, processed: number, total: number): Promise<void> {
    const BulkProvisionJob = (await import('@future-os/db/mongo')).default.models.BulkProvisionJob ||
      (await import('../db/mongo')).BulkProvisionJob;

    const successful = 0; // Would calculate from results
    const failed = 0;

    await BulkProvisionJob.findOneAndUpdate(
      { jobId },
      {
        $set: {
          'summary.processed': processed,
          'summary.successful': successful,
          'summary.failed': failed,
        }
      }
    );
  }

  private async completeJob(jobId: string, results: any[]): Promise<void> {
    const BulkProvisionJob = (await import('@future-os/db/mongo')).default.models.BulkProvisionJob ||
      (await import('../db/mongo')).BulkProvisionJob;

    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    const skipped = results.filter(r => r.skipped).length;

    await BulkProvisionJob.findOneAndUpdate(
      { jobId },
      {
        status: failed === 0 ? 'COMPLETED' : successful === 0 ? 'FAILED' : 'PARTIAL',
        completedAt: new Date(),
        results,
        summary: { total: results.length, successful, failed, skipped: 0 },
      }
    );
  }

  private async failJob(jobId: string, error: string): Promise<void> {
    const BulkProvisionJob = (await import('@future-os/db/mongo')).default.models.BulkProvisionJob ||
      (await import('../db/mongo')).BulkProvisionJob;

    await BulkProvisionJob.findOneAndUpdate(
      { jobId },
      {
        status: 'FAILED',
        completedAt: new Date(),
        error,
      }
    );
  }

  private generateSecurePassword(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < this.passwordLength; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    // Ensure at least one of each type
    if (!/[A-Z]/.test(password)) password = 'A' + password.slice(1);
    if (!/[a-z]/.test(password)) password = 'a' + password.slice(1);
    if (!/[0-9]/.test(password)) password = '1' + password.slice(1);
    if (!/[!@#$%^&*]/.test(password)) password = '!' + password.slice(1);
    return password;
  }

  private generateUserId(): string {
    return `usr_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
  }

  // Job status getters
  async getJobStatus(jobId: string): Promise<BulkProvisionJobStatus | null> {
    const BulkProvisionJob = (await import('@future-os/db/mongo')).default.models.BulkProvisionJob ||
      (await import('../db/mongo')).BulkProvisionJob;

    const job = await BulkProvisionJob.findOne({ jobId }).lean();
    if (!job) return null;

    return {
      jobId: job.jobId,
      status: job.status,
      progress: {
        total: job.summary.total,
        processed: job.results.length,
        successful: job.summary.successful,
        failed: job.summary.failed,
        skipped: job.summary.skipped,
      },
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      results: job.results,
      error: job.error,
    };
  }

  async listJobs(
    erpSchoolId?: string,
    status?: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<{ jobs: any[]; total: number }> {
    const BulkProvisionJob = (await import('@future-os/db/mongo')).default.models.BulkProvisionJob ||
      (await import('../db/mongo')).BulkProvisionJob;

    const query: any = {};
    if (erpSchoolId) query.erpSchoolId = erpSchoolId;
    if (status) query.status = status;

    const [jobs, total] = await Promise.all([
      BulkProvisionJob.find(query)
        .sort({ startedAt: -1 })
        .skip(offset)
        .limit(limit)
        .lean(),
      BulkProvisionJob.countDocuments(query),
    ]);

    return { jobs, total };
  }

  // Convenience method for single user provisioning
  async provisionSingleUser(
    erpSchoolId: string,
    requestedBy: string,
    user: ProvisionUserInput,
    options?: BulkProvisionRequest['options']
  ): Promise<ProvisionResult> {
    const result = await this.createProvisionJob(erpSchoolId, requestedBy, [user], options);
    // Wait for completion (for single user)
    const jobId = result.jobId;

    // Poll for completion
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const status = await this.getJobStatus(jobId);
      if (status && ['COMPLETED', 'PARTIAL', 'FAILED'].includes(status.status)) {
        return status.results[0];
      }
    }

    return {
      inputIndex: 0,
      email: user.email,
      success: false,
      error: 'Provisioning timed out',
    };
  }
}

// Singleton instance
export const bulkProvisioningService = new BulkProvisioningService();

// Convenience functions
export async function createProvisionJob(
  erpSchoolId: string,
  requestedBy: string,
  users: ProvisionUserInput[],
  options?: BulkProvisionRequest['options']
) {
  return bulkProvisioningService.createProvisionJob(erpSchoolId, requestedBy, users, options);
}

export async function getProvisionJobStatus(jobId: string) {
  return bulkProvisioningService.getJobStatus(jobId);
}

export async function listProvisionJobs(
  erpSchoolId?: string,
  status?: string,
  limit?: number,
  offset?: number
) {
  return bulkProvisioningService.listJobs(erpSchoolId, status, limit, offset);
}

export async function provisionSingleUser(
  erpSchoolId: string,
  requestedBy: string,
  user: ProvisionUserInput,
  options?: BulkProvisionRequest['options']
) {
  return bulkProvisioningService.provisionSingleUser(erpSchoolId, requestedBy, user, options);
}

// Models for MongoDB
export interface IBulkProvisionJob extends Document {
  jobId: string;
  erpSchoolId: string;
  requestedBy: string;
  totalUsers: number;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
  startedAt: Date;
  completedAt?: Date;
  results: ProvisionResult[];
  summary: {
    total: number;
    successful: number;
    failed: number;
    skipped: number;
  };
  options: BulkProvisionRequest['options'];
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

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
  results: [{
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
  }],
  summary: {
    total: { type: Number, required: true },
    successful: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
  },
  options: { type: Schema.Types.Mixed },
  error: { type: String },
}, { timestamps: true });

export const BulkProvisionJob = mongoose.model('BulkProvisionJob', BulkProvisionJobSchema);

export const bulkProvisioningService = new BulkProvisioningService();

export default {
  bulkProvisioningService,
  createProvisionJob,
  getProvisionJobStatus,
  listProvisionJobs,
  provisionSingleUser,
  BulkProvisionJob,
};