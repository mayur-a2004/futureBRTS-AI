import { logger } from '@future-os/shared/logger';
import { SchoolMapping, ERPOutboxEvent, ERPSyncLog, AuditExportJob } from '@future-os/db/mongo';
import { createReadStream, createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { Transform } from 'stream';
import crypto from 'crypto';
import archiver from 'archiver';

interface AuditExportRequest {
  erpSchoolId?: string;
  dateFrom: Date;
  dateTo: Date;
  eventTypes?: ('LINK' | 'RESULT' | 'USAGE')[];
  format: 'CSV' | 'JSON' | 'XLSX' | 'ZIP';
  includeOutboxEvents?: boolean;
  includeSyncLogs?: boolean;
  compress?: boolean;
  password?: string; // For encrypted ZIP
}

interface AuditExportJobData {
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
  error?: string;
  downloadUrl?: string;
  expiresAt?: Date;
}

interface AuditExportJobStatus {
  jobId: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  progress: {
    totalRecords: number;
    processedRecords: number;
    currentPhase: string;
  };
  startedAt: Date;
  completedAt?: Date;
  filePath?: string;
  fileSize?: number;
  recordCount?: number;
  downloadUrl?: string;
  expiresAt?: Date;
  error?: string;
}

type EventType = 'LINK' | 'RESULT' | 'USAGE';

interface ExportRecord {
  eventId: string;
  eventType: EventType;
  timestamp: Date;
  schoolId: string;
  schoolName: string;
  payload: Record<string, any>;
  idempotencyKey: string;
  signature: string;
  status: string;
  attempts: number;
  ackReceivedAt?: Date;
}

interface SyncLogRecord {
  logId: string;
  schoolId: string;
  schoolName: string;
  syncType: string;
  status: string;
  recordsProcessed: number;
  recordsFailed: number;
  errorDetails?: Record<string, any>;
  startedAt: Date;
  completedAt?: Date;
}

/**
 * Audit Export Service
 * Generates compliance-ready audit exports for DPDP/GDPR compliance
 */
export class AuditExportService {
  private readonly exportDir: string;
  private readonly baseUrl: string;
  private readonly maxFileSize: number;
  private readonly defaultExpiryHours: number;

  constructor() {
    this.exportDir = process.env.AUDIT_EXPORT_DIR || '/tmp/audit-exports';
    this.baseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    this.maxFileSize = parseInt(process.env.AUDIT_EXPORT_MAX_SIZE || '100', 10) * 1024 * 1024; // 100MB default
    this.defaultExpiryHours = parseInt(process.env.AUDIT_EXPORT_EXPIRY_HOURS || '168', 10); // 7 days
  }

  /**
   * Create a new audit export job
   */
  async createExportJob(
    requestedBy: string,
    request: AuditExportRequest
  ): Promise<{ jobId: string; status: string }> {
    try {
      // Validate date range
      if (request.dateFrom >= request.dateTo) {
        throw new Error('dateFrom must be before dateTo');
      }

      const maxRangeDays = 365;
      const rangeDays = (request.dateTo.getTime() - request.dateFrom.getTime()) / (1000 * 60 * 60 * 24);
      if (rangeDays > maxRangeDays) {
        throw new Error(`Date range cannot exceed ${maxRangeDays} days`);
      }

      // Validate school access if specified
      if (request.erpSchoolId) {
        const schoolMapping = await SchoolMapping.findOne({
          erpSchoolId: request.erpSchoolId,
          deletedAt: null
        });

        if (!schoolMapping) {
          throw new Error('School not found or access denied');
        }
      }

      // Validate format
      const validFormats = ['CSV', 'JSON', 'XLSX', 'ZIP'];
      if (!validFormats.includes(request.format)) {
        throw new Error(`Invalid format. Must be one of: ${validFormats.join(', ')}`);
      }

      // Create job
      const jobId = `audit_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const expiresAt = new Date(Date.now() + (process.env.AUDIT_EXPORT_EXPIRY_HOURS || 168) * 60 * 60 * 1000);

      const jobData: AuditExportJobData = {
        jobId,
        erpSchoolId: request.erpSchoolId,
        requestedBy,
        dateFrom: request.dateFrom,
        dateTo: request.dateTo,
        eventTypes: request.eventTypes || ['LINK', 'RESULT', 'USAGE'],
        format: request.format,
        includeOutboxEvents: request.includeOutboxEvents !== false,
        includeSyncLogs: request.includeSyncLogs !== false,
        compress: request.compress !== false,
        password: request.password,
        status: 'PENDING',
        startedAt: new Date(),
        expiresAt: new Date(Date.now() + this.defaultExpiryHours * 60 * 60 * 1000),
      };

      await this.createExportJob(jobData);

      // Start processing in background
      this.processExportJob(jobId).catch(err => {
        logger.error({ err: err, jobId }, 'Background export job failed');
      });

      return { jobId, status: 'PENDING' };
    } catch (error) {
      logger.error({ err: error }, 'Failed to create audit export job');
      throw error;
    }
  }

  /**
   * Process export job in background
   */
  private async processExportJob(jobId: string): Promise<void> {
    const startTime = Date.now();

    try {
      await this.updateJobStatus(jobId, 'PROCESSING', {
        totalRecords: 0,
        processedRecords: 0,
        currentPhase: 'Initializing'
      });

      const job = await this.getExportJob(jobId);
      if (!job) throw new Error('Job not found');

      // Fetch data
      await this.updateJobStatus(jobId, 'PROCESSING', {
        totalRecords: 0,
        processedRecords: 0,
        currentPhase: 'Fetching data'
      });

      const { outboxEvents, syncLogs } = await this.fetchAuditData(job);

      // Generate export file
      await this.updateJobStatus(jobId, 'PROCESSING', {
        totalRecords: (job.includeOutboxEvents ? job.outboxEvents?.length : 0) + (job.includeSyncLogs ? job.syncLogs?.length : 0),
        processedRecords: 0,
        currentPhase: 'Generating export file'
      });

      const { filePath, fileSize, recordCount } = await this.generateExportFile(
        jobId,
        job.format,
        job.includeOutboxEvents ? job.outboxEvents : [],
        job.includeSyncLogs ? job.syncLogs : [],
        job.compress,
        job.password
      );

      // Generate download URL
      const downloadUrl = `${this.baseUrl}/api/erp/audit-export/download/${job.jobId}`;

      // Complete job
      await this.completeJob(jobId, {
        filePath,
        fileSize,
        recordCount,
        downloadUrl,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      });

      logger.info({
        jobId,
        recordCount,
        fileSize,
        durationMs: Date.now() - startTime
      }, 'Audit export completed');

    } catch (error) {
      await this.failJob(jobId, error instanceof Error ? error.message : 'Unknown error');
    }
  }

  /**
   * Fetch audit data from MongoDB
   */
  private async fetchAuditData(job: any): Promise<{ outboxEvents: any[]; syncLogs: any[] }> {
    const { erpSchoolId, dateFrom, dateTo, eventTypes, includeOutboxEvents, includeSyncLogs } = job;

    const query: any = {
      timestamp: { $gte: job.dateFrom, $lte: job.dateTo },
    };

    if (job.erpSchoolId) {
      query.schoolId = job.erpSchoolId;
    }
    if (job.eventTypes?.length) {
      query.eventType = { $in: job.eventTypes };
    }

    let outboxEvents: any[] = [];
    let syncLogs: any[] = [];

    if (job.includeOutboxEvents) {
      const ERPOutboxEvent = (await import('@future-os/db/mongo')).default.models.ERPOutboxEvent ||
        (await import('../db/mongo')).ERPOutboxEvent;

      outboxEvents = await ERPOutboxEvent.find({
        ...query,
        deletedAt: null,
      })
        .sort({ timestamp: 1 })
        .lean();
    }

    if (job.includeSyncLogs) {
      const ERPSyncLog = (await import('@future-os/db/mongo')).default.models.ERPSyncLog ||
        (await import('../db/mongo')).ERPSyncLog;

      syncLogs = await ERPSyncLog.find({
        ...query,
        deletedAt: null,
      })
        .sort({ startedAt: 1 })
        .lean();
    }

    return { outboxEvents, syncLogs };
  }

  /**
   * Generate export file in requested format
   */
  private async generateExportFile(
    jobId: string,
    format: 'CSV' | 'JSON' | 'XLSX' | 'ZIP',
    outboxEvents: any[],
    syncLogs: any[],
    compress: boolean,
    password?: string
  ): Promise<{ filePath: string; fileSize: number; recordCount: number }> {
    const { default: fs } = await import('fs');
    const { default: path } = await import('path');

    // Ensure export directory exists
    const { default: fs } = await import('fs');
    if (!fs.existsSync(this.exportDir)) {
      fs.mkdirSync(this.exportDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const baseName = `audit-export-${jobId}-${timestamp}`;
    const fileName = `${baseName}.${format.toLowerCase()}`;
    const filePath = path.join(this.exportDir, fileName);

    let recordCount = 0;

    switch (format) {
      case 'CSV':
        await this.writeCSV(filePath, outboxEvents, syncLogs);
        break;
      case 'JSON':
        await this.writeJSON(filePath, outboxEvents, syncLogs);
        break;
      case 'XLSX':
        await this.writeXLSX(filePath, outboxEvents, syncLogs);
        break;
      case 'ZIP':
        await this.writeZIP(filePath, outboxEvents, syncLogs, compress);
        break;
    }

    const stats = fs.statSync(filePath);
    const recordCount = outboxEvents.length + syncLogs.length;

    return { filePath, fileSize: stats.size, recordCount };
  }

  private async writeCSV(filePath: string, outboxEvents: any[], syncLogs: any[]): Promise<void> {
    const { createObjectCsvWriter } = await import('csv-writer');
    const { default: fs } = await import('fs');
    const { default: path } = await import('path');

    const writers = [];

    // Outbox events CSV
    if (outboxEvents.length > 0) {
      const outboxWriter = createObjectCsvWriter({
        path: filePath.replace('.csv', '-outbox.csv'),
        header: [
          { id: 'eventId', title: 'Event ID' },
          { id: 'eventType', title: 'Event Type' },
          { id: 'timestamp', title: 'Timestamp' },
          { id: 'schoolId', title: 'School ID' },
          { id: 'schoolName', title: 'School Name' },
          { id: 'idempotencyKey', title: 'Idempotency Key' },
          { id: 'signature', title: 'Signature' },
          { id: 'status', title: 'Status' },
          { id: 'attempts', title: 'Attempts' },
          { id: 'ackReceivedAt', title: 'ACK Received At' },
          { id: 'payload', title: 'Payload (JSON)' },
        ],
      });

      await outboxWriter.writeRecords(outboxEvents.map(e => ({
        eventId: e.eventId,
        eventType: e.eventType,
        timestamp: e.timestamp,
        schoolId: e.schoolId,
        schoolName: e.schoolName,
        idempotencyKey: e.idempotencyKey,
        signature: e.signature,
        status: e.status,
        attempts: e.attempts,
        ackReceivedAt: e.ackReceivedAt,
        payload: JSON.stringify(e.payload),
      }));
    }

    // Sync logs CSV
    if (syncLogs.length > 0) {
      const syncWriter = createObjectCsvWriter({
        path: path.replace('.csv', '-sync.csv'),
        header: [
          { id: 'logId', title: 'Log ID' },
          { id: 'schoolId', title: 'School ID' },
          { id: 'schoolName', title: 'School Name' },
          { id: 'syncType', title: 'Sync Type' },
          { id: 'status', title: 'Status' },
          { id: 'recordsProcessed', title: 'Records Processed' },
          { id: 'recordsFailed', title: 'Records Failed' },
          { id: 'startedAt', title: 'Started At' },
          { id: 'completedAt', title: 'Completed At' },
          { id: 'errorDetails', title: 'Error Details' },
        ],
      });

      await syncWriter.writeRecords(syncLogs.map(l => ({
        logId: l._id,
        schoolId: l.schoolId,
        schoolName: l.schoolName,
        syncType: l.syncType,
        status: l.status,
        recordsProcessed: l.recordsProcessed,
        recordsFailed: l.recordsFailed,
        startedAt: l.startedAt,
        completedAt: l.completedAt,
        errorDetails: JSON.stringify(l.errorDetails || {}),
      })));
    }
  }

  private async writeJSON(filePath: string, outboxEvents: any[], syncLogs: any[]): Promise<void> {
    const { default: fs } = await import('fs');

    const data = {
      exportedAt: new Date().toISOString(),
      outboxEvents,
      syncLogs,
    };

    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  }

  private async writeXLSX(filePath: string, outboxEvents: any[], syncLogs: any[]): Promise<void> {
    const ExcelJS = await import('exceljs');
    const workbook = new ExcelJS.Workbook();

    // Outbox Events sheet
    if (outboxEvents.length > 0) {
      const outboxSheet = workbook.addWorksheet('Outbox Events');
      outboxSheet.columns = [
        { header: 'Event ID', key: 'eventId', width: 40 },
        { header: 'Event Type', key: 'eventType', width: 15 },
        { header: 'Timestamp', key: 'timestamp', width: 25 },
        { header: 'School ID', key: 'schoolId', width: 20 },
        { header: 'School Name', key: 'schoolName', width: 30 },
        { header: 'Idempotency Key', key: 'idempotencyKey', width: 40 },
        { header: 'Signature', key: 'signature', width: 64 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Attempts', key: 'attempts', width: 10 },
        { header: 'ACK Received', key: 'ackReceivedAt', width: 25 },
        { header: 'Payload', key: 'payload', width: 80 },
      };

      outboxEvents.forEach(e => {
        outboxSheet.addRow({
          eventId: e.eventId,
          eventType: e.eventType,
          timestamp: e.timestamp,
          schoolId: e.schoolId,
          schoolName: e.schoolName,
          idempotencyKey: e.idempotencyKey,
          signature: e.signature,
          status: e.status,
          attempts: e.attempts,
          ackReceivedAt: e.ackReceivedAt,
          payload: JSON.stringify(e.payload),
        });
      }
    }

    // Sync logs sheet
    if (syncLogs.length > 0) {
      const syncSheet = workbook.addWorksheet('Sync Logs');
      syncSheet.columns = [
        { header: 'Log ID', key: 'logId', width: 40 },
        { header: 'School ID', key: 'schoolId', width: 20 },
        { header: 'School Name', key: 'schoolName', width: 30 },
        { header: 'Sync Type', key: 'syncType', width: 20 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Records Processed', key: 'recordsProcessed', width: 20 },
        { header: 'Records Failed', key: 'recordsFailed', width: 20 },
        { header: 'Started At', key: 'startedAt', width: 25 },
        { header: 'Completed At', key: 'completedAt', width: 25 },
        { header: 'Error Details', key: 'errorDetails', width: 80 },
      ];

      syncLogs.forEach(l => {
        syncSheet.addRow({
          logId: l._id,
          schoolId: l.schoolId,
          schoolName: l.schoolName,
          syncType: l.syncType,
          status: l.status,
          recordsProcessed: l.recordsProcessed,
          recordsFailed: l.recordsFailed,
          startedAt: l.startedAt,
          completedAt: l.completedAt,
          errorDetails: JSON.stringify(l.errorDetails || {}),
        });
      }
    }

    await workbook.xlsx.writeFile(filePath);
  }

  private async writeZIP(filePath: string, outboxEvents: any[], syncLogs: any[], compress: boolean): Promise<void> {
    const archiver = (await import('archiver')).default;
    const { default: fs } = await import('fs');

    return new Promise((resolve, reject) => {
      const output = fs.createWriteStream(filePath);
      const archive = archiver('zip', {
        zlib: { level: compress ? 9 : 1 },
      });

      output.on('close', () => resolve());
      archive.on('error', reject);

      output.on('end', () => resolve());

      archive.pipe(output);

      // Add outbox events CSV
      if (outboxEvents.length > 0) {
        const csv = this.generateCSV(outboxEvents, [
          'eventId', 'eventType', 'timestamp', 'schoolId', 'schoolName',
          'idempotencyKey', 'signature', 'status', 'attempts', 'ackReceivedAt', 'payload'
        ]);
        archive.append(csv, { name: 'outbox-events.csv' });
      }

      // Add sync logs CSV
      if (syncLogs.length > 0) {
        const csv = this.generateCSV(syncLogs, [
          'logId', 'schoolId', 'schoolName', 'syncType', 'status',
          'recordsProcessed', 'recordsFailed', 'startedAt', 'completedAt', 'errorDetails'
        ]);
        archive.append(csv, { name: 'sync-logs.csv' });
      }

      // Add manifest
      const manifest = {
        exportedAt: new Date().toISOString(),
        recordCounts: {
          outboxEvents: outboxEvents.length,
          syncLogs: syncLogs.length,
        },
      };
      archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

      archive.finalize();
    });
  }

  private generateCSV(data: any[], headers: string[]): string {
    const csvRows = [];
    csvRows.push(headers.join(','));

    data.forEach(row => {
      const values = headers.map(h => {
        const value = row[h] || row[h.toLowerCase()] || '';
        if (typeof value === 'object') return JSON.stringify(value);
        return String(value).replace(/"/g, '""');
      });
      csvRows.push(values.map(v => `"${v}"`).join(','));
    }

    return csvRows.join('\n');
  }

  // Job management methods
  private async createExportJob(jobData: AuditExportJobData): Promise<void> {
    const AuditExportJob = (await import('@future-os/db/mongo')).default.models.AuditExportJob ||
      (await import('../db/mongo')).AuditExportJob;

    await AuditExportJob.create(jobData);
  }

  private async getExportJob(jobId: string): Promise<any> {
    const AuditExportJob = (await import('@future-os/db/mongo')).default.models.AuditExportJob ||
      (await import('../db/mongo')).AuditExportJob;

    return AuditExportJob.findOne({ jobId });
  }

  private async updateJobStatus(jobId: string, status: string, progress?: any): Promise<void> {
    const AuditExportJob = (await import('@future-os/db/mongo')).default.models.AuditExportJob ||
      (await import('../db/mongo')).AuditExportJob;

    const update: any = { status };
    if (progress) {
      Object.assign(update, progress);
    }
    if (status === 'COMPLETED' || status === 'FAILED') {
      update.completedAt = new Date();
    }

    await AuditExportJob.findOneAndUpdate({ jobId }, { $set: update });
  }

  private async completeJob(jobId: string, result: { filePath: string; fileSize: number; recordCount: number; downloadUrl: string; expiresAt: Date }): Promise<void> {
    const AuditExportJob = (await import('@future-os/db/mongo')).default.models.AuditExportJob ||
      (await import('../db/mongo')).AuditExportJob;

    await AuditExportJob.findOneAndUpdate(
      { jobId },
      {
        $set: {
          status: 'COMPLETED',
          completedAt: new Date(),
          filePath: result.filePath,
          fileSize: result.fileSize,
          recordCount: result.recordCount,
          downloadUrl: result.downloadUrl,
          expiresAt: result.expiresAt,
        }
      }
    );
  }

  private async failJob(jobId: string, error: string): Promise<void> {
    const AuditExportJob = (await import('@future-os/db/mongo')).default.models.AuditExportJob ||
      (await import('../db/mongo')).AuditExportJob;

    await AuditExportJob.findOneAndUpdate(
      { jobId },
      {
        status: 'FAILED',
        completedAt: new Date(),
        error,
      }
    );
  }

  // Job getters
  async getJobStatus(jobId: string): Promise<AuditExportJobStatus | null> {
    const AuditExportJob = (await import('@future-os/db/mongo')).default.models.AuditExportJob ||
      (await import('../db/mongo')).AuditExportJob;

    const job = await AuditExportJob.findOne({ jobId }).lean();
    if (!job) return null;

    return {
      jobId: job.jobId,
      status: job.status,
      progress: {
        totalRecords: job.totalRecords || 0,
        processedRecords: job.processedRecords || 0,
        currentPhase: job.currentPhase || 'Unknown',
      },
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      filePath: job.filePath,
      fileSize: job.fileSize,
      recordCount: job.recordCount,
      downloadUrl: job.downloadUrl,
      expiresAt: job.expiresAt,
      error: job.error,
    };
  }

  async listJobs(
    requestedBy?: string,
    status?: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<{ jobs: any[]; total: number }> {
    const AuditExportJob = (await import('@future-os/db/mongo')).default.models.AuditExportJob ||
      (await import('../db/mongo')).AuditExportJob;

    const query: any = {};
    if (requestedBy) query.requestedBy = requestedBy;
    if (status) query.status = status;

    const [jobs, total] = await Promise.all([
      AuditExportJob.find(query)
        .sort({ startedAt: -1 })
        .skip(offset)
        .limit(limit)
        .lean(),
      AuditExportJob.countDocuments({ requestedBy, ...(status ? { status } : {}) }),
    ]);

    return { jobs, total };
  }

  // Download file
  async downloadFile(jobId: string): Promise<{ filePath: string; fileName: string } | null> {
    const AuditExportJob = (await import('@future-os/db/mongo')).default.models.AuditExportJob ||
      (await import('../db/mongo')).AuditExportJob;

    const job = await AuditExportJob.findOne({ jobId }).lean();
    if (!job || !job.filePath || job.status !== 'COMPLETED') {
      return null;
    }

    // Check expiry
    if (job.expiresAt && new Date() > job.expiresAt) {
      return null;
    }

    const { default: fs } = await import('fs');
    const { default: path } = await import('path');

    if (!fs.existsSync(job.filePath)) {
      return null;
    }

    return {
      filePath: job.filePath,
      fileName: path.basename(job.filePath),
    };
  }

  // Cleanup expired files
  async cleanupExpiredFiles(): Promise<number> {
    const AuditExportJob = (await import('@future-os/db/mongo')).default.models.AuditExportJob ||
      (await import('../db/mongo')).AuditExportJob;

    const expiredJobs = await AuditExportJob.find({
      expiresAt: { $lt: new Date() },
      filePath: { $exists: true, $ne: null },
    }).lean();

    let cleaned = 0;
    for (const job of expiredJobs) {
      try {
        if (job.filePath) {
          const { default: fs } = await import('fs');
          if (fs.existsSync(job.filePath)) {
            fs.unlinkSync(job.filePath);
          }
        }
        cleaned++;
      } catch (error) {
        logger.warn({ err: error, jobId: job.jobId }, 'Failed to cleanup expired file');
      }
    }

    return cleaned;
  }
}

// Singleton instance
export const auditExportService = new AuditExportService();

// Convenience functions
export async function createAuditExport(requestedBy: string, request: AuditExportRequest) {
  return auditExportService.createExportJob(requestedBy, request);
}

export async function getAuditExportStatus(jobId: string) {
  return auditExportService.getJobStatus(jobId);
}

export async function listAuditExports(
  requestedBy?: string,
  status?: string,
  limit?: number,
  offset?: number
) {
  return auditExportService.listJobs(requestedBy, status, limit, offset);
}

export async function downloadAuditExport(jobId: string) {
  return auditExportService.downloadFile(jobId);
}

export async function cleanupExpiredAuditExports() {
  return auditExportService.cleanupExpiredFiles();
}

// Model for MongoDB
export interface IAuditExportJob extends Document {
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

export const auditExportService = new AuditExportService();

export default {
  auditExportService,
  createAuditExport,
  getAuditExportStatus,
  listAuditExports,
  downloadAuditExport,
  cleanupExpiredAuditExports,
  AuditExportJob,
};