import { z } from 'zod';
import { router, protectedProcedure, publicProcedure, adminMiddleware } from '../context';
import { TRPCError } from '@trpc/server';
import {
  // Balance & Transactions
  getBalance,
  getTransactions,
  // Token Packages
  getTokenPackages,
  purchaseTokens,
  // Subscriptions
  getSubscriptionPlans,
  subscribe,
  cancelSubscription,
  getCurrentSubscription,
  // Rewards
  claimDailyReward,
  getStreakRewards,
  claimStreakReward,
  // Referrals
  getReferralCode,
  getReferralStats,
  // Admin
  adjustBalance,
  getEconomyStats,
  getAllTransactions,
} from '@future-os/economy/service';

export const economyRouter = router({
  // ============================================================
  // BALANCE & TRANSACTIONS
  // ============================================================
  balance: router({
    get: protectedProcedure
      .query(async ({ ctx }) => {
        const balance = await getBalance(ctx.user.id);
        return { balance };
      }),

    getTransactions: protectedProcedure
      .input(z.object({
        type: z.enum(['TOKEN_PURCHASE', 'TOKEN_CONSUMPTION', 'SUBSCRIPTION', 'REFUND', 'BONUS', 'REFERRAL', 'DAILY_LOGIN', 'STREAK_BONUS', 'CHAT_MESSAGE', 'EXAM_ATTEMPT', 'QUIZ_BATTLE', 'BUILDER_GENERATION', 'MARKETING_CAMPAIGN', 'AI_CHECK', 'DOCUMENT_GENERATION']).optional(),
        dateFrom: z.date().optional(),
        dateTo: z.date().optional(),
        limit: z.number().default(50),
        cursor: z.string().optional(),
      }))
      .query(async ({ input, ctx }) => {
        const transactions = await getTransactions(ctx.user.id, input);
        return { transactions };
      }),
  }),

  // ============================================================
  // TOKEN PURCHASES
  // ============================================================
  tokens: router({
    getPackages: publicProcedure
      .query(async () => {
        const packages = await getTokenPackages();
        return { packages };
      }),

    purchase: protectedProcedure
      .input(z.object({
        packageId: z.string(),
        paymentMethodId: z.string().optional(), // Stripe payment method
        promoCode: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const result = await purchaseTokens(ctx.user.id, input);
        if (!result.success) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
        }
        return { transaction: result.transaction, tokensAdded: result.tokensAdded };
      }),

    // Get purchase history
    getHistory: protectedProcedure
      .input(z.object({ limit: z.number().default(20) }))
      .query(async ({ input, ctx }) => {
        const history = await getTransactions(ctx.user.id, { type: 'TOKEN_PURCHASE', limit: input.limit });
        return { history: history.transactions };
      }),
  }),

  // ============================================================
  // SUBSCRIPTIONS
  // ============================================================
  subscription: router({
    getPlans: publicProcedure
      .query(async () => {
        const plans = await getSubscriptionPlans();
        return { plans };
      }),

    getCurrent: protectedProcedure
      .query(async ({ ctx }) => {
        const subscription = await getCurrentSubscription(ctx.user.id);
        return { subscription };
      }),

    subscribe: protectedProcedure
      .input(z.object({
        planId: z.string(),
        paymentMethodId: z.string(),
        promoCode: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const result = await subscribe(ctx.user.id, input);
        if (!result.success) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
        }
        return { subscription: result.subscription };
      }),

    cancel: protectedProcedure
      .input(z.object({ cancelAtPeriodEnd: z.boolean().default(true) }))
      .mutation(async ({ input, ctx }) => {
        const result = await cancelSubscription(ctx.user.id, input.cancelAtPeriodEnd);
        return { subscription: result.subscription };
      }),

    // Upgrade/downgrade
    changePlan: protectedProcedure
      .input(z.object({ planId: z.string(), prorationBehavior: z.enum(['CREATE_PRORATION', 'NONE', 'ALWAYS_INVOICE']).default('CREATE_PRORATION') }))
      .mutation(async ({ input, ctx }) => {
        // Implementation would change plan
        return { success: true };
      }),

    // Get billing history
    getBillingHistory: protectedProcedure
      .input(z.object({ limit: z.number().default(20) }))
      .query(async ({ input, ctx }) => {
        const history = await getTransactions(ctx.user.id, { type: 'SUBSCRIPTION', limit: input.limit });
        return { history: history.transactions };
      }),
  }),

  // ============================================================
  // REWARDS
  // ============================================================
  rewards: router({
    // Daily login reward
    claimDaily: protectedProcedure
      .mutation(async ({ ctx }) => {
        const result = await claimDailyReward(ctx.user.id);
        if (!result.success) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
        }
        return { reward: result.reward, streak: result.streak };
      }),

    // Get streak info
    getStreak: protectedProcedure
      .query(async ({ ctx }) => {
        const streak = await getStreakRewards(ctx.user.id);
        return { streak };
      }),

    // Claim streak milestone reward
    claimStreakMilestone: protectedProcedure
      .input(z.object({ milestoneDay: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const result = await claimStreakReward(ctx.user.id, input.milestoneDay);
        if (!result.success) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
        }
        return { reward: result.reward };
      }),

    // Referral program
    getReferralCode: protectedProcedure
      .query(async ({ ctx }) => {
        const code = await getReferralCode(ctx.user.id);
        return { code };
      }),

    getReferralStats: protectedProcedure
      .query(async ({ ctx }) => {
        const stats = await getReferralStats(ctx.user.id);
        return { stats };
      }),

    // Leaderboard
    getLeaderboard: protectedProcedure
      .input(z.object({ type: z.enum(['TOKENS', 'STREAK', 'REFERRALS']).default('TOKENS'), limit: z.number().default(100) }))
      .query(async ({ input }) => {
        // Implementation would fetch leaderboard
        return { leaderboard: [] };
      }),
  }),

  // ============================================================
  // ADMIN ECONOMY
  // ============================================================
  admin: router({
    adjustBalance: adminMiddleware
      .input(z.object({
        userId: z.string(),
        amount: z.number(), // Positive or negative
        reason: z.string(),
        type: z.enum(['TOKEN_PURCHASE', 'TOKEN_CONSUMPTION', 'SUBSCRIPTION', 'REFUND', 'BONUS', 'REFERRAL', 'DAILY_LOGIN', 'STREAK_BONUS', 'CHAT_MESSAGE', 'EXAM_ATTEMPT', 'QUIZ_BATTLE', 'BUILDER_GENERATION', 'MARKETING_CAMPAIGN', 'AI_CHECK', 'DOCUMENT_GENERATION']),
      }))
      .mutation(async ({ input }) => {
        // Implementation would adjust balance
        return { success: true };
      }),

    getStats: adminMiddleware
      .query(async () => {
        const stats = await getEconomyStats();
        return { stats };
      }),

    getAllTransactions: adminMiddleware
      .input(z.object({
        userId: z.string().optional(),
        type: z.string().optional(),
        dateFrom: z.date().optional(),
        dateTo: z.date().optional(),
        limit: z.number().default(100),
      }))
      .query(async ({ input }) => {
        const transactions = await getAllTransactions(input);
        return { transactions };
      }),

    // Revenue analytics
    getRevenueAnalytics: adminMiddleware
      .input(z.object({
        dateFrom: z.date(),
        dateTo: z.date(),
        groupBy: z.enum(['DAY', 'WEEK', 'MONTH']).default('DAY'),
      }))
      .query(async ({ input }) => {
        // Implementation would calculate revenue
        return { analytics: null };
      }),

    // Token cost configuration
    updateTokenCosts: adminMiddleware
      .input(z.object({
        action: z.string(),
        cost: z.number().min(0),
      }))
      .mutation(async ({ input }) => {
        // Implementation would update system settings
        return { success: true };
      }),

    // Get token costs
    getTokenCosts: adminMiddleware
      .query(async () => {
        // Implementation would fetch all token costs
        return { costs: {} };
      }),
  }),
});