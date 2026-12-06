import { z } from 'zod';
import { router, protectedProcedure, publicProcedure, chargeTokensMiddleware } from '../context';
import { TRPCError } from '@trpc/server';
import {
  createChatSession,
  getChatSessions,
  getChatSession,
  sendMessage,
  streamMessage,
  deleteChatSession,
  pinChatSession,
  renameChatSession,
  addMessageFeedback,
} from '@future-os/chat/service';
import { generateTitle } from '@future-os/chat/utils';

export const chatRouter = router({
  // Create new chat session
  create: protectedProcedure
    .input(z.object({
      title: z.string().min(1).max(100).optional(),
      initialPrompt: z.string().optional(),
      mode: z.enum(['TUTOR', 'BUILDER', 'MARKETING', 'GENERAL']).default('TUTOR'),
      workspaceId: z.string().optional(),
      persona: z.enum(['CHILD', 'STUDENT', 'ADULT', 'SENIOR', 'EXPERT']).optional(),
    }))
    .use(chargeTokensMiddleware(1))
    .mutation(async ({ input, ctx }) => {
      const session = await createChatSession({
        userId: ctx.user.id,
        title: input.title || 'New Chat',
        mode: input.mode,
        workspaceId: input.workspaceId,
        persona: input.persona || ctx.user.persona,
        initialPrompt: input.initialPrompt,
      });
      return { session };
    }),

  // Get all chat sessions
  list: protectedProcedure
    .input(z.object({
      mode: z.enum(['TUTOR', 'BUILDER', 'MARKETING', 'GENERAL']).optional(),
      workspaceId: z.string().optional(),
      pinned: z.boolean().optional(),
      limit: z.number().min(1).max(100).default(50),
      cursor: z.string().optional(),
    }))
    .query(async ({ input, ctx }) => {
      const sessions = await getChatSessions(ctx.user.id, input);
      return { sessions };
    }),

  // Get single chat session with messages
  get: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input, ctx }) => {
      const session = await getChatSession(input.id, ctx.user.id);
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Chat session not found' });
      }
      return { session };
    }),

  // Send message (non-streaming)
  sendMessage: protectedProcedure
    .input(z.object({
      sessionId: z.string(),
      content: z.string().min(1).max(50000),
      attachments: z.array(z.object({
        type: z.enum(['image', 'pdf', 'document', 'code', 'audio', 'video']),
        url: z.string().url(),
        name: z.string(),
        size: z.number(),
        mimeType: z.string(),
        ocrText: z.string().optional(),
      })).default([]),
      metadata: z.record(z.unknown()).optional(),
    }))
    .use(chargeTokensMiddleware(5))
    .mutation(async ({ input, ctx }) => {
      const result = await sendMessage({
        sessionId: input.sessionId,
        userId: ctx.user.id,
        content: input.content,
        attachments: input.attachments,
        metadata: input.metadata,
        persona: ctx.user.persona,
        complexity: ctx.user.complexity,
        language: ctx.user.language,
      });
      return { message: result.message, artifacts: result.artifacts, suggestions: result.suggestions };
    }),

  // Stream message (SSE)
  streamMessage: protectedProcedure
    .input(z.object({
      sessionId: z.string(),
      content: z.string().min(1).max(50000),
      attachments: z.array(z.object({
        type: z.enum(['image', 'pdf', 'document', 'code', 'audio', 'video']),
        url: z.string().url(),
        name: z.string(),
        size: z.number(),
        mimeType: z.string(),
        ocrText: z.string().optional(),
      })).default([]),
    }))
    .use(chargeTokensMiddleware(5))
    .mutation(async ({ input, ctx }) => {
      // Returns a stream ID for the client to connect via SSE
      const streamId = await streamMessage({
        sessionId: input.sessionId,
        userId: ctx.user.id,
        content: input.content,
        attachments: input.attachments,
        persona: ctx.user.persona,
        complexity: ctx.user.complexity,
        language: ctx.user.language,
      });
      return { streamId };
    }),

  // Delete chat session
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      await deleteChatSession(input.id, ctx.user.id);
      return { success: true };
    }),

  // Pin/unpin chat session
  togglePin: protectedProcedure
    .input(z.object({ id: z.string(), pinned: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      await pinChatSession(input.id, ctx.user.id, input.pinned);
      return { success: true };
    }),

  // Rename chat session
  rename: protectedProcedure
    .input(z.object({ id: z.string(), title: z.string().min(1).max(100) }))
    .mutation(async ({ input, ctx }) => {
      await renameChatSession(input.id, ctx.user.id, input.title);
      return { success: true };
    }),

  // Add message feedback (thumbs up/down)
  addFeedback: protectedProcedure
    .input(z.object({
      sessionId: z.string(),
      messageId: z.string(),
      type: z.enum(['POSITIVE', 'NEGATIVE']),
      comment: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      await addMessageFeedback({
        sessionId: input.sessionId,
        messageId: input.messageId,
        userId: ctx.user.id,
        type: input.type,
        comment: input.comment,
      });
      return { success: true };
    }),

  // Generate title from first message
  generateTitle: protectedProcedure
    .input(z.object({ content: z.string() }))
    .mutation(async ({ input }) => {
      const title = await generateTitle(input.content);
      return { title };
    }),

  // Get message history for context
  getHistory: protectedProcedure
    .input(z.object({
      sessionId: z.string(),
      limit: z.number().min(1).max(100).default(20),
      before: z.string().optional(), // message ID
    }))
    .query(async ({ input, ctx }) => {
      // Implementation would fetch messages
      return { messages: [] };
    }),

  // Search messages
  search: protectedProcedure
    .input(z.object({
      query: z.string().min(1),
      mode: z.enum(['TUTOR', 'BUILDER', 'MARKETING', 'GENERAL']).optional(),
      limit: z.number().min(1).max(50).default(20),
    }))
    .query(async ({ input, ctx }) => {
      // Implementation would search across user's messages
      return { results: [] };
    }),
});