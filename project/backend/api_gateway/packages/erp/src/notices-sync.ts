import { logger } from '@future-os/shared/logger';
import { ERPClient, createERPClientCredentialsClient } from './client';
import { SchoolMapping, NoticeSync, CalendarEventSync } from '@future-os/db/mongo';

interface NoticeRecord {
  noticeId: string;
  erpSchoolId: string;
  title: string;
  content: string;
  summary?: string;
  category: 'ANNOUNCEMENT' | 'HOLIDAY' | 'EXAM' | 'EVENT' | 'URGENT' | 'ACADEMIC' | 'ADMIN' | 'SPORTS' | 'CULTURAL';
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  targetAudience: 'ALL' | 'STUDENTS' | 'TEACHERS' | 'PARENTS' | 'STAFF' | 'CLASS' | 'SECTION';
  targetClasses?: string[];
  targetSections?: string[];
  publishedAt: Date;
  expiresAt?: Date;
  attachments?: Array<{
    name: string;
    url: string;
    type: string;
    size: number;
  }>;
  authorId?: string; // ERP user ID
  authorName?: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' | 'EXPIRED';
  isPinned: boolean;
  viewCount: number;
  tags?: string[];
}

interface CalendarEventRecord {
  eventId: string;
  erpSchoolId: string;
  title: string;
  description?: string;
  startDate: Date;
  endDate: Date;
  allDay: boolean;
  eventType: 'HOLIDAY' | 'EXAM' | 'PTM' | 'EVENT' | 'HOLIDAY_LIST' | 'EXAM_SCHEDULE' | 'ACTIVITY' | 'MEETING';
  category: 'ACADEMIC' | 'ADMINISTRATIVE' | 'CULTURAL' | 'SPORTS' | 'HOLIDAY';
  targetAudience: 'ALL' | 'STUDENTS' | 'TEACHERS' | 'PARENTS' | 'STAFF' | 'CLASS' | 'SECTION';
  targetClasses?: string[];
  targetSections?: string[];
  location?: string;
  isRecurring: boolean;
  recurrenceRule?: string; // RRULE format
  color?: string;
  isPublic: boolean;
  status: 'SCHEDULED' | 'ONGOING' | 'COMPLETED' | 'CANCELLED' | 'POSTPONED';
  organizerId?: string;
  organizerName?: string;
  reminderSettings?: {
    beforeEvent: number[]; // minutes before
    notificationTypes: ('EMAIL' | 'SMS' | 'PUSH' | 'IN_APP')[];
  };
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
 * Notice & Calendar Sync Service
 * Handles bidirectional sync between ERP and BRTS
 */
export class NoticeCalendarSyncService {
  private noticeSyncJob: any = null;
  private calendarSyncJob: any = null;
  private isSyncing = false;

  /**
   * Start notice sync scheduler
   * Runs every 15 minutes for real-time feel
   */
  startNoticeScheduler(): void {
    const cronExpression = process.env.NOTICE_SYNC_CRON || '*/15 * * * *'; // Every 15 minutes
    const timezone = process.env.NOTICE_SYNC_TIMEZONE || 'Asia/Kolkata';

    const CronJob = require('cron').CronJob;
    this.noticeSyncJob = new (require('cron').CronJob)(
      cronExpression,
      async () => {
        await this.syncNoticesForAllSchools();
      },
      null,
      true,
      timezone
    );

    logger.info({ cronExpression, timezone }, 'Notice sync scheduler started');
  }

  /**
   * Start calendar sync scheduler
   * Runs daily at 3:00 AM
   */
  startCalendarScheduler(): void {
    const cronExpression = process.env.CALENDAR_SYNC_CRON || '0 3 * * *'; // 3:00 AM daily
    const timezone = process.env.CALENDAR_SYNC_TIMEZONE || 'Asia/Kolkata';

    const CronJob = require('cron').CronJob;
    this.calendarSyncJob = new (require('cron').CronJob)(
      cronExpression,
      async () => {
        await this.syncCalendarForAllSchools();
      },
      null,
      true,
      timezone
    );

    logger.info({ cronExpression, timezone }, 'Calendar sync scheduler started');
  }

