import { logger } from '@future-os/shared/logger';
import { ERPClient, createERPClientCredentialsClient } from './client';
import { SchoolMapping, TimetableSync } from '@future-os/db/mongo';

interface TimetableEntry {
  periodId: string;
  dayOfWeek: number; // 0=Sunday, 1=Monday, ..., 6=Saturday
  periodNumber: number;
  startTime: string; // HH:mm format
  endTime: string; // HH:mm format
  subjectId: string;
  subjectName: string;
  teacherId: string; // ERP teacher ID
  teacherName: string;
  classroomId?: string;
  classroomName?: string;
  sectionId: string;
  className: string;
  sectionName: string;
  isRecurring: boolean;
  effectiveFrom: Date;
  effectiveTo?: Date;
  timetableVersion: number;
}

interface TeacherTimetable {
  teacherId: string; // ERP teacher ID
  teacherName: string;
  erpSchoolId: string;
  entries: TimetableEntry[];
  timetableVersion: number;
  lastUpdated: Date;
  effectiveFrom: Date;
  effectiveTo?: Date;
}

interface SectionTimetable {
  sectionId: string;
  className: string;
  sectionName: string;
  erpSchoolId: string;
  entries: TimetableEntry[];
  timetableVersion: number;
  lastUpdated: Date;
  effectiveFrom: Date;
  effectiveTo?: Date;
}

interface SyncResult {
  success: boolean;
  recordsProcessed: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsFailed: number;
  errors: string[];
  durationMs: number;
}

/**
 * Teacher Timetable Sync Service
 * Syncs teacher and section timetables from ERP to BRTS
 */
export class TimetableSyncService {
  private syncJob: any = null;
  private isSyncing = false;

  /**
   * Start timetable sync scheduler
   * Runs daily at 4:00 AM
   */
  startScheduler(): void {
    const cronExpression = process.env.TIMETABLE_SYNC_CRON || '0 4 * * *'; // 4:00 AM daily
    const timezone = process.env.TIMETABLE_SYNC_TIMEZONE || 'Asia/Kolkata';

    const CronJob = require('cron').CronJob;
    this.syncJob = new (require('cron').CronJob)(
      cronExpression,
      async () => {
        await this.syncTimetablesForAllSchools();
      },
      null,
      true,
      timezone
    );

    logger.info({ cronExpression, timezone }, 'Timetable sync scheduler started');
  }

  /**
   * Stop the scheduler
   */
  stopScheduler(): void {
    if (this.syncJob) {
      this.syncJob.stop();
      this.syncJob = null;
      logger.info('Timetable sync scheduler stopped');
    }
  }

