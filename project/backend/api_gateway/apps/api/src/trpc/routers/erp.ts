import { z } from 'zod';
import { router, protectedProcedure, teacherMiddleware, adminMiddleware, erpEntitlementMiddleware, parentMiddleware, featureEntitlementMiddleware } from '../context';
import { TRPCError } from '@trpc/server';
import {
  // School Data
  getSchoolMapping,
  syncCurriculum,
  getCurriculum,
  // Teachers
  getTeacherSections,
  getSectionStudents,
  // Students
  getStudentProfile,
  getStudentHomework,
  getStudentTimetable,
  getStudentAttendance,
  getStudentFees,
  getStudentResults,
  getStudentNotices,
  // Homework
  submitHomework,
  requestHomeworkAICheck,
  getHomeworkAICheckResult,
  // Class Tests
  createClassTest,
  getClassTests,
  getClassTest,
  publishClassTestResults,
  // Exams
  syncExamResults,
  // Attendance
  markAttendance,
  getAttendanceReport,
  // Fees
  getFeesReport,
  initiateFeePayment,
  // Notices
  getNotices,
  // Parent Portal
  getLinkedStudents,
  getChildDashboard,
  // Admin
  bulkProvisionUsers,
  getSyncHealth,
  retryFailedSync,
  exportAuditLogs,
} from '@future-os/erp/service';

