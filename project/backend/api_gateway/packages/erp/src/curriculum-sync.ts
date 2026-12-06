import { CronJob } from 'cron';
import { logger } from '@future-os/shared/logger';
import { ERPClient, createERPClientCredentialsClient } from './client';
import { SchoolMapping, Curriculum } from '@future-os/db/mongo';
import { getCurriculum } from './service';

interface CurriculumSyncResult {
  success: boolean;
  boardsProcessed: number;
  subjectsUpdated: number;
  chaptersCreated: number;
  topicsCreated: number;
  errors: string[];
  durationMs: number;
}

interface CurriculumData {
  board: string;
  medium: string;
  class: string;
  subject: string;
  chapters: Array<{
    chapterId: string;
    chapterName: string;
    chapterNumber: number;
    topics: Array<{
      topicId: string;
      topicName: string;
      topicNumber: number;
      learningObjectives: string[];
      weightage: number;
      difficulty: 'EASY' | 'MEDIUM' | 'HARD';
      estimatedHours: number;
    }>;
  }>;
}

/**
 * Curriculum Sync Scheduler
 * Runs daily to sync curriculum from ERP to BRTS local cache
 */
export class CurriculumSyncScheduler {
  private job: CronJob | null = null;
  private isRunning = false;

  /**
   * Start the daily curriculum sync scheduler
   * Runs at 2:00 AM IST daily (configurable via env)
   */
  start(): void {
    const cronExpression = process.env.CURRICULUM_SYNC_CRON || '0 2 * * *'; // 2:00 AM daily
    const timezone = process.env.CURRICULUM_SYNC_TIMEZONE || 'Asia/Kolkata';

    this.job = new CronJob(
      cronExpression,
      async () => {
        await this.runSync();
      },
      null,
      true,
      timezone
    );

    logger.info({ cronExpression, timezone }, 'Curriculum sync scheduler started');
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (this.job) {
      this.job.stop();
      this.job = null;
      logger.info('Curriculum sync scheduler stopped');
    }
  }

