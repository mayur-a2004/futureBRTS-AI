import { z } from 'zod';
import { router, publicProcedure, protectedProcedure, TRPCError } from '../context';
import {
  registerUser,
  loginUser,
  refreshTokens,
  logoutUser,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
  resendVerificationEmail,
  enableMFA,
  disableMFA,
  verifyMFA,
  generateBackupCodes,
  updateUserProfile,
} from '@future-os/auth/service';
import { setAuthCookies, clearAuthCookies } from '@future-os/auth/cookies';
import { detectPersona } from '@future-os/auth/persona';
import { SessionModel, UserModel } from '@future-os/db/mongo';

export const authRouter = router({
  // Register new user
  register: publicProcedure
    .input(z.object({
      email: z.string().email(),
      password: z.string().min(8).max(128),
      firstName: z.string().min(1).max(50),
      lastName: z.string().min(1).max(50),
      age: z.number().min(5).max(120).optional(),
      language: z.enum(['EN', 'HI', 'GU', 'MR', 'BN', 'TA', 'TE']).default('EN'),
      role: z.enum(['STUDENT', 'TEACHER', 'PARENT', 'FOUNDER', 'DEVELOPER']).default('STUDENT'),
      inviteCode: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const result = await registerUser(input);
      if (!result.success) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
      }

      // Set auth cookies
      setAuthCookies(ctx.res, result.accessToken!, result.refreshToken!);

      // Detect initial persona
      const persona = await detectPersona(result.user!.id);

      return { user: result.user, persona };
    }),

  // Login user
  login: publicProcedure
    .input(z.object({
      email: z.string().email(),
      password: z.string(),
      rememberMe: z.boolean().default(false),
      mfaCode: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const result = await loginUser(input);
      if (!result.success) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: result.error });
      }

      setAuthCookies(ctx.res, result.accessToken!, result.refreshToken!, input.rememberMe);

      const persona = await detectPersona(result.user!.id);

      return { user: result.user, persona };
    }),

  // Refresh access token
  refresh: publicProcedure
    .mutation(async ({ ctx }) => {
      const refreshToken = ctx.req.cookies?.get('fbrts_refresh')?.value;
      if (!refreshToken) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'No refresh token' });
      }

      const result = await refreshTokens(refreshToken);
      if (!result.success) {
        clearAuthCookies(ctx.res);
        throw new TRPCError({ code: 'UNAUTHORIZED', message: result.error });
      }

      setAuthCookies(ctx.res, result.accessToken!, result.refreshToken!);

      return { success: true };
    }),

  // Logout
  logout: protectedProcedure
    .mutation(async ({ ctx }) => {
      await logoutUser(ctx.user.id);
      clearAuthCookies(ctx.res);
      return { success: true };
    }),

  // Get current user
  me: protectedProcedure
    .query(async ({ ctx }) => {
      return { user: ctx.user };
    }),

  // Update profile
  updateProfile: protectedProcedure
    .input(z.object({
      firstName: z.string().min(1).max(50).optional(),
      lastName: z.string().min(1).max(50).optional(),
      age: z.number().min(5).max(120).optional(),
      language: z.enum(['EN', 'HI', 'GU', 'MR', 'BN', 'TA', 'TE']).optional(),
      persona: z.enum(['CHILD', 'STUDENT', 'ADULT', 'SENIOR', 'EXPERT']).optional(),
      complexity: z.enum(['SIMPLE', 'STANDARD', 'DEEP', 'EXPERT']).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const user = await updateUserProfile(ctx.user.id, input);
      return { user };
    }),

  // Request password reset
  requestPasswordReset: publicProcedure
    .input(z.object({ email: z.string().email() }))
    .mutation(async ({ input }) => {
      const result = await requestPasswordReset(input.email);
      if (!result.success) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
      }
      return { success: true };
    }),

  // Reset password
  resetPassword: publicProcedure
    .input(z.object({
      token: z.string(),
      password: z.string().min(8).max(128),
    }))
    .mutation(async ({ input }) => {
      const result = await resetPassword(input.token, input.password);
      if (!result.success) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
      }
      return { success: true };
    }),

  // Verify email
  verifyEmail: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input }) => {
      const result = await verifyEmail(input.token);
      if (!result.success) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
      }
      return { success: true };
    }),

  // Resend verification email
  resendVerification: protectedProcedure
    .mutation(async ({ ctx }) => {
      const result = await resendVerificationEmail(ctx.user.id);
      if (!result.success) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
      }
      return { success: true };
    }),

  // MFA: Enable
  enableMFA: protectedProcedure
    .mutation(async ({ ctx }) => {
      const result = await enableMFA(ctx.user.id);
      if (!result.success) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
      }
      return { secret: result.secret, qrCode: result.qrCode, backupCodes: result.backupCodes };
    }),

  // MFA: Verify and enable
  verifyMFA: protectedProcedure
    .input(z.object({ code: z.string().length(6) }))
    .mutation(async ({ input, ctx }) => {
      const result = await verifyMFA(ctx.user.id, input.code);
      if (!result.success) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
      }
      return { success: true, backupCodes: result.backupCodes };
    }),

  // MFA: Disable
  disableMFA: protectedProcedure
    .input(z.object({ password: z.string(), code: z.string().length(6) }))
    .mutation(async ({ input, ctx }) => {
      const result = await disableMFA(ctx.user.id, input.password, input.code);
      if (!result.success) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
      }
      return { success: true };
    }),

  // MFA: Generate new backup codes
  generateBackupCodes: protectedProcedure
    .mutation(async ({ ctx }) => {
      const result = await generateBackupCodes(ctx.user.id);
      if (!result.success) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.error });
      }
      return { backupCodes: result.backupCodes };
    }),

  // Social login (Google/GitHub)
  socialLogin: publicProcedure
    .input(z.object({
      provider: z.enum(['GOOGLE', 'GITHUB']),
      code: z.string(),
      redirectUri: z.string().url(),
    }))
    .mutation(async ({ input, ctx }) => {
      // Implementation would exchange code for token, get user info, create/link account
      throw new TRPCError({ code: 'NOT_IMPLEMENTED', message: 'Social login coming soon' });
    }),

  // Get session info
  session: protectedProcedure
    .query(async ({ ctx }) => {
      const sessions = await SessionModel.find({
        userId: ctx.user.id,
        expiresAt: { $gt: new Date() },
      }).select('id deviceInfo ipAddress lastActiveAt createdAt').sort({ lastActiveAt: -1 }).lean();
      return { sessions };
    }),

  // Revoke session
  revokeSession: protectedProcedure
    .input(z.object({ sessionId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      await SessionModel.deleteMany({
        _id: input.sessionId,
        userId: ctx.user.id,
      });
      return { success: true };
    }),

  // Revoke all other sessions
  revokeAllSessions: protectedProcedure
    .mutation(async ({ ctx }) => {
      const currentSessionId = ctx.req.cookies?.get('fbrts_session')?.value;
      await SessionModel.deleteMany({
        userId: ctx.user.id,
        _id: { $ne: currentSessionId },
      });
      return { success: true };
    }),
});