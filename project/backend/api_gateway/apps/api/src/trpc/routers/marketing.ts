import { z } from 'zod';
import { router, protectedProcedure, builderMiddleware, chargeTokensMiddleware } from '../context';
import { TRPCError } from '@trpc/server';
import {
  // Business Profile
  createBusinessProfile,
  getBusinessProfile,
  updateBusinessProfile,
  // Business Scoring
  calculateBusinessScore,
  getBusinessScore,
  // Predictions
  createPrediction,
  getPredictions,
  getPrediction,
  // Competitors
  addCompetitor,
  getCompetitors,
  updateCompetitor,
  deleteCompetitor,
  refreshCompetitorData,
  // Campaigns (Meta/Google Ads)
  createCampaign,
  getCampaigns,
  getCampaign,
  updateCampaign,
  launchCampaign,
  pauseCampaign,
  getCampaignPerformance,
  // Meta Ads
  createMetaCampaign,
  getMetaAdAccounts,
  generateMetaCreatives,
  // Google Ads
  createGoogleCampaign,
  getGoogleAdsAccounts,
  generateGoogleKeywords,
  generateGoogleAdCopy,
  // SEO
  researchKeywords,
  getKeywordClusters,
  createContentCalendar,
  getContentCalendar,
  findBacklinkOpportunities,
} from '@future-os/marketing/service';

