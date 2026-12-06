import { logger } from '@future-os/shared/logger';
import { ERPClient, createERPClientCredentialsClient } from './client';
import { SchoolMapping, AttendanceSync } from '@future-os/db/mongo';
import { AttendanceStatus, AttendanceSource } from '@future-os/db/mongo';

interface AttendanceRecord {
  studentId: string; // BRTS userId
  permanentBrtsId: string; // ERP student identifier
  erpStudentId: string; // ERP student ID
  erpSectionId: string; // ERP section ID
  date: Date;
  status: AttendanceStatus;
  source: AttendanceSource;
  metadata?: {
    labSessionId?: string;
    checkInTime?: Date;
    checkOutTime?: Date;
    deviceInfo?: string;
    ipAddress?: string;
  };
}

interface AttendanceSyncResult {
  success: boolean;
  recordsProcessed: number;
  recordsSuccessful: number;
  recordsFailed: number;
  errors: string[];
  durationMs: number;
}

/**
 * Attendance Sync Service
 * Syncs BRTS lab attendance to ERP in real-time
 */
export class AttendanceSyncService {
  private isSyncing = false;

  /**
   * Sync attendance record to ERP immediately (real-time)
   */
  async syncAttendanceRealTime(record: AttendanceRecord): Promise<{
    success: boolean;
    erpRecordId?: string;
    error?: string;
  }> {
    try {
      // Verify school mapping
      const schoolMapping = await SchoolMapping.findOne({
        erpSchoolId: record.erpSectionId.split('_')[0], // Extract school ID from section
        deletedAt: null
      });

      if (!schoolMapping) {
        return { success: false, error: 'School mapping not found' };
      }

      if (!schoolMapping.isPremium) {
        return { success: false, error: 'School not premium' };
      }

      // Check if already synced
      const existing = await AttendanceSync.findOne({
        studentId: record.studentId,
        date: {
          $gte: new Date(record.date).setHours(0, 0, 0, 0),
          $lt: new Date(record.date).setHours(23, 59, 59, 999),
        },
        erpSectionId: record.erpSectionId,
        deletedAt: null,
      });

      if (existing?.syncedToERP) {
        return { success: true, erpRecordId: existing._id.toString() };
      }

      // Create ERP client
      const client = await (await import('./client')).createERPClientCredentialsClient();

      // Sync to ERP
      const response = await client.markAttendance({
        studentId: record.erpStudentId,
        sectionId: record.erpSectionId,
        date: record.date.toISOString().split('T')[0],
        status: record.status,
        source: record.source,
        metadata: record.metadata,
      });

      if (!response.success) {
        return { success: false, error: response.error || 'ERP attendance sync failed' };
      }

      // Save sync record
      const syncRecord = await AttendanceSync.findOneAndUpdate(
        {
          studentId: record.studentId,
          date: record.date,
          erpSectionId: record.erpSectionId,
        },
        {
          $set: {
            studentId: record.studentId,
            permanentBrtsId: record.permanentBrtsId,
            erpStudentId: record.erpStudentId,
            erpSectionId: record.erpSectionId,
            date: record.date,
            status: record.status,
            source: record.source,
            syncedToERP: true,
            erpSyncAt: new Date(),
            metadata: record.metadata,
          },
        },
        { upsert: true, new: true }
      );

      return {
        success: true,
        erpRecordId: syncRecord._id.toString()
      };

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      logger.error({ err: error, studentId: record.studentId }, 'Real-time attendance sync failed');
      return { success: false, error: errorMsg };
    }
  }

