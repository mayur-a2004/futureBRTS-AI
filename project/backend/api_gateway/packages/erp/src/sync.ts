import { logger } from '@future-os/shared/logger';
import { ERPClient, createERPClientCredentialsClient } from './client';
import { prisma } from '@future-os/db/postgres';
import { MongoUser, SchoolMapping, ERPOutboxEvent, ERPSyncLog, ClassTestSubmission, HomeworkAICheck, AttendanceSync } from '@future-os/db/mongo';
import { encrypt, decrypt } from '@future-os/shared/encryption';
import crypto from 'crypto';

const HMAC_SECRET = process.env.ERP_HMAC_SECRET || 'dev-hmac-secret-change-in-production';

/**
 * Sync curriculum from ERP to local database
 */
export async function syncCurriculum(erpSchoolId: string): Promise<{
  success: boolean;
  recordsProcessed: number;
  recordsFailed: number;
}> {
  const startTime = Date.now();
  let recordsProcessed = 0;
  let recordsFailed = 0;

  try {
    const client = await createERPClientCredentialsClient();
    const schoolMapping = await SchoolMapping.findOne({ erpSchoolId, deletedAt: null });

    if (!schoolMapping) {
      throw new Error(`School mapping not found for ERP school ID: ${erpSchoolId}`);
    }

    // Fetch curriculum from ERP
    // This would need to be paginated in production
    const curriculumResponse = await client.getSchoolCurriculum(
      schoolMapping.board,
      schoolMapping.medium,
      '10', // default class
      'MATHEMATICS' // default subject
    );

    if (!curriculumResponse.success || !curriculumResponse.data) {
      throw new Error('Failed to fetch curriculum from ERP');
    }

    // Process curriculum data
    // Store in local database for offline access
    // This would update MongoDB collections for chapters, topics, learning objectives

    recordsProcessed = curriculumResponse.data.chapters?.length || 0;

    // Log sync
    await ERPSyncLog.create({
      prismaId: crypto.randomUUID(),
      schoolId: schoolMapping.brtsSchoolId,
      syncType: 'CURRICULUM',
      status: 'SUCCESS',
      recordsProcessed,
      recordsFailed,
      startedAt: new Date(startTime),
      completedAt: new Date(),
    });

    // Update school mapping
    await SchoolMapping.findOneAndUpdate(
      { erpSchoolId },
      { lastSyncAt: new Date(), syncStatus: 'ACTIVE' }
    );

    logger.info({ erpSchoolId, recordsProcessed, duration: Date.now() - startTime }, 'Curriculum sync completed');

    return { success: true, recordsProcessed, recordsFailed };
  } catch (error) {
    recordsFailed = 1;

    await ERPSyncLog.create({
      prismaId: crypto.randomUUID(),
      schoolId: erpSchoolId,
      syncType: 'CURRICULUM',
      status: 'FAILED',
      recordsProcessed,
      recordsFailed,
      errorDetails: { message: error instanceof Error ? error.message : 'Unknown error' },
      startedAt: new Date(startTime),
      completedAt: new Date(),
    });

    await SchoolMapping.findOneAndUpdate(
      { erpSchoolId },
      { syncStatus: 'ERROR' }
    );

    logger.error({ err: error, erpSchoolId }, 'Curriculum sync failed');

    return { success: false, recordsProcessed, recordsFailed };
  }
}

/**
 * Get curriculum from local cache
 */
export async function getCurriculum(board: string, medium: string, class_: string, subject: string): Promise<any> {
  // This would query local MongoDB cache
  // For now, return mock data
  return {
    board,
    medium,
    class: class_,
    subject,
    chapters: [
      { id: 'ch1', name: 'Chapter 1', topics: ['Topic 1', 'Topic 2'] },
      { id: 'ch2', name: 'Chapter 2', topics: ['Topic 3', 'Topic 4'] },
    ],
  };
}

/**
 * Queue outbound event to ERP
 */
