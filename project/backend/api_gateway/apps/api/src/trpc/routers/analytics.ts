import { z } from 'zod';
import { router, protectedProcedure, adminMiddleware, builderMiddleware, teacherMiddleware } from '../context';
import { TRPCError } from '@trpc/server';
import {
  // Events
  trackEvent,
  getEvents,
  // Funnels
  createFunnel,
  getFunnels,
  getFunnelAnalysis,
  // Cohorts
  getCohortAnalysis,
  // Retention
  getRetentionCurve,
  // Feature Usage
  getFeatureUsage,
  // Performance
  getPerformanceMetrics,
  // Custom Dashboards
  createDashboard,
  getDashboards,
  getDashboard,
  updateDashboard,
  deleteDashboard,
  // Real-time
  getRealtimeUsers,
  getRealtimeEvents,
} from '@future-os/analytics/service';

export const analyticsRouter = router({
  // ============================================================
  // EVENT TRACKING
  // ============================================================
  events: router({
    track: protectedProcedure
      .input(z.object({
        eventName: z.string().min(1).max(100),
        properties: z.record(z.unknown()).optional(),
        sessionId: z.string().optional(),
        workspaceId: z.string().optional(),
        projectId: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        await trackEvent({ ...input, userId: ctx.user.id });
        return { success: true };
      }),

    // Batch track
    trackBatch: protectedProcedure
      .input(z.object({
        events: z.array(z.object({
          eventName: z.string(),
          properties: z.record(z.unknown()).optional(),
          timestamp: z.date(),
          sessionId: z.string().optional(),
        })).max(100),
      }))
      .mutation(async ({ input, ctx }) => {
        // Implementation would batch insert
        return { success: true, count: input.events.length };
      }),

    getEvents: protectedProcedure
      .input(z.object({
        eventName: z.string().optional(),
        dateFrom: z.date().optional(),
        dateTo: z.date().optional(),
        limit: z.number().default(100),
      }))
      .query(async ({ input, ctx }) => {
        const events = await getEvents(ctx.user.id, input);
        return { events };
      }),
  }),

  // ============================================================
  // FUNNELS
  // ============================================================
  funnels: router({
    create: protectedProcedure
      .input(z.object({
        name: z.string().min(1).max(100),
        steps: z.array(z.object({
          eventName: z.string(),
          properties: z.record(z.unknown()).optional(),
          order: z.number(),
        })).min(2),
        windowMinutes: z.number().default(1440), // 24 hours
      }))
      .mutation(async ({ input, ctx }) => {
        const funnel = await createFunnel({ ...input, userId: ctx.user.id });
        return { funnel };
      }),

    list: protectedProcedure
      .query(async ({ ctx }) => {
        const funnels = await getFunnels(ctx.user.id);
        return { funnels };
      }),

    getAnalysis: protectedProcedure
      .input(z.object({
        funnelId: z.string(),
        dateFrom: z.date().optional(),
        dateTo: z.date().optional(),
        segmentBy: z.string().optional(),
      }))
      .query(async ({ input, ctx }) => {
        const analysis = await getFunnelAnalysis(input.funnelId, ctx.user.id, input);
        return { analysis };
      }),
  }),

  // ============================================================
  // COHORTS
  // ============================================================
  cohorts: router({
    analyze: protectedProcedure
      .input(z.object({
        cohortDefinition: z.object({
          eventName: z.string(),
          properties: z.record(z.unknown()).optional(),
        }),
        metricDefinition: z.object({
          eventName: z.string(),
          properties: z.record(z.unknown()).optional(),
        }),
        dateFrom: z.date(),
        dateTo: z.date(),
        interval: z.enum(['DAY', 'WEEK', 'MONTH']).default('WEEK'),
      }))
      .query(async ({ input, ctx }) => {
        const analysis = await getCohortAnalysis(ctx.user.id, input);
        return { analysis };
      }),

    // Retention curve
    retention: protectedProcedure
      .input(z.object({
        eventName: z.string(),
        dateFrom: z.date(),
        dateTo: z.date(),
        interval: z.enum(['DAY', 'WEEK', 'MONTH']).default('DAY'),
      }))
      .query(async ({ input, ctx }) => {
        const curve = await getRetentionCurve(ctx.user.id, input);
        return { curve };
      }),
  }),

  // ============================================================
  // FEATURE USAGE
  // ============================================================
  features: router({
    usage: protectedProcedure
      .input(z.object({
        featureName: z.string().optional(),
        dateFrom: z.date().optional(),
        dateTo: z.date().optional(),
        groupBy: z.enum(['DAY', 'WEEK', 'MONTH', 'USER', 'PERSONA']).default('DAY'),
      }))
      .query(async ({ input, ctx }) => {
        const usage = await getFeatureUsage(ctx.user.id, input);
        return { usage };
      }),

    // Adoption rate
    adoption: protectedProcedure
      .input(z.object({
        featureName: z.string(),
        dateFrom: z.date(),
        dateTo: z.date(),
      }))
      .query(async ({ input, ctx }) => {
        // Implementation would calculate adoption
        return { adoptionRate: 0, totalUsers: 0, activeUsers: 0 };
      }),
  }),

  // ============================================================
  // PERFORMANCE METRICS
  // ============================================================
  performance: router({
    getMetrics: protectedProcedure
      .input(z.object({
        metric: z.enum(['API_LATENCY', 'ERROR_RATE', 'THROUGHPUT', 'DB_QUERY_TIME', 'CACHE_HIT_RATE', 'WS_CONNECTIONS']).optional(),
        dateFrom: z.date().optional(),
        dateTo: z.date().optional(),
        aggregation: z.enum(['AVG', 'P50', 'P95', 'P99', 'MAX', 'MIN']).default('AVG'),
      }))
      .query(async ({ input, ctx }) => {
        const metrics = await getPerformanceMetrics(input);
        return { metrics };
      }),

    // API performance
    apiPerformance: protectedProcedure
      .input(z.object({
        endpoint: z.string().optional(),
        dateFrom: z.date().optional(),
        dateTo: z.date().optional(),
      }))
      .query(async ({ input, ctx }) => {
        // Implementation would fetch API performance
        return { performance: [] };
      }),
  }),

  // ============================================================
  // CUSTOM DASHBOARDS
  // ============================================================
  dashboards: router({
    create: protectedProcedure
      .input(z.object({
        name: z.string().min(1).max(100),
        description: z.string().optional(),
        layout: z.array(z.object({
          widgetId: z.string(),
          x: z.number(),
          y: z.number(),
          w: z.number(),
          h: z.number(),
        })),
        widgets: z.array(z.object({
          id: z.string(),
          type: z.enum(['LINE_CHART', 'BAR_CHART', 'PIE_CHART', 'METRIC', 'TABLE', 'FUNNEL', 'RETENTION', 'HEATMAP']),
          title: z.string(),
          query: z.record(z.unknown()),
          visualization: z.record(z.unknown()).optional(),
        })),
        isPublic: z.boolean().default(false),
      }))
      .mutation(async ({ input, ctx }) => {
        const dashboard = await createDashboard({ ...input, userId: ctx.user.id });
        return { dashboard };
      }),

    list: protectedProcedure
      .query(async ({ ctx }) => {
        const dashboards = await getDashboards(ctx.user.id);
        return { dashboards };
      }),

    get: protectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        const dashboard = await getDashboard(input.id, ctx.user.id);
        if (!dashboard) throw new TRPCError({ code: 'NOT_FOUND', message: 'Dashboard not found' });
        return { dashboard };
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.string(),
        name: z.string().optional(),
        layout: z.array(z.object({ widgetId: z.string(), x: z.number(), y: z.number(), w: z.number(), h: z.number() })).optional(),
        widgets: z.array(z.object({
          id: z.string(),
          type: z.string(),
          title: z.string(),
          query: z.record(z.unknown()),
          visualization: z.record(z.unknown()).optional(),
        })).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        const dashboard = await updateDashboard(id, ctx.user.id, data);
        return { dashboard };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        await deleteDashboard(input.id, ctx.user.id);
        return { success: true };
      }),
  }),

  // ============================================================
  // REAL-TIME
  // ============================================================
  realtime: router({
    getUsers: adminMiddleware
      .query(async ({ ctx }) => {
        const users = await getRealtimeUsers();
        return { users };
      }),

    getEvents: adminMiddleware
      .input(z.object({ limit: z.number().default(100) }))
      .query(async ({ input, ctx }) => {
        const events = await getRealtimeEvents(input.limit);
        return { events };
      }),
  }),

  // ============================================================
  // EDUCATION SPECIFIC ANALYTICS
  // ============================================================
  education: router({
    // Learning progress across all students (teacher/admin)
    classProgress: protectedProcedure
      .use(teacherMiddleware)
      .input(z.object({ erpSectionId: z.string() }))
      .query(async ({ input, ctx }) => {
        // Implementation would aggregate class progress
        return { progress: null };
      }),

    // Concept mastery heatmap
    masteryHeatmap: protectedProcedure
      .use(teacherMiddleware)
      .input(z.object({ erpSectionId: z.string(), subject: z.string() }))
      .query(async ({ input, ctx }) => {
        // Implementation would generate heatmap
        return { heatmap: null };
      }),

    // Homework completion rates
    homeworkCompletion: protectedProcedure
      .use(teacherMiddleware)
      .input(z.object({ erpSectionId: z.string(), dateFrom: z.date(), dateTo: z.date() }))
      .query(async ({ input, ctx }) => {
        // Implementation would calculate completion rates
        return { completion: null };
      }),

    // Battle participation
    battleParticipation: protectedProcedure
      .use(teacherMiddleware)
      .input(z.object({ erpSectionId: z.string() }))
      .query(async ({ input, ctx }) => {
        return { participation: null };
      }),
  }),
});