  /**
   * Sync timetables for all active premium schools
   */
  async syncTimetablesForAllSchools(): Promise<{
    totalSchools: number;
    successful: number;
    failed: number;
    results: Array<{ schoolId: string; result: SyncResult }>;
  }> {
    if (this.isSyncing) {
      logger.warn('Timetable sync already running, skipping');
      return { totalSchools: 0, successful: 0, failed: 0, results: [] };
    }

    this.isSyncing = true;
    const startTime = Date.now();

    try {
      const schools = await SchoolMapping.find({
        isPremium: true,
        syncStatus: 'ACTIVE',
        deletedAt: null,
      });

      logger.info({ schoolCount: schools.length }, 'Starting timetable sync for schools');

      const results = [];
      let successful = 0;
      let failed = 0;

      const batchSize = 5;
      for (let i = 0; i < schools.length; i += batchSize) {
        const batch = schools.slice(i, i + batchSize);

        const batchPromises = batch.map(async (school) => {
          try {
            const result = await this.syncSchoolTimetables(school.erpSchoolId);
            if (result.success) successful++;
            else failed++;
            return { schoolId: school.erpSchoolId, result };
          } catch (error) {
            failed++;
            logger.error({ err: error, schoolId: school.erpSchoolId }, 'School timetable sync failed');
            return { schoolId: school.erpSchoolId, result: { success: false, errors: [error instanceof Error ? error.message : 'Unknown error'] } as any };
          }
        });

        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);

        if (i + batchSize < schools.length) {
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }

      logger.info({
        totalSchools: schools.length,
        successful,
        failed,
        durationMs: Date.now() - startTime
      }, 'Timetable sync completed');

      return {
        totalSchools: schools.length,
        successful,
        failed,
        results,
      };

    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Sync timetables for a single school
   */
  async syncSchoolTimetables(erpSchoolId: string): Promise<SyncResult> {
    const startTime = Date.now();
    const errors: string[] = [];
    let recordsProcessed = 0;
    let recordsCreated = 0;
    let recordsUpdated = 0;
    let recordsFailed = 0;

    try {
      const schoolMapping = await SchoolMapping.findOne({ erpSchoolId, deletedAt: null });
      if (!schoolMapping) {
        throw new Error(`School mapping not found for ${erpSchoolId}`);
      }

      const client = await (await import('./client')).createERPClientCredentialsClient();

      // Fetch teacher timetables
      const teacherTimetableResponse = await client.getTeacherTimetables({
        schoolId: erpSchoolId,
      });

      if (teacherTimetableResponse.success && teacherTimetableResponse.data?.timetables) {
        for (const teacherTimetable of teacherTimetableResponse.data.timetables) {
          recordsProcessed++;
          try {
            await this.saveTeacherTimetable(teacherTimetable, erpSchoolId);
            recordsCreated++;
          } catch (error) {
            recordsFailed++;
            errors.push(`Teacher ${teacherTimetable.teacherId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
          }
        }
      }

      // Fetch section timetables
      const sectionTimetableResponse = await client.getSectionTimetables({
        schoolId: erpSchoolId,
      });

      if (sectionTimetableResponse.success && sectionTimetableResponse.data?.timetables) {
        for (const sectionTimetable of sectionTimetableResponse.data.timetables) {
          recordsProcessed++;
          try {
            await this.saveSectionTimetable(sectionTimetable, erpSchoolId);
            recordsCreated++;
          } catch (error) {
            recordsFailed++;
            errors.push(`Section ${sectionTimetable.sectionId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
          }
        }
      }

      // Update school last sync time
      await SchoolMapping.findOneAndUpdate(
        { erpSchoolId },
        { lastTimetableSyncAt: new Date() }
      );

      return {
        success: recordsFailed === 0,
        recordsProcessed,
        recordsCreated,
        recordsUpdated,
        recordsFailed,
        errors,
        durationMs: Date.now() - startTime,
      };

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      logger.error({ err: error, erpSchoolId }, 'School timetable sync failed');
      return {
        success: false,
        recordsProcessed,
        recordsCreated,
        recordsUpdated,
        recordsFailed,
        errors: [errorMsg],
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Save teacher timetable to local cache
   */
  private async saveTeacherTimetable(teacherTimetable: any, erpSchoolId: string): Promise<void> {
    const { TimetableSync } = await import('@future-os/db/mongo');

    await TimetableSync.findOneAndUpdate(
      {
        teacherId: teacherTimetable.teacherId,
        erpSchoolId,
        deletedAt: null
      },
      {
        $set: {
          teacherId: teacherTimetable.teacherId,
          teacherName: teacherTimetable.teacherName,
          erpSchoolId,
          entries: teacherTimetable.entries?.map((entry: any) => ({
            periodId: entry.periodId,
            dayOfWeek: entry.dayOfWeek,
            periodNumber: entry.periodNumber,
            startTime: entry.startTime,
            endTime: entry.endTime,
            subjectId: entry.subjectId,
            subjectName: entry.subjectName,
            teacherId: entry.teacherId,
            teacherName: entry.teacherName,
            classroomId: entry.classroomId,
            classroomName: entry.classroomName,
            sectionId: entry.sectionId,
            className: entry.className,
            sectionName: entry.sectionName,
            isRecurring: entry.isRecurring !== false,
            effectiveFrom: new Date(entry.effectiveFrom),
            effectiveTo: entry.effectiveTo ? new Date(entry.effectiveTo) : undefined,
            timetableVersion: teacherTimetable.timetableVersion || 1,
          })) || [],
          timetableVersion: teacherTimetable.timetableVersion || 1,
          lastUpdated: new Date(),
          effectiveFrom: new Date(teacherTimetable.effectiveFrom),
          effectiveTo: teacherTimetable.effectiveTo ? new Date(teacherTimetable.effectiveTo) : undefined,
        },
        { upsert: true, new: true }
      );
  }

  /**
   * Save section timetable to local cache
   */
  private async saveSectionTimetable(sectionTimetable: any, erpSchoolId: string): Promise<void> {
    const { TimetableSync } = await import('@future-os/db/mongo');

    await TimetableSync.findOneAndUpdate(
      {
        sectionId: sectionTimetable.sectionId,
        erpSchoolId,
        deletedAt: null
      },
      {
        $set: {
          sectionId: sectionTimetable.sectionId,
          className: sectionTimetable.className,
          sectionName: sectionTimetable.sectionName,
          erpSchoolId,
          entries: sectionTimetable.entries?.map((entry: any) => ({
            periodId: entry.periodId,
            dayOfWeek: entry.dayOfWeek,
            periodNumber: entry.periodNumber,
            startTime: entry.startTime,
            endTime: entry.endTime,
            subjectId: entry.subjectId,
            subjectName: entry.subjectName,
            teacherId: entry.teacherId,
            teacherName: entry.teacherName,
            classroomId: entry.classroomId,
            classroomName: entry.classroomName,
            sectionId: entry.sectionId,
            className: entry.className,
            sectionName: entry.sectionName,
            isRecurring: entry.isRecurring !== false,
            effectiveFrom: new Date(entry.effectiveFrom),
            effectiveTo: entry.effectiveTo ? new Date(entry.effectiveTo) : undefined,
            timetableVersion: sectionTimetable.timetableVersion || 1,
          })) || [],
          timetableVersion: sectionTimetable.timetableVersion || 1,
          lastUpdated: new Date(),
          effectiveFrom: new Date(sectionTimetable.effectiveFrom),
          effectiveTo: sectionTimetable.effectiveTo ? new Date(sectionTimetable.effectiveTo) : undefined,
        },
        { upsert: true, new: true }
      );
    }

  /**
   * Get teacher timetable from local cache
   */
  async getTeacherTimetable(teacherId: string, erpSchoolId: string): Promise<any | null> {
    const { TimetableSync } = await import('@future-os/db/mongo');

    return TimetableSync.findOne({
      teacherId,
      erpSchoolId,
      deletedAt: null,
    }).lean();
  }

  /**
   * Get section timetable from local cache
   */
  async getSectionTimetable(sectionId: string, erpSchoolId: string): Promise<any | null> {
    const { TimetableSync } = await import('@future-os/db/mongo');

    return TimetableSync.findOne({
      sectionId,
      erpSchoolId,
      deletedAt: null,
    }).lean();
  }

  /**
   * Get teacher's daily schedule
   */
  async getTeacherDailySchedule(teacherId: string, erpSchoolId: string, dayOfWeek: number): Promise<any[]> {
    const { TimetableSync } = await import('@future-os/db/mongo');

    const timetable = await TimetableSync.findOne({
      teacherId,
      erpSchoolId,
      deletedAt: null,
    }).lean();

    if (!timetable) return [];

    return timetable.entries
      .filter(entry => entry.dayOfWeek === dayOfWeek)
      .sort((a, b) => a.periodNumber - b.periodNumber);
  }

  /**
   * Get section's daily schedule
   */
  async getSectionDailySchedule(sectionId: string, erpSchoolId: string, dayOfWeek: number): Promise<any[]> {
    const { TimetableSync } = await import('@future-os/db/mongo');

    const timetable = await TimetableSync.findOne({
      sectionId,
      erpSchoolId,
      deletedAt: null,
    }).lean();

    if (!timetable) return [];

    return timetable.entries
      .filter(entry => entry.dayOfWeek === dayOfWeek)
      .sort((a, b) => a.periodNumber - b.periodNumber);
  }

  /**
   * Get teacher's weekly schedule
   */
  async getTeacherWeeklySchedule(teacherId: string, erpSchoolId: string): Promise<any> {
    const { TimetableSync } = await import('@future-os/db/mongo');

    const timetable = await TimetableSync.findOne({
      teacherId,
      erpSchoolId,
      deletedAt: null,
    }).lean();

    if (!timetable) return { entries: [], version: 0 };

    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const schedule: any = {};

    for (let day = 0; day < 7; day++) {
      const dayEntries = timetable.entries
        .filter(e => e.dayOfWeek === day)
        .sort((a, b) => a.periodNumber - b.periodNumber);

      if (dayEntries.length > 0) {
        schedule[days[day]] = dayEntries;
      }
    }

    return {
      teacherId: timetable.teacherId,
      teacherName: timetable.teacherName,
      version: timetable.timetableVersion,
      lastUpdated: timetable.lastUpdated,
      schedule,
    };
  }

  /**
   * Get section's weekly schedule
   */
  async getSectionWeeklySchedule(sectionId: string, erpSchoolId: string): Promise<any> {
    const { TimetableSync } = await import('@future-os/db/mongo');

    const timetable = await TimetableSync.findOne({
      sectionId,
      erpSchoolId,
      deletedAt: null,
    }).lean();

    if (!timetable) return { entries: [], version: 0 };

    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const schedule: any = {};

    for (let day = 0; day < 7; day++) {
      const dayEntries = timetable.entries
        .filter(e => e.dayOfWeek === day)
        .sort((a, b) => a.periodNumber - b.periodNumber);

      if (dayEntries.length > 0) {
        schedule[days[day]] = dayEntries;
      }
    }

    return {
      sectionId: timetable.sectionId,
      className: timetable.className,
      sectionName: timetable.sectionName,
      version: timetable.timetableVersion,
      lastUpdated: timetable.lastUpdated,
      schedule,
    };
  }

  /**
   * Manual trigger for timetable sync
   */
  async triggerManualSync(erpSchoolId: string): Promise<any> {
    logger.info({ erpSchoolId }, 'Manual timetable sync triggered');
    return this.syncSchoolTimetables(erpSchoolId);
  }

  /**
   * Get sync status for a school
   */
  async getSyncStatus(erpSchoolId: string): Promise<{
    lastSyncAt: Date | null;
    teacherTimetablesCount: number;
    sectionTimetablesCount: number;
    lastSyncedVersion: number;
  }> {
    const schoolMapping = await SchoolMapping.findOne({ erpSchoolId, deletedAt: null });
    if (!schoolMapping) {
      throw new Error('School mapping not found');
    }

    const { TimetableSync } = await import('@future-os/db/mongo');

    const [teacherCount, sectionCount, latestTimetable] = await Promise.all([
      (await import('@future-os/db/mongo')).TimetableSync.countDocuments({
        erpSchoolId,
        teacherId: { $exists: true },
        deletedAt: null
      }),
      (await import('@future-os/db/mongo')).TimetableSync.countDocuments({
        sectionId: { $exists: true },
        erpSchoolId,
        deletedAt: null
      }),
      (await import('@future-os/db/mongo')).TimetableSync.findOne({
        erpSchoolId,
        deletedAt: null
      }).sort({ lastUpdated: -1 }).lean(),
    ]);

    return {
      teacherTimetablesCount: teacherCount,
      sectionTimetablesCount: sectionCount,
      lastSyncedVersion: latestTimetable?.timetableVersion || 0,
      lastSyncAt: latestTimetable?.lastUpdated || null,
    };
  }
}

// Singleton instance
export const timetableSyncService = new TimetableSyncService();

// Convenience functions
export async function syncTimetablesForAllSchools() {
  return timetableSyncService.syncTimetablesForAllSchools();
}

export async function triggerManualTimetableSync(erpSchoolId: string) {
  return timetableSyncService.triggerManualSync(erpSchoolId);
}

export async function getTeacherTimetable(teacherId: string, erpSchoolId: string) {
  return timetableSyncService.getTeacherTimetable(teacherId, erpSchoolId);
}

export async function getSectionTimetable(sectionId: string, erpSchoolId: string) {
  return timetableSyncService.getSectionTimetable(sectionId, erpSchoolId);
}

export async function getTeacherDailySchedule(teacherId: string, erpSchoolId: string, dayOfWeek: number) {
  return timetableSyncService.getTeacherDailySchedule(teacherId, erpSchoolId, dayOfWeek);
}

export async function getSectionDailySchedule(sectionId: string, erpSchoolId: string, dayOfWeek: number) {
  return timetableSyncService.getSectionDailySchedule(sectionId, erpSchoolId, dayOfWeek);
}

export async function getTeacherWeeklySchedule(teacherId: string, erpSchoolId: string) {
  return timetableSyncService.getTeacherWeeklySchedule(teacherId, erpSchoolId);
}

export async function getSectionWeeklySchedule(sectionId: string, erpSchoolId: string) {
  return timetableSyncService.getSectionWeeklySchedule(sectionId, erpSchoolId);
}

export async function triggerManualTimetableSync(erpSchoolId: string) {
  return timetableSyncService.triggerManualSync(erpSchoolId);
}

export async function getTimetableSyncStatus(erpSchoolId: string) {
  return timetableSyncService.getSyncStatus(erpSchoolId);
}

export default {
  timetableSyncService,
  syncTimetablesForAllSchools,
  triggerManualTimetableSync,
  getTeacherTimetable,
  getSectionTimetable,
  getTeacherDailySchedule,
  getSectionDailySchedule,
  getTeacherWeeklySchedule,
  getSectionWeeklySchedule,
  triggerManualTimetableSync,
  getTimetableSyncStatus,
};