  /**
   * Stop all schedulers
   */
  stopSchedulers(): void {
    if (this.noticeSyncJob) {
      this.noticeSyncJob.stop();
      this.noticeSyncJob = null;
    }
    if (this.calendarSyncJob) {
      this.calendarSyncJob.stop();
      this.calendarSyncJob = null;
    }
    logger.info('Notice & Calendar sync schedulers stopped');
  }

  /**
   * Sync notices for all active premium schools
   */
  async syncNoticesForAllSchools(): Promise<{
    totalSchools: number;
    successful: number;
    failed: number;
    results: Array<{ schoolId: string; result: SyncResult }>;
  }> {
    if (this.isSyncing) {
      logger.warn('Notice sync already running, skipping');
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

      logger.info({ schoolCount: schools.length }, 'Starting notice sync for schools');

      const results = [];
      let successful = 0;
      let failed = 0;

      const batchSize = 5;
      for (let i = 0; i < schools.length; i += batchSize) {
        const batch = schools.slice(i, i + batchSize);

        const batchPromises = batch.map(async (school) => {
          try {
            const result = await this.syncSchoolNotices(school.erpSchoolId);
            if (result.success) successful++;
            else failed++;
            return { schoolId: school.erpSchoolId, result };
          } catch (error) {
            failed++;
            logger.error({ err: error, schoolId: school.erpSchoolId }, 'School notice sync failed');
            return { schoolId: school.erpSchoolId, result: { success: false, errors: [error instanceof Error ? error.message : 'Unknown error'] } as any };
          }
        });

        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);

        if (i + batchSize < schools.length) {
          await new Promise(resolve => setTimeout(resolve, 3000));
        }
      }

      logger.info({
        totalSchools: schools.length,
        successful,
        failed,
        durationMs: Date.now() - startTime
      }, 'Notice sync completed');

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
   * Sync notices for a single school
   */
  async syncSchoolNotices(erpSchoolId: string): Promise<SyncResult> {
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

      // Fetch notices from ERP
      const response = await client.getNotices({
        schoolId: erpSchoolId,
        limit: 500,
        since: schoolMapping.lastNoticeSyncAt || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
      });

      if (!response.success || !response.data?.notices) {
        return { success: true, recordsProcessed: 0, recordsCreated: 0, recordsUpdated: 0, recordsFailed: 0, errors: [], durationMs: Date.now() - startTime };
      }

      const notices = response.data.notices;

      for (const noticeData of notices) {
        recordsProcessed++;
        try {
          const noticeRecord = await this.transformNotice(noticeData, erpSchoolId);

          const existing = await NoticeSync.findOne({ noticeId: noticeRecord.noticeId, deletedAt: null });

          if (existing) {
            // Update existing
            Object.assign(existing, noticeRecord);
            existing.updatedAt = new Date();
            await existing.save();
            recordsUpdated++;
          } else {
            // Create new
            await NoticeSync.create(noticeRecord);
            recordsCreated++;
          }
        } catch (error) {
          recordsFailed++;
          errors.push(`Notice ${noticeData.noticeId || 'unknown'}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      // Update school last sync time
      await SchoolMapping.findOneAndUpdate(
        { erpSchoolId },
        { lastNoticeSyncAt: new Date() }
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
      logger.error({ err: error, erpSchoolId }, 'School notice sync failed');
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
   * Sync calendar events for all schools
   */
  async syncCalendarForAllSchools(): Promise<{
    totalSchools: number;
    successful: number;
    failed: number;
    results: Array<{ schoolId: string; result: SyncResult }>;
  }> {
    if (this.isSyncing) {
      logger.warn('Calendar sync already running, skipping');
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

      logger.info({ schoolCount: schools.length }, 'Starting calendar sync for schools');

      const results = [];
      let successful = 0;
      let failed = 0;

      const batchSize = 5;
      for (let i = 0; i < schools.length; i += batchSize) {
        const batch = schools.slice(i, i + batchSize);

        const batchPromises = batch.map(async (school) => {
          try {
            const result = await this.syncSchoolCalendar(school.erpSchoolId);
            if (result.success) successful++;
            else failed++;
            return { schoolId: school.erpSchoolId, result };
          } catch (error) {
            failed++;
            logger.error({ err: error, schoolId: school.erpSchoolId }, 'School calendar sync failed');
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
      }, 'Calendar sync completed');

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
   * Sync calendar for a single school
   */
  async syncSchoolCalendar(erpSchoolId: string): Promise<SyncResult> {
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

      // Fetch calendar events from ERP
      const response = await client.getCalendarEvents({
        schoolId: erpSchoolId,
        startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Last 30 days
        endDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // Next 90 days
        limit: 1000,
      });

      if (!response.success || !response.data?.events) {
        return { success: true, recordsProcessed: 0, recordsCreated: 0, recordsUpdated: 0, recordsFailed: 0, errors: [], durationMs: Date.now() - startTime };
      }

      const events = response.data.events;

      for (const eventData of events) {
        recordsProcessed++;
        try {
          const eventRecord = await this.transformCalendarEvent(eventData, erpSchoolId);

          const existing = await CalendarEventSync.findOne({ eventId: eventRecord.eventId, deletedAt: null });

          if (existing) {
            Object.assign(existing, eventRecord);
            existing.updatedAt = new Date();
            await existing.save();
            recordsUpdated++;
          } else {
            await CalendarEventSync.create(eventRecord);
            recordsCreated++;
          }
        } catch (error) {
          recordsFailed++;
          errors.push(`Event ${eventData.eventId || 'unknown'}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      // Update school last sync time
      await SchoolMapping.findOneAndUpdate(
        { erpSchoolId },
        { lastCalendarSyncAt: new Date() }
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
      logger.error({ err: error, erpSchoolId }, 'School calendar sync failed');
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
   * Transform ERP notice to BRTS format
   */
  private async transformNotice(erpNotice: any, erpSchoolId: string): Promise<any> {
    return {
      prismaId: require('crypto').randomUUID(),
      noticeId: erpNotice.noticeId || erpNotice.id || `notice_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      erpSchoolId,
      title: erpNotice.title || erpNotice.subject || 'Untitled Notice',
      content: erpNotice.content || erpNotice.body || erpNotice.description || '',
      summary: erpNotice.summary || erpNotice.excerpt,
      category: this.mapNoticeCategory(erpNotice.category || erpNotice.type),
      priority: this.mapPriority(erpNotice.priority || erpNotice.importance),
      targetAudience: this.mapTargetAudience(erpNotice.targetAudience || erpNotice.audience),
      targetClasses: erpNotice.targetClasses || erpNotice.classes || [],
      targetSections: erpNotice.targetSections || erpNotice.sections || [],
      publishedAt: new Date(erpNotice.publishedAt || erpNotice.publishedDate || erpNotice.createdAt || Date.now()),
      expiresAt: erpNotice.expiresAt || erpNotice.expiryDate ? new Date(erpNotice.expiresAt || erpNotice.expiryDate) : undefined,
      attachments: erpNotice.attachments || erpNotice.files || [],
      authorId: erpNotice.authorId || erpNotice.createdBy,
      authorName: erpNotice.authorName || erpNotice.author,
      status: this.mapNoticeStatus(erpNotice.status),
      isPinned: erpNotice.isPinned || erpNotice.pinned || false,
      viewCount: erpNotice.viewCount || erpNotice.views || 0,
      tags: erpNotice.tags || erpNotice.keywords || [],
    };
  }

  /**
   * Transform ERP calendar event to BRTS format
   */
  private async transformCalendarEvent(erpEvent: any, erpSchoolId: string): Promise<any> {
    return {
      prismaId: require('crypto').randomUUID(),
      eventId: erpEvent.eventId || erpEvent.id || `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      erpSchoolId,
      title: erpEvent.title || erpEvent.subject || 'Untitled Event',
      description: erpEvent.description || erpEvent.details,
      startDate: new Date(erpEvent.startDate || erpEvent.start_time || erpEvent.startDateTime),
      endDate: new Date(erpEvent.endDate || erpEvent.end_time || erpEvent.endDateTime),
      allDay: erpEvent.allDay || erpEvent.isAllDay || false,
      eventType: this.mapEventType(erpEvent.eventType || erpEvent.type),
      category: this.mapEventCategory(erpEvent.category),
      targetAudience: this.mapTargetAudience(erpEvent.targetAudience || erpEvent.audience),
      targetClasses: erpEvent.targetClasses || erpEvent.classes || [],
      targetSections: erpEvent.targetSections || erpEvent.sections || [],
      location: erpEvent.location || erpEvent.venue,
      isRecurring: erpEvent.isRecurring || erpEvent.recurring || false,
      recurrenceRule: erpEvent.recurrenceRule || erpEvent.rrule,
      color: erpEvent.color || erpEvent.eventColor,
      isPublic: erpEvent.isPublic !== false,
      status: this.mapEventStatus(erpEvent.status),
      organizerId: erpEvent.organizerId || erpEvent.organizer,
      organizerName: erpEvent.organizerName || erpEvent.organizer,
      reminderSettings: erpEvent.reminderSettings || {
        beforeEvent: [1440, 60, 15], // 1 day, 1 hour, 15 min before
        notificationTypes: ['PUSH', 'IN_APP'],
      },
    };
  }

  // Category mapping helpers
  private mapNoticeCategory(category: string): string {
    const cat = (category || '').toUpperCase();
    const mapping: Record<string, string> = {
      'ANNOUNCEMENT': 'ANNOUNCEMENT',
      'NOTICE': 'ANNOUNCEMENT',
      'HOLIDAY': 'HOLIDAY',
      'EXAM': 'EXAM',
      'EVENT': 'EVENT',
      'URGENT': 'URGENT',
      'ACADEMIC': 'ACADEMIC',
      'ADMIN': 'ADMIN',
      'SPORTS': 'SPORTS',
      'CULTURAL': 'CULTURAL',
      'ADMISSION': 'ANNOUNCEMENT',
      'FEE': 'ANNOUNCEMENT',
    };
    return mapping[cat] || 'ANNOUNCEMENT';
  }

  private mapPriority(priority: string): string {
    const p = (priority || '').toUpperCase();
    if (['URGENT', 'HIGH', 'CRITICAL', 'IMMEDIATE'].includes(p)) return 'URGENT';
    if (['HIGH', 'IMPORTANT'].includes(p)) return 'HIGH';
    if (['LOW', 'MINOR'].includes(p)) return 'LOW';
    return 'NORMAL';
  }

  private mapTargetAudience(audience: string): string {
    const a = (audience || '').toUpperCase();
    const mapping: Record<string, string> = {
      'ALL': 'ALL',
      'EVERYONE': 'ALL',
      'STUDENTS': 'STUDENTS',
      'STUDENT': 'STUDENTS',
      'TEACHERS': 'TEACHERS',
      'TEACHER': 'TEACHERS',
      'PARENTS': 'PARENTS',
      'PARENT': 'PARENTS',
      'STAFF': 'STAFF',
      'CLASS': 'CLASS',
      'SECTION': 'SECTION',
    };
    return mapping[a] || 'ALL';
  }

  private mapNoticeStatus(status: string): string {
    const s = (status || '').toUpperCase();
    if (['PUBLISHED', 'LIVE', 'ACTIVE'].includes(s)) return 'PUBLISHED';
    if (['DRAFT', 'PENDING', 'UNPUBLISHED'].includes(s)) return 'DRAFT';
    if (['ARCHIVED', 'EXPIRED', 'OLD'].includes(s)) return 'ARCHIVED';
    if (['EXPIRED', 'ENDED'].includes(s)) return 'EXPIRED';
    return 'PUBLISHED';
  }

  private mapEventType(type: string): string {
    const t = (type || '').toUpperCase();
    const mapping: Record<string, string> = {
      'HOLIDAY': 'HOLIDAY',
      'EXAM': 'EXAM',
      'PTM': 'PTM',
      'EVENT': 'EVENT',
      'HOLIDAY_LIST': 'HOLIDAY',
      'EXAM_SCHEDULE': 'EXAM',
      'ACTIVITY': 'ACTIVITY',
      'MEETING': 'MEETING',
      'PARENT_TEACHER_MEETING': 'PTM',
      'SPORTS_DAY': 'EVENT',
      'ANNUAL_DAY': 'EVENT',
    };
    return mapping[t] || 'EVENT';
  }

  private mapEventCategory(category: string): string {
    const c = (category || '').toUpperCase();
    const mapping: Record<string, string> = {
      'ACADEMIC': 'ACADEMIC',
      'ADMINISTRATIVE': 'ADMINISTRATIVE',
      'ADMIN': 'ADMINISTRATIVE',
      'CULTURAL': 'CULTURAL',
      'SPORTS': 'SPORTS',
      'HOLIDAY': 'HOLIDAY',
      'EXAM': 'ACADEMIC',
      'MEETING': 'ADMINISTRATIVE',
    };
    return mapping[c] || 'ACADEMIC';
  }

  private mapEventStatus(status: string): string {
    const s = (status || '').toUpperCase();
    if (['SCHEDULED', 'UPCOMING', 'PLANNED'].includes(s)) return 'SCHEDULED';
    if (['ONGOING', 'LIVE', 'IN_PROGRESS', 'ACTIVE'].includes(s)) return 'ONGOING';
    if (['COMPLETED', 'DONE', 'FINISHED', 'ENDED'].includes(s)) return 'COMPLETED';
    if (['CANCELLED', 'CANCELED'].includes(s)) return 'CANCELLED';
    if (['POSTPONED', 'RESCHEDULED'].includes(s)) return 'POSTPONED';
    return 'SCHEDULED';
  }

  /**
   * Get notices for a school (with filters)
   */
  async getNotices(erpSchoolId: string, filters: {
    category?: string;
    targetAudience?: string;
    status?: string;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
    offset?: number;
  }): Promise<{ notices: any[]; total: number }> {
    try {
      const query: any = { erpSchoolId, deletedAt: null };

      if (filters.category) query.category = filters.category;
      if (filters.targetAudience) query.targetAudience = filters.targetAudience;
      if (filters.status) query.status = filters.status;
      if (filters.fromDate || filters.toDate) {
        query.publishedAt = {};
        if (filters.fromDate) query.publishedAt.$gte = filters.fromDate;
        if (filters.toDate) query.publishedAt.$lte = filters.toDate;
      }

      const limit = filters.limit || 50;
      const offset = filters.offset || 0;

      const [notices, total] = await Promise.all([
        NoticeSync.find(query)
          .sort({ isPinned: -1, publishedAt: -1 })
          .skip(offset)
          .limit(limit)
          .lean(),
        NoticeSync.countDocuments(query),
      ]);

      return { notices, total };
    } catch (error) {
      logger.error({ err: error, erpSchoolId }, 'Failed to get notices');
      return { notices: [], total: 0 };
    }
  }

  /**
   * Get calendar events for a school
   */
  async getCalendarEvents(erpSchoolId: string, filters: {
    startDate?: Date;
    endDate?: Date;
    eventType?: string;
    category?: string;
    limit?: number;
  }): Promise<{ events: any[]; total: number }> {
    try {
      const query: any = { erpSchoolId, deletedAt: null };

      if (filters.startDate || filters.endDate) {
        query.startDate = {};
        if (filters.startDate) query.startDate.$gte = filters.startDate;
        if (filters.endDate) query.startDate.$lte = filters.endDate;
      }
      if (filters.eventType) query.eventType = filters.eventType;
      if (filters.category) query.category = filters.category;

      const limit = filters.limit || 100;

      const [events, total] = await Promise.all([
        CalendarEventSync.find(query)
          .sort({ startDate: 1 })
          .limit(limit)
          .lean(),
        CalendarEventSync.countDocuments(query),
      ]);

      return { events, total };
    } catch (error) {
      logger.error({ err: error, erpSchoolId }, 'Failed to get calendar events');
      return { events: [], total: 0 };
    }
  }

  /**
   * Create notice in BRTS (and optionally push to ERP)
   */
  async createNotice(erpSchoolId: string, noticeData: Partial<any>, pushToERP: boolean = false): Promise<any> {
    try {
      const notice = await NoticeSync.create({
        prismaId: require('crypto').randomUUID(),
        noticeId: `notice_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        erpSchoolId,
        ...noticeData,
      });

      // Optionally push to ERP
      if (pushToERP) {
        // Implementation would call ERP API to create notice
        // await this.pushNoticeToERP(erpSchoolId, notice);
      }

      return notice;
    } catch (error) {
      logger.error({ err: error, erpSchoolId }, 'Failed to create notice');
      throw error;
    }
  }

  /**
   * Create calendar event in BRTS
   */
  async createCalendarEvent(erpSchoolId: string, eventData: Partial<any>, pushToERP: boolean = false): Promise<any> {
    try {
      const event = await CalendarEventSync.create({
        prismaId: require('crypto').randomUUID(),
        eventId: `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        erpSchoolId,
        ...eventData,
      });

      if (pushToERP) {
        // await this.pushEventToERP(erpSchoolId, event);
      }

      return event;
    } catch (error) {
      logger.error({ err: error, erpSchoolId }, 'Failed to create calendar event');
      throw error;
    }
  }

  /**
   * Manual trigger for notice sync (API endpoint)
   */
  async triggerManualNoticeSync(erpSchoolId: string): Promise<SyncResult> {
    logger.info({ erpSchoolId }, 'Manual notice sync triggered');
    return this.syncSchoolNotices(erpSchoolId);
  }

  /**
   * Manual trigger for calendar sync
   */
  async triggerManualCalendarSync(erpSchoolId: string): Promise<SyncResult> {
    logger.info({ erpSchoolId }, 'Manual calendar sync triggered');
    return this.syncSchoolCalendar(erpSchoolId);
  }

  /**
   * Get sync status for a school
   */
  async getSyncStatus(erpSchoolId: string): Promise<{
    notices: {
      lastSyncAt: Date | null;
      pendingCount: number;
      totalCount: number;
    };
    calendar: {
      lastSyncAt: Date | null;
      upcomingEvents: number;
      totalEvents: number;
    };
  }> {
    const school = await SchoolMapping.findOne({ erpSchoolId, deletedAt: null });
    if (!school) {
      throw new Error('School mapping not found');
    }

    const [noticeCount, pendingNotices, calendarCount, upcomingEvents] = await Promise.all([
      NoticeSync.countDocuments({ erpSchoolId, deletedAt: null }),
      NoticeSync.countDocuments({ erpSchoolId, status: { $in: ['DRAFT', 'PENDING'] }, deletedAt: null }),
      CalendarEventSync.countDocuments({ erpSchoolId, deletedAt: null }),
      CalendarEventSync.countDocuments({
        erpSchoolId,
        deletedAt: null,
        startDate: { $gte: new Date() },
        status: { $in: ['SCHEDULED', 'ONGOING'] },
      }),
    ]);

    return {
      notices: {
        lastSyncAt: school.lastNoticeSyncAt || null,
        pendingCount: pendingNotices,
        totalCount: noticeCount,
      },
      calendar: {
        lastSyncAt: school.lastCalendarSyncAt || null,
        upcomingEvents,
        totalEvents: calendarCount,
      },
    };
  }
}

// Singleton instance
export const noticeCalendarSyncService = new NoticeCalendarSyncService();

// Convenience functions
export async function syncNoticesForAllSchools() {
  return noticeCalendarSyncService.syncNoticesForAllSchools();
}

export async function syncCalendarForAllSchools() {
  return noticeCalendarSyncService.syncCalendarForAllSchools();
}

export async function triggerManualNoticeSync(erpSchoolId: string) {
  return noticeCalendarSyncService.triggerManualNoticeSync(erpSchoolId);
}

export async function triggerManualCalendarSync(erpSchoolId: string) {
  return noticeCalendarSyncService.triggerManualCalendarSync(erpSchoolId);
}

export async function getNotices(erpSchoolId: string, filters: any) {
  return noticeCalendarSyncService.getNotices(erpSchoolId, filters);
}

export async function getCalendarEvents(erpSchoolId: string, filters: any) {
  return noticeCalendarSyncService.getCalendarEvents(erpSchoolId, filters);
}

export async function createNotice(erpSchoolId: string, noticeData: any, pushToERP?: boolean) {
  return noticeCalendarSyncService.createNotice(erpSchoolId, noticeData, pushToERP);
}

export async function createCalendarEvent(erpSchoolId: string, eventData: any, pushToERP?: boolean) {
  return noticeCalendarSyncService.createCalendarEvent(erpSchoolId, eventData, pushToERP);
}

export async function getSyncStatus(erpSchoolId: string) {
  return noticeCalendarSyncService.getSyncStatus(erpSchoolId);
}

export default {
  noticeCalendarSyncService,
  syncNoticesForAllSchools,
  syncCalendarForAllSchools,
  triggerManualNoticeSync,
  triggerManualCalendarSync,
  getNotices,
  getCalendarEvents,
  createNotice,
  createCalendarEvent,
  getSyncStatus,
};