export const marketingRouter = router({
  // ============================================================
  // BUSINESS PROFILE
  // ============================================================
  profile: router({
    create: protectedProcedure
      .input(z.object({
        name: z.string().min(1).max(100),
        industry: z.string(),
        naicsCode: z.string().optional(),
        stage: z.enum(['IDEA', 'MVP', 'TRACTION', 'SCALE', 'EXIT']).default('IDEA'),
        businessModel: z.enum(['SAAS', 'MARKETPLACE', 'ECOMMERCE', 'SERVICE', 'PLATFORM', 'AGENCY']),
        mrr: z.number().default(0),
        arr: z.number().default(0),
        cac: z.number().default(0),
        ltv: z.number().default(0),
        churnRate: z.number().default(0),
        nrr: z.number().default(0),
        activeUsers: z.number().default(0),
      }))
      .mutation(async ({ input, ctx }) => {
        const profile = await createBusinessProfile({ ...input, userId: ctx.user.id });
        return { profile };
      }),

    get: protectedProcedure
      .query(async ({ ctx }) => {
        const profile = await getBusinessProfile(ctx.user.id);
        return { profile };
      }),

    update: protectedProcedure
      .input(z.object({
        name: z.string().optional(),
        industry: z.string().optional(),
        stage: z.enum(['IDEA', 'MVP', 'TRACTION', 'SCALE', 'EXIT']).optional(),
        businessModel: z.enum(['SAAS', 'MARKETPLACE', 'ECOMMERCE', 'SERVICE', 'PLATFORM', 'AGENCY']).optional(),
        mrr: z.number().optional(),
        arr: z.number().optional(),
        cac: z.number().optional(),
        ltv: z.number().optional(),
        churnRate: z.number().optional(),
        nrr: z.number().optional(),
        activeUsers: z.number().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const profile = await updateBusinessProfile(ctx.user.id, input);
        return { profile };
      }),
  }),

  // ============================================================
  // BUSINESS INTELLIGENCE & SCORING
  // ============================================================
  intelligence: router({
    // Calculate business score
    calculateScore: protectedProcedure
      .mutation(async ({ ctx }) => {
        const score = await calculateBusinessScore(ctx.user.id);
        return { score };
      }),

    getScore: protectedProcedure
      .query(async ({ ctx }) => {
        const score = await getBusinessScore(ctx.user.id);
        return { score };
      }),

    // Predictions
    createPrediction: protectedProcedure
      .input(z.object({
        type: z.enum(['REVENUE_FORECAST', 'CHURN_RISK', 'FUNDING_PROBABILITY', 'FEATURE_IMPACT', 'CAC_TREND', 'LTV_TREND']),
        horizon: z.number().min(1).max(365),
        features: z.record(z.unknown()).optional(),
      }))
      .use(chargeTokensMiddleware(20))
      .mutation(async ({ input, ctx }) => {
        const prediction = await createPrediction({ ...input, userId: ctx.user.id });
        return { prediction };
      }),

    getPredictions: protectedProcedure
      .input(z.object({
        type: z.enum(['REVENUE_FORECAST', 'CHURN_RISK', 'FUNDING_PROBABILITY', 'FEATURE_IMPACT', 'CAC_TREND', 'LTV_TREND']).optional(),
        active: z.boolean().optional(),
      }))
      .query(async ({ input, ctx }) => {
        const predictions = await getPredictions(ctx.user.id, input);
        return { predictions };
      }),

    getPrediction: protectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        const prediction = await getPrediction(input.id, ctx.user.id);
        if (!prediction) throw new TRPCError({ code: 'NOT_FOUND', message: 'Prediction not found' });
        return { prediction };
      }),

    // Dashboard data
    getDashboard: protectedProcedure
      .query(async ({ ctx }) => {
        // Aggregates score, predictions, metrics
        return { dashboard: null };
      }),
  }),

  // ============================================================
  // COMPETITOR WATCH
  // ============================================================
  competitors: router({
    add: protectedProcedure
      .input(z.object({
        name: z.string().min(1).max(100),
        website: z.string().url().optional(),
        description: z.string().optional(),
        alertThreshold: z.object({
          trafficChange: z.number().optional(),
          keywordGain: z.number().optional(),
          newBacklinks: z.number().optional(),
        }).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const competitor = await addCompetitor({ ...input, userId: ctx.user.id });
        return { competitor };
      }),

    list: protectedProcedure
      .query(async ({ ctx }) => {
        const competitors = await getCompetitors(ctx.user.id);
        return { competitors };
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.string(),
        name: z.string().optional(),
        website: z.string().optional(),
        description: z.string().optional(),
        alertThreshold: z.record(z.unknown()).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        const competitor = await updateCompetitor(id, ctx.user.id, data);
        return { competitor };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        await deleteCompetitor(input.id, ctx.user.id);
        return { success: true };
      }),

    refresh: protectedProcedure
      .input(z.object({ id: z.string() }))
      .use(chargeTokensMiddleware(10))
      .mutation(async ({ input, ctx }) => {
        const data = await refreshCompetitorData(input.id, ctx.user.id);
        return { data };
      }),

    // Get comparison report
    compare: protectedProcedure
      .input(z.object({ competitorIds: z.array(z.string()) }))
      .query(async ({ input, ctx }) => {
        // Implementation would generate comparison
        return { comparison: null };
      }),
  }),

  // ============================================================
  // CAMPAIGNS (Meta/Google Ads)
  // ============================================================
  campaigns: router({
    create: protectedProcedure
      .input(z.object({
        platform: z.enum(['META', 'GOOGLE', 'LINKEDIN', 'TWITTER', 'TIKTOK']),
        name: z.string().min(1).max(100),
        objective: z.string(),
        dailyBudget: z.number().min(1),
        targeting: z.record(z.unknown()).optional(),
        adCreatives: z.record(z.unknown()).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const campaign = await createCampaign({ ...input, userId: ctx.user.id });
        return { campaign };
      }),

    list: protectedProcedure
      .input(z.object({
        platform: z.enum(['META', 'GOOGLE', 'LINKEDIN', 'TWITTER', 'TIKTOK']).optional(),
        status: z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED']).optional(),
      }))
      .query(async ({ input, ctx }) => {
        const campaigns = await getCampaigns(ctx.user.id, input);
        return { campaigns };
      }),

    get: protectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        const campaign = await getCampaign(input.id, ctx.user.id);
        if (!campaign) throw new TRPCError({ code: 'NOT_FOUND', message: 'Campaign not found' });
        return { campaign };
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.string(),
        name: z.string().optional(),
        dailyBudget: z.number().optional(),
        targeting: z.record(z.unknown()).optional(),
        adCreatives: z.record(z.unknown()).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        const campaign = await updateCampaign(id, ctx.user.id, data);
        return { campaign };
      }),

    launch: protectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const campaign = await launchCampaign(input.id, ctx.user.id);
        return { campaign };
      }),

    pause: protectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const campaign = await pauseCampaign(input.id, ctx.user.id);
        return { campaign };
      }),

    performance: protectedProcedure
      .input(z.object({
        id: z.string(),
        dateFrom: z.date().optional(),
        dateTo: z.date().optional(),
      }))
      .query(async ({ input, ctx }) => {
        const performance = await getCampaignPerformance(input.id, ctx.user.id, input);
        return { performance };
      }),
  }),

  // ============================================================
  // META ADS SPECIFIC
  // ============================================================
  meta: router({
    getAdAccounts: protectedProcedure
      .query(async ({ ctx }) => {
        const accounts = await getMetaAdAccounts(ctx.user.id);
        return { accounts };
      }),

    createCampaign: protectedProcedure
      .input(z.object({
        adAccountId: z.string(),
        name: z.string(),
        objective: z.enum(['BRAND_AWARENESS', 'REACH', 'TRAFFIC', 'ENGAGEMENT', 'APP_INSTALLS', 'VIDEO_VIEWS', 'LEAD_GENERATION', 'MESSAGES', 'CONVERSIONS', 'CATALOG_SALES', 'STORE_TRAFFIC']),
        dailyBudget: z.number(),
        targeting: z.record(z.unknown()),
        creatives: z.array(z.object({
          type: z.enum(['IMAGE', 'VIDEO', 'CAROUSEL', 'COLLECTION']),
          headline: z.string(),
          primaryText: z.string(),
          description: z.string().optional(),
          imageUrl: z.string().url().optional(),
          videoUrl: z.string().url().optional(),
          callToAction: z.string().optional(),
        })),
      }))
      .mutation(async ({ input, ctx }) => {
        // Implementation would use Meta Marketing API
        return { campaignId: '' };
      }),

    generateCreatives: protectedProcedure
      .input(z.object({
        productDescription: z.string(),
        targetAudience: z.string(),
        brandGuidelines: z.record(z.unknown()).optional(),
        count: z.number().min(1).max(10).default(5),
      }))
      .use(chargeTokensMiddleware(30))
      .mutation(async ({ input, ctx }) => {
        const creatives = await generateMetaCreatives(input);
        return { creatives };
      }),
  }),

  // ============================================================
  // GOOGLE ADS SPECIFIC
  // ============================================================
  google: router({
    getAccounts: protectedProcedure
      .query(async ({ ctx }) => {
        const accounts = await getGoogleAdsAccounts(ctx.user.id);
        return { accounts };
      }),

    createCampaign: protectedProcedure
      .input(z.object({
        customerId: z.string(),
        name: z.string(),
        type: z.enum(['SEARCH', 'DISPLAY', 'VIDEO', 'SHOPPING', 'APP', 'SMART', 'PERFORMANCE_MAX']),
        budget: z.number(),
        biddingStrategy: z.enum(['MANUAL_CPC', 'ENHANCED_CPC', 'TARGET_CPA', 'TARGET_ROAS', 'MAXIMIZE_CONVERSIONS', 'MAXIMIZE_CONVERSION_VALUE']),
        targeting: z.record(z.unknown()),
      }))
      .mutation(async ({ input, ctx }) => {
        // Implementation would use Google Ads API
        return { campaignId: '' };
      }),

    generateKeywords: protectedProcedure
      .input(z.object({
        website: z.string().url(),
        productDescription: z.string(),
        targetLocations: z.array(z.string()).default(['India']),
        language: z.string().default('en'),
        count: z.number().min(10).max(200).default(50),
      }))
      .use(chargeTokensMiddleware(20))
      .mutation(async ({ input, ctx }) => {
        const keywords = await generateGoogleKeywords(input);
        return { keywords };
      }),

    generateAdCopy: protectedProcedure
      .input(z.object({
        keywords: z.array(z.string()),
        productDescription: z.string(),
        uniqueSellingPoints: z.array(z.string()),
        count: z.number().min(3).max(20).default(10),
      }))
      .use(chargeTokensMiddleware(20))
      .mutation(async ({ input, ctx }) => {
        const adCopy = await generateGoogleAdCopy(input);
        return { adCopy };
      }),
  }),

  // ============================================================
  // SEO
  // ============================================================
  seo: router({
    researchKeywords: protectedProcedure
      .input(z.object({
        seedKeywords: z.array(z.string()).min(1).max(10),
        targetCountry: z.string().default('IN'),
        language: z.string().default('en'),
        includeQuestions: z.boolean().default(true),
        includeRelated: z.boolean().default(true),
      }))
      .use(chargeTokensMiddleware(20))
      .mutation(async ({ input, ctx }) => {
        const results = await researchKeywords(input);
        return { keywords: results };
      }),

    getClusters: protectedProcedure
      .input(z.object({ projectId: z.string().optional() }))
      .query(async ({ input, ctx }) => {
        const clusters = await getKeywordClusters(ctx.user.id, input.projectId);
        return { clusters };
      }),

    createContentCalendar: protectedProcedure
      .input(z.object({
        keywords: z.array(z.string()),
        publishingFrequency: z.enum(['DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY']),
        contentTypes: z.array(z.enum(['BLOG', 'VIDEO', 'INFOGRAPHIC', 'CASE_STUDY', 'WHITEPAPER'])).default(['BLOG']),
        weeks: z.number().min(1).max(52).default(12),
      }))
      .use(chargeTokensMiddleware(20))
      .mutation(async ({ input, ctx }) => {
        const calendar = await createContentCalendar({ ...input, userId: ctx.user.id });
        return { calendar };
      }),

    getContentCalendar: protectedProcedure
      .query(async ({ ctx }) => {
        const calendar = await getContentCalendar(ctx.user.id);
        return { calendar };
      }),

    findBacklinks: protectedProcedure
      .input(z.object({
        competitorUrls: z.array(z.string().url()).min(1).max(10),
        minDomainAuthority: z.number().default(30),
      }))
      .use(chargeTokensMiddleware(30))
      .mutation(async ({ input, ctx }) => {
        const opportunities = await findBacklinkOpportunities(input);
        return { opportunities };
      }),
  }),
});