export async function queueOutboxEvent(event: {
  eventType: 'LINK' | 'RESULT' | 'USAGE';
  payload: any;
  idempotencyKey: string;
}): Promise<void> {
  const hmacPayload = `${event.idempotencyKey}:${JSON.stringify(event.payload)}:${Date.now()}`;
  const signature = crypto
    .createHmac('sha256', HMAC_SECRET)
    .update(hmacPayload)
    .digest('hex');

  await ERPOutboxEvent.create({
    prismaId: crypto.randomUUID(),
    eventType: event.eventType,
    payload: event.payload,
    idempotencyKey: event.idempotencyKey,
    signature,
    timestamp: new Date(),
    status: 'PENDING',
    attempts: 0,
    nextRetryAt: new Date(),
    errorLog: [],
  });
}

/**
 * Process outbox events
 */
export async function processOutbox(limit: number = 100): Promise<{
  processed: number;
  succeeded: number;
  failed: number;
}> {
  const events = await ERPOutboxEvent.find({
    status: { $in: ['PENDING', 'FAILED'] },
    nextRetryAt: { $lte: new Date() },
    deletedAt: null,
  })
    .sort({ nextRetryAt: 1 })
    .limit(limit);

  let processed = 0;
  let succeeded = 0;
  let failed = 0;

  const client = await createERPClientCredentialsClient();

  for (const event of events) {
    processed++;

    try {
      // Verify signature
      const expectedSignature = crypto
        .createHmac('sha256', HMAC_SECRET)
        .update(`${event.idempotencyKey}:${JSON.stringify(event.payload)}:${event.timestamp.getTime()}`)
        .digest('hex');

      if (event.signature !== expectedSignature) {
        throw new Error('Invalid signature');
      }

      // Send to ERP based on event type
      let response;
      switch (event.eventType) {
        case 'LINK':
          response = await client.client.post('/api/v1/erp/link', event.payload, {
            headers: { Authorization: `Bearer ${await client.getClientCredentialsToken()}` },
          });
          break;
        case 'RESULT':
          response = await client.client.post('/api/v1/erp/results', event.payload, {
            headers: { Authorization: `Bearer ${await client.getClientCredentialsToken()}` },
          });
          break;
        case 'USAGE':
          response = await client.client.post('/api/v1/erp/usage', event.payload, {
            headers: { Authorization: `Bearer ${await client.getClientCredentialsToken()}` },
          });
          break;
      }

      if (response.status >= 200 && response.status < 300) {
        event.status = 'ACKNOWLEDGED';
        event.ackReceivedAt = new Date();
        succeeded++;
      } else {
        throw new Error(`ERP returned ${response.status}`);
      }
    } catch (error) {
      event.attempts++;
      event.errorLog.push(`${new Date().toISOString()}: ${error instanceof Error ? error.message : 'Unknown error'}`);

      // Exponential backoff: 1min, 5min, 30min, 2h, 6h, 24h (x3)
      const backoffMinutes = [1, 5, 30, 120, 360, 1440, 1440, 1440];
      const backoff = backoffMinutes[Math.min(event.attempts, backoffMinutes.length - 1)];

      event.nextRetryAt = new Date(Date.now() + backoff * 60 * 1000);

      if (event.attempts >= backoffMinutes.length) {
        event.status = 'DEAD_LETTER';
      } else {
        event.status = 'FAILED';
      }

      failed++;
    }

    await event.save();
  }

  return { processed, succeeded, failed };
}

/**
 * Sync class test results to ERP
 */
export async function syncClassTestResults(testId: string): Promise<void> {
  const submissions = await ClassTestSubmission.find({
    testId,
    syncedToERP: false,
    deletedAt: null
  });

  for (const submission of submissions) {
    try {
      await queueOutboxEvent({
        eventType: 'RESULT',
        payload: {
          type: 'CLASS_TEST',
          testId,
          studentId: submission.permanentBrtsId,
          erpStudentId: submission.erpStudentId,
          erpSectionId: submission.erpSectionId,
          setCode: submission.setCode,
          score: submission.score,
          percentage: submission.percentage,
          rank: submission.rank,
          submittedAt: submission.submittedAt.toISOString(),
        },
        idempotencyKey: `class_test_${testId}_${submission.permanentBrtsId}`,
      });

      submission.syncedToERP = true;
      submission.erpSyncAt = new Date();
      await submission.save();
    } catch (error) {
      logger.error({ err: error, testId, submissionId: submission._id }, 'Failed to queue class test result');
    }
  }
}

/**
 * Sync homework AI check results to ERP
 */