  /**
   * Batch sync attendance records (for scheduled sync)
   */
  async syncAttendanceBatch(erpSchoolId: string, dateFrom: Date, dateTo: Date): Promise<AttendanceSyncResult> {
    if (this.isSyncing) {
      return { success: false, recordsProcessed: 0, recordsSuccessful: 0, recordsFailed: 0, errors: ['Sync already in progress'], durationMs: 0 };
    }

    this.isSyncing = true;
    const startTime = Date.now();
    let recordsProcessed = 0;
    let recordsSuccessful = 0;
    let recordsFailed = 0;
    const errors: string[] = [];

    try {
      const schoolMapping = await SchoolMapping.findOne({ erpSchoolId, deletedAt: null });
      if (!schoolMapping || !schoolMapping.isPremium) {
        return { success: false, recordsProcessed: 0, recordsSuccessful: 0, recordsFailed: 0, errors: ['School not found or not premium'], durationMs: 0 };
      }

      // Find unsynced attendance records
      const unsyncedRecords = await AttendanceSync.find({
        erpSchoolId,
        date: { $gte: dateFrom, $lte: dateTo },
        syncedToERP: false,
        deletedAt: null,
      }).limit(100); // Process in batches

      recordsProcessed = unsyncedRecords.length;

      for (const record of unsyncedRecords) {
        try {
          const client = await (await import('./client')).createERPClientCredentialsClient();

          const response = await client.markAttendance({
            studentId: record.erpStudentId,
            sectionId: record.erpSectionId,
            date: record.date.toISOString().split('T')[0],
            status: record.status,
            source: record.source,
            metadata: record.metadata,
          });

          if (response.success) {
            record.syncedToERP = true;
            record.erpSyncAt = new Date();
            await record.save();
            recordsSuccessful++;
          } else {
            recordsFailed++;
            errors.push(`Student ${record.permanentBrtsId}: ${response.error}`);
          }
        } catch (error) {
          recordsFailed++;
          errors.push(`Student ${record.permanentBrtsId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      // Update sync log
      await (await import('@future-os/db/mongo')).ERPSyncLog.create({
        prismaId: require('crypto').randomUUID(),
        schoolId: erpSchoolId,
        syncType: 'ATTENDANCE',
        status: recordsFailed === 0 ? 'SUCCESS' : recordsSuccessful === 0 ? 'FAILED' : 'PARTIAL_FAILED',
        recordsProcessed,
        recordsFailed,
        errorDetails: errors.length > 0 ? { errors } : undefined,
        startedAt: new Date(startTime),
        completedAt: new Date(),
      });

      return {
        success: recordsFailed === 0,
        recordsProcessed,
        recordsSuccessful,
        recordsFailed,
        errors,
        durationMs: Date.now() - startTime,
      };

    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Get attendance records for a student (from BRTS cache)
   */
  async getStudentAttendance(
    studentId: string,
    dateFrom?: Date,
    dateTo?: Date
  ): Promise<any[]> {
    const query: any = { studentId, deletedAt: null };

    if (dateFrom || dateTo) {
      query.date = {};
      if (dateFrom) query.date.$gte = dateFrom;
      if (dateTo) query.date.$lte = dateTo;
    }

    return AttendanceSync.find(query)
      .sort({ date: -1 })
      .lean();
  }

  /**
   * Get attendance report for a section (teacher view)
   */
  async getSectionAttendanceReport(
    erpSectionId: string,
    dateFrom: Date,
    dateTo: Date
  ): Promise<{
    totalStudents: number;
    presentCount: number;
    absentCount: number;
    lateCount: number;
    excusedCount: number;
    attendanceRate: number;
    records: any[];
  }> {
    const records = await AttendanceSync.find({
      erpSectionId,
      date: { $gte: dateFrom, $lte: dateTo },
      deletedAt: null,
    }).lean();

    const totalStudents = new Set(records.map(r => r.studentId)).size;
    const presentCount = records.filter(r => r.status === 'PRESENT').length;
    const absentCount = records.filter(r => r.status === 'ABSENT').length;
    const lateCount = records.filter(r => r.status === 'LATE').length;
    const excusedCount = records.filter(r => r.status === 'EXCUSED').length;
    const attendanceRate = totalStudents > 0 ? (presentCount / totalStudents) * 100 : 0;

    return {
      totalStudents,
      presentCount,
      absentCount,
      lateCount,
      excusedCount,
      attendanceRate: Math.round(attendanceRate * 100) / 100,
      records,
    };
  }

  /**
   * Mark attendance for a student (teacher/Lab action)
   * This creates the initial BRTS record and optionally syncs to ERP
   */
  async markAttendance(
    studentId: string,
    erpStudentId: string,
    erpSectionId: string,
    date: Date,
    status: AttendanceStatus,
    source: AttendanceSource = 'LAB',
    metadata?: any
  ): Promise<{ success: boolean; record?: any; error?: string }> {
    try {
      // Create/update local record
      const record = await AttendanceSync.findOneAndUpdate(
        {
          studentId,
          date: {
            $gte: new Date(date).setHours(0, 0, 0, 0),
            $lt: new Date(date).setHours(23, 59, 59, 999),
          },
          erpSectionId,
        },
        {
          $set: {
            studentId,
            permanentBrtsId: '', // Will be filled from user lookup
            erpStudentId,
            erpSectionId,
            date,
            status,
            source,
            metadata,
            syncedToERP: false, // Will be synced via batch or real-time
          },
        },
        { upsert: true, new: true }
      );

      // Try real-time sync if school is premium
      const schoolId = erpSectionId.split('_')[0];
      const schoolMapping = await (await import('@future-os/db/mongo')).SchoolMapping.findOne({
        erpSchoolId: schoolId,
        deletedAt: null,
      });

      if (schoolMapping?.isPremium) {
        // Try real-time sync
        setImmediate(async () => {
          try {
            await this.syncAttendanceRealTime({
              studentId,
              permanentBrtsId: '',
              erpStudentId,
              erpSectionId,
              date,
              status,
              source,
              metadata,
            });
          } catch (error) {
            logger.warn({ err: error }, 'Background attendance sync failed');
          }
        });
      }

      return { success: true, record };

    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Get sync status for a school
   */
  async getSyncStatus(erpSchoolId: string): Promise<{
    pendingCount: number;
    syncedCount: number;
    lastSyncAt: Date | null;
  }> {
    const [pending, synced, lastSync] = await Promise.all([
      AttendanceSync.countDocuments({ erpSchoolId, syncedToERP: false, deletedAt: null }),
      AttendanceSync.countDocuments({ erpSchoolId, syncedToERP: true, deletedAt: null }),
      AttendanceSync.findOne({ erpSchoolId, syncedToERP: true, deletedAt: null })
        .sort({ erpSyncAt: -1 })
        .select('erpSyncAt')
        .lean(),
    ]);

    return {
      pendingCount: pending,
      syncedCount: synced,
      lastSyncAt: lastSync?.erpSyncAt || null,
    };
  }
}

// Singleton instance
export const attendanceSyncService = new AttendanceSyncService();

// Convenience functions
export async function syncAttendanceRealTime(record: AttendanceRecord) {
  return attendanceSyncService.syncAttendanceRealTime(record);
}

export async function markAttendance(
  studentId: string,
  erpStudentId: string,
  erpSectionId: string,
  date: Date,
  status: AttendanceStatus,
  source?: AttendanceSource,
  metadata?: any
) {
  return attendanceSyncService.markAttendance(studentId, erpStudentId, erpSectionId, date, status, source, metadata);
}

export async function getAttendanceReport(
  erpSectionId: string,
  dateFrom: Date,
  dateTo: Date
) {
  return attendanceSyncService.getSectionAttendanceReport(erpSectionId, dateFrom, dateTo);
}

export async function getStudentAttendance(
  studentId: string,
  dateFrom?: Date,
  dateTo?: Date
) {
  return attendanceSyncService.getStudentAttendance(studentId, dateFrom, dateTo);
}

export async function syncAttendanceBatch(erpSchoolId: string, dateFrom: Date, dateTo: Date) {
  return attendanceSyncService.syncAttendanceBatch(erpSchoolId, dateFrom, dateTo);
}

export default {
  attendanceSyncService,
  syncAttendanceRealTime,
  markAttendance,
  getAttendanceReport,
  getStudentAttendance,
  syncAttendanceBatch,
};