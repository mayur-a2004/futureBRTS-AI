import { initTRPC, TRPCError } from '@trpc/server';
import superjson from 'superjson';
import { ZodError } from 'zod';
import { getUserFromToken } from '@future-os/auth/jwt';
import { UserModel } from '@future-os/db/mongo';
import { logger } from '@future-os/shared/logger';
import {
  requireSchoolPremium,
  requireTeacherPremium,
  requireParentPremium,
  checkFeatureEntitlement
} from '@future-os/erp/entitlement';

export interface TRPCContext {
  user: UserContext | null;
  req: Request;
  res: Response;
}

export interface UserContext {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  persona: Persona;
  complexity: Complexity;
  language: Language;
  role: Role;
  tokenBalance: number;
  subscriptionTier: SubscriptionTier;
  permanentBrtsId?: string;
  erpRole?: ErpRole;
  erpSchoolId?: string;
}

export type Persona = 'CHILD' | 'STUDENT' | 'ADULT' | 'SENIOR' | 'EXPERT';
export type Complexity = 'SIMPLE' | 'STANDARD' | 'DEEP' | 'EXPERT';
export type Language = 'EN' | 'HI' | 'GU' | 'MR' | 'BN' | 'TA' | 'TE';
export type Role = 'STUDENT' | 'TEACHER' | 'PARENT' | 'ADMIN' | 'FOUNDER' | 'DEVELOPER';
export type SubscriptionTier = 'FREE' | 'DAY' | 'WEEK' | 'MONTHLY' | '3_MONTH' | '6_MONTH' | 'YEARLY' | 'SCHOOL_PREMIUM';
export type ErpRole = 'STUDENT' | 'TEACHER' | 'PARENT' | 'STAFF';

export async function createContext(opts: { req: Request; res: Response }): Promise<TRPCContext> {
  const { req, res } = opts;

  // Extract token from Authorization header or cookie
  const authHeader = req.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '') || req.cookies?.get('fbrts_token')?.value;

  let user: UserContext | null = null;

  if (token) {
    try {
      const decoded = await getUserFromToken(token);
      if (decoded) {
        // Fetch full user from database (MongoDB)
        const dbUser = await UserModel.findById(decoded.id).select(
          'email firstName lastName persona complexity language role tokenBalance subscriptionTier permanentBrtsId erpRole erpSchoolId'
        ).lean();

        if (dbUser) {
          user = {
            id: dbUser._id.toString(),
            email: dbUser.email,
            firstName: dbUser.firstName,
            lastName: dbUser.lastName,
            persona: dbUser.persona as Persona,
            complexity: dbUser.complexity as Complexity,
            language: dbUser.language as Language,
            role: dbUser.role as Role,
            tokenBalance: dbUser.tokenBalance,
            subscriptionTier: dbUser.subscriptionTier as SubscriptionTier,
            permanentBrtsId: dbUser.permanentBrtsId || undefined,
            erpRole: dbUser.erpRole as ErpRole | undefined,
            erpSchoolId: dbUser.erpSchoolId || undefined,
          };
        }
      }
    } catch (error) {
      logger.warn({ error }, 'Invalid token in context');
    }
  }

  return {
    user,
    req,
    res,
  };
}

const t = initTRPC.context<TRPCContext>().create({
  transformer: superjson,
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    data: {
      ...shape.data,
      zodError: error.cause instanceof ZodError ? error.cause.flatten() : null,
    },
  }),
});

export const router = t.router;
export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'Authentication required',
    });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

export const middleware = t.middleware;

// Rate limiting middleware
export const rateLimitMiddleware = t.middleware(async ({ ctx, next }) => {
  // Implementation would use Redis for distributed rate limiting
  return next();
});

// ERP Entitlement middleware - uses new ERP package
export const erpEntitlementMiddleware = requireSchoolPremium();

// Teacher-only middleware with premium check
export const teacherMiddlewareWithPremium = requireTeacherPremium();

// Parent-only middleware with premium check
export const parentMiddleware = requireParentPremium();

// Feature-specific entitlement middleware
export const featureEntitlementMiddleware = (feature: 'CLASS_TEST' | 'QUIZ_BATTLE' | 'ADAPTIVE_EXAM' | 'AI_HOMEWORK_CHECK' | 'MARKETING_OS' | 'BUILDER_OS' | 'ANALYTICS' | 'PARENT_PORTAL') =>
  t.middleware(async ({ ctx, next }) => {
    if (!ctx.user) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Authentication required' });
    }

    const entitlement = await checkFeatureEntitlement(ctx.user.id, feature);
    if (!entitlement.allowed) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: entitlement.reason || 'Feature access denied',
      });
    }

    return next({ ctx: { ...ctx, user: ctx.user } });
  });

// Teacher-only middleware
export const teacherMiddleware = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.user || (ctx.user.role !== 'TEACHER' && ctx.user.erpRole !== 'TEACHER')) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Teacher access required',
    });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

// Admin-only middleware
export const adminMiddleware = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.user || ctx.user.role !== 'ADMIN') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Admin access required',
    });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

// Founder/Developer middleware (Builder OS)
export const builderMiddleware = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.user || (ctx.user.role !== 'FOUNDER' && ctx.user.role !== 'DEVELOPER' && ctx.user.role !== 'ADMIN')) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Builder access required',
    });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

import { EconomyTransactionModel } from '@future-os/db/mongo';

// Token charge middleware
export const chargeTokensMiddleware = (amount: number) =>
  t.middleware(async ({ ctx, next }) => {
    if (!ctx.user) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Authentication required' });
    }

    if (ctx.user.tokenBalance < amount) {
      throw new TRPCError({
        code: 'PAYMENT_REQUIRED',
        message: `Insufficient tokens. Required: ${amount}, Available: ${ctx.user.tokenBalance}`,
      });
    }

    // Deduct tokens (MongoDB)
    await UserModel.findByIdAndUpdate(ctx.user.id, { $inc: { tokenBalance: -amount } });

    // Log transaction
    await EconomyTransactionModel.create({
      userId: ctx.user.id,
      type: 'TOKEN_CONSUMPTION',
      amount: -amount,
      balance: ctx.user.tokenBalance - amount,
      description: `API call charged ${amount} tokens`,
      metadata: { action: 'trpc_call' },
    });

    return next({ ctx: { ...ctx, user: { ...ctx.user, tokenBalance: ctx.user.tokenBalance - amount } } });
  });

export { TRPCError };
export { requireSchoolPremium, requireTeacherPremium, requireParentPremium, checkFeatureEntitlement } from '@future-os/erp/entitlement';