export const erpRouter = router({
  // ============================================================
  // SCHOOL & CURRICULUM
  // ============================================================
  school: router({
    getMapping: protectedProcedure
      .input(z.object({ erpSchoolId: z.string().optional() }))
      .query(async ({ input, ctx }) => {
        const mapping = await getSchoolMapping(input.erpSchoolId || ctx.user.erpSchoolId!);
        if (!mapping) throw new TRPCError({ code: 'NOT_FOUND', message: 'School mapping not found' });
        return { mapping };
      }),

    syncCurriculum: protectedProcedure
      .use(adminMiddleware)
      .input(z.object({ erpSchoolId: z.string().optional() }))
      .mutation(async ({ input, ctx }) => {
        const result = await syncCurriculum(input.erpSchoolId || ctx.user.erpSchoolId!);
        return { result };
      }),

    getCurriculum: protectedProcedure
      .input(z.object({
        board: z.string(),
        medium: z.string(),
        class: z.string(),
        subject: z.string(),
      }))
      .query(async ({ input }) => {
        const curriculum = await getCurriculum(input);
        return { curriculum };
      }),

    // Get all boards/mediums/classes/subjects
    getOptions: protectedProcedure
      .query(async () => {
        // Implementation would return available options
        return { boards: [], mediums: [], classes: [], subjects: [] };
      }),
  }),

  // ============================================================
  // TEACHER TOOLS
  // ============================================================
  teacher: router({
    getSections: teacherMiddleware
      .query(async ({ ctx }) => {
        const sections = await getTeacherSections(ctx.user.id);
        return { sections };
      }),

    getSectionStudents: teacherMiddleware
      .input(z.object({ sectionId: z.string() }))
      .query(async ({ input, ctx }) => {
        const students = await getSectionStudents(input.sectionId, ctx.user.id);
        return { students };
      }),

    // Homework management
    getHomework: teacherMiddleware
      .input(z.object({ sectionId: z.string().optional(), status: z.string().optional() }))
      .query(async ({ input, ctx }) => {
        // Implementation would fetch homework assigned by teacher
        return { homework: [] };
      }),

    // Class test management - requires CLASS_TEST feature entitlement
    createClassTest: teacherMiddleware
      .use(featureEntitlementMiddleware('CLASS_TEST'))
      .input(z.object({
        title: z.string(),
        subject: z.string(),
        chapter: z.string().optional(),
        topic: z.string().optional(),
        board: z.string(),
        class: z.string(),
        medium: z.string(),
        erpSectionId: z.string(),
        scheduledAt: z.date(),
        durationMinutes: z.number(),
        totalQuestions: z.number(),
        numberOfSets: z.number().min(2).max(4).default(2),
        language: z.string().default('english'),
        blueprint: z.record(z.unknown()).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const test = await createClassTest({ ...input, teacherId: ctx.user.id });
        return { test };
      }),

    getClassTests: teacherMiddleware
      .input(z.object({ erpSectionId: z.string().optional(), status: z.string().optional() }))
      .query(async ({ input, ctx }) => {
        const tests = await getClassTests(ctx.user.id, input);
        return { tests };
      }),

    getClassTest: teacherMiddleware
      .input(z.object({ testId: z.string() }))
      .query(async ({ input, ctx }) => {
        const test = await getClassTest(input.testId, ctx.user.id);
        if (!test) throw new TRPCError({ code: 'NOT_FOUND', message: 'Class test not found' });
        return { test };
      }),

    publishResults: teacherMiddleware
      .use(featureEntitlementMiddleware('CLASS_TEST'))
      .input(z.object({ testId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const result = await publishClassTestResults(input.testId, ctx.user.id);
        return { result };
      }),

    // Share notes
    shareNotes: teacherMiddleware
      .input(z.object({
        title: z.string(),
        content: z.string(),
        subject: z.string(),
        chapter: z.string(),
        topic: z.string(),
        sectionIds: z.array(z.string()),
      }))
      .mutation(async ({ input, ctx }) => {
        const result = await shareNotes({ ...input, teacherId: ctx.user.id });
        return { result };
      }),

    // Class battle - requires QUIZ_BATTLE feature entitlement
    createClassBattle: teacherMiddleware
      .use(featureEntitlementMiddleware('QUIZ_BATTLE'))
      .input(z.object({
        title: z.string(),
        subject: z.string(),
        topic: z.string(),
        sectionId: z.string(),
        scheduledAt: z.date(),
        durationMinutes: z.number(),
        totalQuestions: z.number(),
        language: z.string(),
        numberOfSets: z.number().min(2).max(4).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const battle = await createClassBattle({ ...input, teacherId: ctx.user.id });
        return { battle };
      }),
  }),

  // ============================================================
  // STUDENT PORTAL
  // ============================================================
  student: router({
    getProfile: protectedProcedure
      .query(async ({ ctx }) => {
        const profile = await getStudentProfile(ctx.user.id);
        return { profile };
      }),

    getHomework: protectedProcedure
      .input(z.object({ status: z.enum(['PENDING', 'SUBMITTED', 'GRADED', 'ALL']).default('ALL') }))
      .query(async ({ input, ctx }) => {
        const homework = await getStudentHomework(ctx.user.id, input.status);
        return { homework };
      }),

    getTimetable: protectedProcedure
      .query(async ({ ctx }) => {
        const timetable = await getStudentTimetable(ctx.user.id);
        return { timetable };
      }),

    getAttendance: protectedProcedure
      .input(z.object({ dateFrom: z.date().optional(), dateTo: z.date().optional() }))
      .query(async ({ input, ctx }) => {
        const attendance = await getStudentAttendance(ctx.user.id, input);
        return { attendance };
      }),

    getFees: protectedProcedure
      .query(async ({ ctx }) => {
        const fees = await getStudentFees(ctx.user.id);
        return { fees };
      }),

    getResults: protectedProcedure
      .input(z.object({ examType: z.string().optional() }))
      .query(async ({ input, ctx }) => {
        const results = await getStudentResults(ctx.user.id, input);
        return { results };
      }),

    getNotices: protectedProcedure
      .query(async ({ ctx }) => {
        const notices = await getStudentNotices(ctx.user.id);
        return { notices };
      }),

    // Submit homework
    submitHomework: protectedProcedure
      .input(z.object({
        assignmentId: z.string(),
        files: z.array(z.object({
          url: z.string().url(),
          name: z.string(),
          type: z.enum(['image', 'pdf', 'document', 'code']),
        })),
        content: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const result = await submitHomework(ctx.user.id, input);
        return { submission: result };
      }),

    // Request AI check for homework - requires AI_HOMEWORK_CHECK feature
    requestAICheck: protectedProcedure
      .use(featureEntitlementMiddleware('AI_HOMEWORK_CHECK'))
      .input(z.object({ assignmentId: z.string(), submissionId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const result = await requestHomeworkAICheck(ctx.user.id, input);
        return { result };
      }),

    getAICheckResult: protectedProcedure
      .input(z.object({ assignmentId: z.string(), submissionId: z.string() }))
      .query(async ({ input, ctx }) => {
        const result = await getHomeworkAICheckResult(input.assignmentId, input.submissionId, ctx.user.id);
        return { result };
      }),
  }),

  // ============================================================
  // PARENT PORTAL - requires PARENT_PORTAL feature entitlement
  // ============================================================
  parent: router({
    getLinkedStudents: protectedProcedure
      .use(parentMiddleware)
      .query(async ({ ctx }) => {
        const students = await getLinkedStudents(ctx.user.id);
        return { students };
      }),

    getChildDashboard: protectedProcedure
      .use(parentMiddleware)
      .input(z.object({ childId: z.string() }))
      .query(async ({ input, ctx }) => {
        // Verify parent-child link
        const dashboard = await getChildDashboard(input.childId, ctx.user.id);
        return { dashboard };
      }),

    getChildHomework: protectedProcedure
      .use(parentMiddleware)
      .input(z.object({ childId: z.string(), status: z.string().optional() }))
      .query(async ({ input, ctx }) => {
        const homework = await getStudentHomework(input.childId, input.status);
        return { homework };
      }),

    getChildAttendance: protectedProcedure
      .use(parentMiddleware)
      .input(z.object({ childId: z.string(), dateFrom: z.date().optional(), dateTo: z.date().optional() }))
      .query(async ({ input, ctx }) => {
        const attendance = await getStudentAttendance(input.childId, input);
        return { attendance };
      }),

    getChildFees: protectedProcedure
      .use(parentMiddleware)
      .input(z.object({ childId: z.string() }))
      .query(async ({ input, ctx }) => {
        const fees = await getStudentFees(input.childId);
        return { fees };
      }),

    getChildResults: protectedProcedure
      .use(parentMiddleware)
      .input(z.object({ childId: z.string() }))
      .query(async ({ input, ctx }) => {
        const results = await getStudentResults(input.childId, {});
        return { results };
      }),

    initiateFeePayment: protectedProcedure
      .use(parentMiddleware)
      .input(z.object({ childId: z.string(), feeId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const result = await initiateFeePayment(input.childId, input.feeId, ctx.user.id);
        return { paymentUrl: result.url };
      }),
  }),

  // ============================================================
  // ADMIN TOOLS
  // ============================================================
  admin: router({
    // Bulk user provisioning
    bulkProvision: adminMiddleware
      .input(z.object({
        erpSchoolId: z.string(),
        users: z.array(z.object({
          email: z.string().email(),
          firstName: z.string(),
          lastName: z.string(),
          role: z.enum(['STUDENT', 'TEACHER', 'PARENT', 'STAFF']),
          erpStudentId: z.string().optional(),
          erpSectionId: z.string().optional(),
          class: z.string().optional(),
          section: z.string().optional(),
        })),
      }))
      .mutation(async ({ input, ctx }) => {
        const result = await bulkProvisionUsers(input.erpSchoolId, input.users);
        return { result };
      }),

    // Sync health monitoring
    getSyncHealth: adminMiddleware
      .input(z.object({ erpSchoolId: z.string().optional() }))
      .query(async ({ input, ctx }) => {
        const health = await getSyncHealth(input.erpSchoolId || ctx.user.erpSchoolId!);
        return { health };
      }),

    // Retry failed sync
    retrySync: adminMiddleware
      .input(z.object({
        syncLogId: z.string().optional(),
        syncType: z.enum(['CURRICULUM', 'HOMEWORK', 'EXAM_RESULTS', 'ATTENDANCE', 'FEES', 'NOTICES', 'TIMETABLE', 'TEACHERS', 'STUDENTS']).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const result = await retryFailedSync(input);
        return { result };
      }),

    // Export audit logs
    exportAuditLogs: adminMiddleware
      .input(z.object({
        erpSchoolId: z.string().optional(),
        dateFrom: z.date(),
        dateTo: z.date(),
        eventTypes: z.array(z.enum(['LINK', 'RESULT', 'USAGE'])).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const downloadUrl = await exportAuditLogs(input);
        return { downloadUrl };
      }),

    // School management
    updateSchoolMapping: adminMiddleware
      .input(z.object({
        erpSchoolId: z.string(),
        isPremium: z.boolean().optional(),
        premiumExpiresAt: z.date().optional(),
        syncStatus: z.enum(['ACTIVE', 'PAUSED', 'ERROR']).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { erpSchoolId, ...data } = input;
        // Implementation would update school mapping
        return { success: true };
      }),

    // Get sync logs
    getSyncLogs: adminMiddleware
      .input(z.object({
        erpSchoolId: z.string().optional(),
        syncType: z.string().optional(),
        status: z.string().optional(),
        limit: z.number().default(100),
      }))
      .query(async ({ input, ctx }) => {
        // Implementation would fetch sync logs
        return { logs: [] };
      }),

    // Get outbox events
    getOutboxEvents: adminMiddleware
      .input(z.object({
        status: z.enum(['PENDING', 'SENT', 'ACKNOWLEDGED', 'FAILED', 'DEAD_LETTER']).optional(),
        eventType: z.enum(['LINK', 'RESULT', 'USAGE']).optional(),
        limit: z.number().default(100),
      }))
      .query(async ({ input, ctx }) => {
        // Implementation would fetch outbox events
        return { events: [] };
      }),

    // Retry outbox event
    retryOutboxEvent: adminMiddleware
      .input(z.object({ eventId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        // Implementation would retry event
        return { success: true };
      }),
  }),

  // ============================================================
  // FILE PROXY
  // ============================================================
  files: router({
    // Download teacher attachment
    downloadAttachment: protectedProcedure
      .input(z.object({ assignmentId: z.string(), fileIndex: z.number() }))
      .query(async ({ input, ctx }) => {
        // Returns signed URL for download
        return { downloadUrl: '' };
      }),

    // Download student submission
    downloadSubmission: protectedProcedure
      .input(z.object({ submissionId: z.string(), fileIndex: z.number() }))
      .query(async ({ input, ctx }) => {
        return { downloadUrl: '' };
      }),

    // Download learning material
    downloadMaterial: protectedProcedure
      .input(z.object({ resourceId: z.string() }))
      .query(async ({ input, ctx }) => {
        return { downloadUrl: '' };
      }),
  }),
});