  /**
   * Run curriculum sync for all active premium schools
   */
  async runSync(): Promise<{
    totalSchools: number;
    successful: number;
    failed: number;
    results: Array<{ schoolId: string; result: CurriculumSyncResult }>;
  }> {
    if (this.isRunning) {
      logger.warn('Curriculum sync already running, skipping');
      return { totalSchools: 0, successful: 0, failed: 0, results: [] };
    }

    this.isRunning = true;
    const startTime = Date.now();

    try {
      // Get all active premium schools
      const schools = await SchoolMapping.find({
        isPremium: true,
        syncStatus: 'ACTIVE',
        deletedAt: null,
      });

      logger.info({ schoolCount: schools.length }, 'Starting curriculum sync for schools');

      const results = [];
      let successful = 0;
      let failed = 0;

      // Process schools in batches to avoid overwhelming ERP
      const batchSize = 5;
      for (let i = 0; i < schools.length; i += batchSize) {
        const batch = schools.slice(i, i + batchSize);

        const batchPromises = batch.map(async (school) => {
          try {
            const result = await this.syncSchoolCurriculum(school.erpSchoolId);
            if (result.success) {
              successful++;
            } else {
              failed++;
            }
            return { schoolId: school.erpSchoolId, result };
          } catch (error) {
            failed++;
            logger.error({ err: error, schoolId: school.erpSchoolId }, 'School sync failed');
            return { schoolId: school.erpSchoolId, result: { success: false, errors: [error instanceof Error ? error.message : 'Unknown error'] } as any };
          }
        });

        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);

        // Small delay between batches to be nice to ERP
        if (i + batchSize < schools.length) {
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }

      const duration = Date.now() - startTime;
      logger.info({
        totalSchools: schools.length,
        successful,
        failed,
        durationMs: duration
      }, 'Curriculum sync completed');

      return {
        totalSchools: schools.length,
        successful,
        failed,
        results,
      };

    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Sync curriculum for a single school
   */
  async syncSchoolCurriculum(erpSchoolId: string): Promise<CurriculumSyncResult> {
    const startTime = Date.now();
    const errors: string[] = [];
    let boardsProcessed = 0;
    let subjectsUpdated = 0;
    let chaptersCreated = 0;
    let topicsCreated = 0;

    try {
      const schoolMapping = await SchoolMapping.findOne({ erpSchoolId, deletedAt: null });
      if (!schoolMapping) {
        throw new Error(`School mapping not found for ${erpSchoolId}`);
      }

      const client = await (await import('./client')).createERPClientCredentialsClient();

      // Get school's board and medium from mapping
      const board = schoolMapping.board;
      const medium = schoolMapping.medium;

      if (!board || !medium) {
        throw new Error(`School ${erpSchoolId} missing board or medium`);
      }

      // Get all classes for this school from ERP
      // In production, this would be a paginated API call
      const classes = await this.getSchoolClasses(client, erpSchoolId);

      for (const className of classes) {
        try {
          // Get subjects for this class
          const subjects = await this.getClassSubjects(client, erpSchoolId, className);

          for (const subject of subjects) {
            try {
              const curriculumData = await this.fetchCurriculumFromERP(
                client,
                erpSchoolId,
                board,
                medium,
                className,
                subject
              );

              if (curriculumData) {
                const saved = await this.saveCurriculumToCache(erpSchoolId, curriculumData);
                subjectsUpdated++;
                chaptersCreated += saved.chaptersCreated;
                topicsCreated += saved.topicsCreated;
              }
              subjectsUpdated++;
            } catch (subjectError) {
              errors.push(`Subject ${subject} in class ${className}: ${subjectError instanceof Error ? subjectError.message : 'Unknown error'}`);
            }
          }
        } catch (classError) {
          errors.push(`Class ${className}: ${classError instanceof Error ? classError.message : 'Unknown error'}`);
        }
      }

      boardsProcessed = 1; // Single board per school typically

      // Update school mapping last sync time
      await SchoolMapping.findOneAndUpdate(
        { erpSchoolId },
        {
          lastSyncAt: new Date(),
          syncStatus: errors.length > 0 ? 'PARTIAL_FAILED' : 'ACTIVE'
        }
      );

      return {
        success: errors.length === 0,
        boardsProcessed,
        subjectsUpdated,
        chaptersCreated,
        topicsCreated,
        errors,
        durationMs: Date.now() - startTime,
      };

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      logger.error({ err: error, erpSchoolId }, 'School curriculum sync failed');

      // Update school mapping with error status
      await SchoolMapping.findOneAndUpdate(
        { erpSchoolId },
        { syncStatus: 'ERROR' }
      );

      return {
        success: false,
        boardsProcessed,
        subjectsUpdated,
        chaptersCreated,
        topicsCreated,
        errors: [...errors, errorMsg],
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Get all classes for a school from ERP
   */
  private async getSchoolClasses(client: any, erpSchoolId: string): Promise<string[]> {
    try {
      const response = await client.getSchoolStudents(erpSchoolId);
      if (!response.success || !response.data) {
        return ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']; // Default fallback
      }

      // Extract unique classes from student data
      const classes = new Set<string>();
      response.data.forEach((student: any) => {
        if (student.className) {
          classes.add(student.className);
        }
      });

      return Array.from(classes).sort((a, b) => {
        const numA = parseInt(a) || 0;
        const numB = parseInt(b) || 0;
        return numA - numB;
      });
    } catch (error) {
      logger.warn({ err: error, erpSchoolId }, 'Failed to get school classes, using defaults');
      return ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
    }
  }

  /**
   * Get subjects for a class from ERP
   */
  private async getClassSubjects(client: any, erpSchoolId: string, className: string): Promise<string[]> {
    try {
      // Try to get curriculum from ERP to extract subjects
      const curriculumResponse = await client.getSchoolCurriculum('CBSE', 'english', className, 'MATHEMATICS');
      if (curriculumResponse.success && curriculumResponse.data) {
        // Extract unique subjects from curriculum data
        const subjects = new Set<string>();
        if (curriculumResponse.data.subjects) {
          curriculumResponse.data.subjects.forEach((s: any) => subjects.add(s.subjectName));
        }
        return Array.from(subjects);
      }
    } catch (error) {
      logger.warn({ err: error }, 'Failed to get class subjects from ERP');
    }

    // Default subjects based on class
    const classNum = parseInt(className) || 1;
    if (classNum <= 5) {
      return ['MATHEMATICS', 'ENGLISH', 'HINDI', 'EVS'];
    } else if (classNum <= 8) {
      return ['MATHEMATICS', 'ENGLISH', 'HINDI', 'SCIENCE', 'SOCIAL_SCIENCE', 'SANSKRIT'];
    } else if (classNum <= 10) {
      return ['MATHEMATICS', 'ENGLISH', 'HINDI', 'SCIENCE', 'SOCIAL_SCIENCE', 'SANSKRIT', 'COMPUTER'];
    } else {
      return ['PHYSICS', 'CHEMISTRY', 'BIOLOGY', 'MATHEMATICS', 'ENGLISH', 'COMPUTER_SCIENCE', 'ECONOMICS', 'ACCOUNTANCY', 'BUSINESS_STUDIES'];
    }
  }

  /**
   * Fetch curriculum data from ERP for a specific subject
   */
  private async fetchCurriculumFromERP(
    client: any,
    erpSchoolId: string,
    board: string,
    medium: string,
    className: string,
    subject: string
  ): Promise<CurriculumData | null> {
    try {
      const response = await client.getSchoolCurriculum(board, medium, className, subject);
      if (!response.success || !response.data) {
        logger.warn({ erpSchoolId, board, medium, className, subject }, 'No curriculum data from ERP');
        return null;
      }

      // Transform ERP curriculum data to our format
      return this.transformERPCurriculum(response.data, board, medium, className, subject);
    } catch (error) {
      logger.warn({ err: error, erpSchoolId, subject }, 'Failed to fetch curriculum from ERP');
      return null;
    }
  }

  /**
   * Transform ERP curriculum data to our internal format
   */
  private transformERPCurriculum(erpData: any, board: string, medium: string, className: string, subject: string): CurriculumData {
    const chapters = (erpData.chapters || []).map((chapter: any, index: number) => ({
      chapterId: chapter.chapterId || `ch_${index + 1}`,
      chapterName: chapter.chapterName || chapter.name || `Chapter ${index + 1}`,
      chapterNumber: chapter.chapterNumber || index + 1,
      topics: (chapter.topics || []).map((topic: any, topicIndex: number) => ({
        topicId: topic.topicId || `topic_${topicIndex + 1}`,
        topicName: topic.topicName || topic.name || `Topic ${topicIndex + 1}`,
        topicNumber: topic.topicNumber || topicIndex + 1,
        learningObjectives: topic.learningObjectives || topic.objectives || [],
        weightage: topic.weightage || topic.marks || 10,
        difficulty: topic.difficulty || 'MEDIUM',
        estimatedHours: topic.estimatedHours || topic.duration || 1,
      })),
    }));

    return {
      board,
      medium,
      class: className,
      subject,
      chapters,
    };
  }

  /**
   * Save curriculum to local MongoDB cache
   */
  private async saveCurriculumToCache(erpSchoolId: string, curriculumData: CurriculumData): Promise<{ chaptersCreated: number; topicsCreated: number }> {
    const { Curriculum } = await import('@future-os/db/mongo');

    let chaptersCreated = 0;
    let topicsCreated = 0;

    try {
      // Upsert curriculum document
      const result = await Curriculum.findOneAndUpdate(
        {
          erpSchoolId,
          board: curriculumData.board,
          medium: curriculumData.medium,
          class: curriculumData.class,
          subject: curriculumData.subject,
        },
        {
          $set: {
            erpSchoolId: curriculumData.erpSchoolId || erpSchoolId,
            board: curriculumData.board,
            medium: curriculumData.medium,
            class: curriculumData.class,
            subject: curriculumData.subject,
            chapters: curriculumData.chapters,
            updatedAt: new Date(),
          },
          $setOnInsert: {
            createdAt: new Date(),
          },
        },
        { upsert: true, new: true }
      );

      chaptersCreated = curriculumData.chapters.length;
      topicsCreated = curriculumData.chapters.reduce((sum, ch) => sum + ch.topics.length, 0);

      return { chaptersCreated, topicsCreated };
    } catch (error) {
      logger.error({ err: error }, 'Failed to save curriculum to cache');
      return { chaptersCreated: 0, topicsCreated: 0 };
    }
  }

  /**
   * Trigger manual sync for a specific school (API endpoint)
   */
  async triggerManualSync(erpSchoolId: string): Promise<CurriculumSyncResult> {
    logger.info({ erpSchoolId }, 'Manual curriculum sync triggered');
    return this.syncSchoolCurriculum(erpSchoolId);
  }

  /**
   * Get sync status for a school
   */
  async getSyncStatus(erpSchoolId: string): Promise<{
    lastSyncAt: Date | null;
    syncStatus: string;
    isPremium: boolean;
    premiumExpiresAt: Date | null;
  } | null> {
    const school = await SchoolMapping.findOne({ erpSchoolId, deletedAt: null });
    if (!school) return null;

    return {
      lastSyncAt: school.lastSyncAt || null,
      syncStatus: school.syncStatus,
      isPremium: school.isPremium,
      premiumExpiresAt: school.premiumExpiresAt || null,
    };
  }
}

// Singleton instance
export const curriculumSyncScheduler = new CurriculumSyncScheduler();

// Export convenience function
export async function runCurriculumSync(): Promise<void> {
  await curriculumSyncScheduler.runSync();
}

export async function triggerManualCurriculumSync(erpSchoolId: string): Promise<any> {
  return curriculumSyncScheduler.triggerManualSync(erpSchoolId);
}