export async function syncHomeworkAICheck(checkId: string): Promise<void> {
  const check = await HomeworkAICheck.findById(checkId);
  if (!check || check.syncedToERP) return;

  try {
    await queueOutboxEvent({
      eventType: 'RESULT',
      payload: {
        type: 'HOMEWORK_AI_CHECK',
        assignmentId: check.assignmentId,
        submissionId: check.submissionId,
        studentId: check.permanentBrtsId,
        erpStudentId: check.erpStudentId,
        aiScore: check.aiScore,
        maxMarks: check.maxMarks,
        aiFeedbackSummary: check.aiFeedbackSummary,
        breakdown: check.breakdown,
        aiConfidenceScore: check.aiConfidenceScore,
        checkedAt: check.checkedAt.toISOString(),
        model: check.model,
        calibration: check.calibration,
      },
      idempotencyKey: `hw_ai_check_${check.assignmentId}_${check.submissionId}`,
    });

    check.syncedToERP = true;
    check.erpSyncAt = new Date();
    await check.save();
  } catch (error) {
    logger.error({ err: error, checkId }, 'Failed to queue homework AI check');
  }
}

/**
 * Sync attendance to ERP
 */
export async function syncAttendance(attendanceId: string): Promise<void> {
  const attendance = await AttendanceSync.findById(attendanceId);
  if (!attendance || attendance.syncedToERP) return;

  try {
    await queueOutboxEvent({
      eventType: 'USAGE',
      payload: {
        type: 'ATTENDANCE',
        studentId: attendance.permanentBrtsId,
        erpStudentId: attendance.erpStudentId,
        erpSectionId: attendance.erpSectionId,
        date: attendance.date.toISOString().split('T')[0],
        status: attendance.status,
        source: attendance.source,
      },
      idempotencyKey: `attendance_${attendance.permanentBrtsId}_${attendance.date.toISOString().split('T')[0]}_${attendance.erpSectionId}`,
    });

    attendance.syncedToERP = true;
    attendance.erpSyncAt = new Date();
    await attendance.save();
  } catch (error) {
    logger.error({ err: error, attendanceId }, 'Failed to queue attendance');
  }
}

/**
 * Get sync health for a school
 */
export async function getSyncHealth(erpSchoolId: string): Promise<any> {
  const schoolMapping = await SchoolMapping.findOne({ erpSchoolId, deletedAt: null });
  if (!schoolMapping) {
    throw new Error('School mapping not found');
  }

  const recentLogs = await ERPSyncLog.find({ schoolId: schoolMapping.brtsSchoolId })
    .sort({ startedAt: -1 })
    .limit(10);

  const pendingOutbox = await ERPOutboxEvent.countDocuments({
    status: { $in: ['PENDING', 'FAILED'] },
    deletedAt: null
  });

  const deadLetterCount = await ERPOutboxEvent.countDocuments({
    status: 'DEAD_LETTER',
    deletedAt: null
  });

  return {
    school: {
      brtsSchoolId: schoolMapping.brtsSchoolId,
      erpSchoolId: schoolMapping.erpSchoolId,
      name: schoolMapping.name,
      isPremium: schoolMapping.isPremium,
      syncStatus: schoolMapping.syncStatus,
      lastSyncAt: schoolMapping.lastSyncAt,
    },
    recentSyncs: recentLogs.map(log => ({
      type: log.syncType,
      status: log.status,
      recordsProcessed: log.recordsProcessed,
      recordsFailed: log.recordsFailed,
      startedAt: log.startedAt,
      completedAt: log.completedAt,
    })),
    outbox: {
      pending: pendingOutbox,
      deadLetter: deadLetterCount,
    },
  };
}

/**
 * Retry failed sync
 */
export async function retryFailedSync(syncType?: string): Promise<void> {
  const query: any = {
    status: { $in: ['FAILED', 'DEAD_LETTER'] },
    deletedAt: null
  };

  if (syncType) {
    query.eventType = syncType;
  }

  const events = await ERPOutboxEvent.find(query).limit(50);

  for (const event of events) {
    event.status = 'PENDING';
    event.attempts = 0;
    event.nextRetryAt = new Date();
    event.errorLog = [];
    await event.save();
  }
}

export default {
  syncCurriculum,
  getCurriculum,
  queueOutboxEvent,
  processOutbox,
  syncClassTestResults,
  syncHomeworkAICheck,
  syncAttendance,
  getSyncHealth,
  retryFailedSync,
};