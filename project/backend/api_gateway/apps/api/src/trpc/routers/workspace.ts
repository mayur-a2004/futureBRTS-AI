import { z } from 'zod';
import { router, protectedProcedure, adminMiddleware, chargeTokensMiddleware } from '../context';
import { TRPCError } from '@trpc/server';
import {
  createWorkspace,
  getWorkspaces,
  getWorkspace,
  updateWorkspace,
  deleteWorkspace,
  addWorkspaceMember,
  removeWorkspaceMember,
  updateMemberRole,
  getWorkspaceArtifacts,
  createWorkspaceArtifact,
  forkWorkspace,
} from '@future-os/workspace/service';
import { yjsDocManager } from '@future-os/workspace/yjs';

export const workspaceRouter = router({
  // Create workspace
  create: protectedProcedure
    .input(z.object({
      title: z.string().min(1).max(100),
      description: z.string().max(500).optional(),
      type: z.enum(['LEARNING', 'BUILDING', 'RESEARCH', 'MARKETING', 'CHAT', 'EDUCATION', 'BUSINESS']),
      isPublic: z.boolean().default(false),
      initialContext: z.record(z.unknown()).optional(),
    }))
    .use(chargeTokensMiddleware(10))
    .mutation(async ({ input, ctx }) => {
      const workspace = await createWorkspace({
        ownerId: ctx.user.id,
        ...input,
      });
      return { workspace };
    }),

  // List user's workspaces
  list: protectedProcedure
    .input(z.object({
      type: z.enum(['LEARNING', 'BUILDING', 'RESEARCH', 'MARKETING', 'CHAT', 'EDUCATION', 'BUSINESS']).optional(),
      limit: z.number().min(1).max(100).default(50),
      cursor: z.string().optional(),
    }))
    .query(async ({ input, ctx }) => {
      const workspaces = await getWorkspaces(ctx.user.id, input);
      return { workspaces };
    }),

  // Get workspace with full context
  get: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input, ctx }) => {
      const workspace = await getWorkspace(input.id, ctx.user.id);
      if (!workspace) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Workspace not found' });
      }
      return { workspace };
    }),

  // Update workspace
  update: protectedProcedure
    .input(z.object({
      id: z.string(),
      title: z.string().min(1).max(100).optional(),
      description: z.string().max(500).optional(),
      isPublic: z.boolean().optional(),
      context: z.record(z.unknown()).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const { id, ...data } = input;
      const workspace = await updateWorkspace(id, ctx.user.id, data);
      return { workspace };
    }),

  // Delete workspace
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      await deleteWorkspace(input.id, ctx.user.id);
      return { success: true };
    }),

  // Fork workspace (create copy)
  fork: protectedProcedure
    .input(z.object({
      id: z.string(),
      title: z.string().min(1).max(100),
    }))
    .use(chargeTokensMiddleware(10))
    .mutation(async ({ input, ctx }) => {
      const workspace = await forkWorkspace(input.id, ctx.user.id, input.title);
      return { workspace };
    }),

  // Member management
  addMember: protectedProcedure
    .input(z.object({
      workspaceId: z.string(),
      userId: z.string(),
      role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']).default('MEMBER'),
    }))
    .mutation(async ({ input, ctx }) => {
      const member = await addWorkspaceMember(input.workspaceId, input.userId, input.role, ctx.user.id);
      return { member };
    }),

  removeMember: protectedProcedure
    .input(z.object({
      workspaceId: z.string(),
      userId: z.string(),
    }))
    .mutation(async ({ input, ctx }) => {
      await removeWorkspaceMember(input.workspaceId, input.userId, ctx.user.id);
      return { success: true };
    }),

  updateMemberRole: protectedProcedure
    .input(z.object({
      workspaceId: z.string(),
      userId: z.string(),
      role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']),
    }))
    .mutation(async ({ input, ctx }) => {
      await updateMemberRole(input.workspaceId, input.userId, input.role, ctx.user.id);
      return { success: true };
    }),

  // Artifacts
  getArtifacts: protectedProcedure
    .input(z.object({
      workspaceId: z.string(),
      type: z.enum(['ZIP', 'DOCX', 'PDF', 'PPTX', 'IMAGE', 'CHART', 'CODE', 'NOTE', 'AUDIO', 'VIDEO', 'MARKDOWN', 'JSON', 'CSV', 'ARCH_DIAGRAM', 'SPEC_DOC', 'TEST_REPORT']).optional(),
      limit: z.number().min(1).max(100).default(50),
    }))
    .query(async ({ input, ctx }) => {
      const artifacts = await getWorkspaceArtifacts(input.workspaceId, ctx.user.id, input);
      return { artifacts };
    }),

  createArtifact: protectedProcedure
    .input(z.object({
      workspaceId: z.string(),
      type: z.enum(['ZIP', 'DOCX', 'PDF', 'PPTX', 'IMAGE', 'CHART', 'CODE', 'NOTE', 'AUDIO', 'VIDEO', 'MARKDOWN', 'JSON', 'CSV', 'ARCH_DIAGRAM', 'SPEC_DOC', 'TEST_REPORT']),
      title: z.string().min(1).max(200),
      description: z.string().max(1000).optional(),
      s3Key: z.string(),
      s3Bucket: z.string(),
      mimeType: z.string(),
      sizeBytes: z.number(),
      metadata: z.record(z.unknown()).optional(),
      generator: z.string().optional(),
      prompt: z.string().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const artifact = await createWorkspaceArtifact({ ...input, userId: ctx.user.id });
      return { artifact };
    }),

  // Yjs document for collaborative editing
  getYjsDoc: protectedProcedure
    .input(z.object({ workspaceId: z.string() }))
    .query(async ({ input, ctx }) => {
      const doc = await yjsDocManager.getOrCreate(input.workspaceId);
      const state = doc.getStateVector();
      return { state: Array.from(state) };
    }),

  // Push Yjs updates
  pushYjsUpdate: protectedProcedure
    .input(z.object({
      workspaceId: z.string(),
      update: z.instanceof(Uint8Array),
    }))
    .mutation(async ({ input, ctx }) => {
      await yjsDocManager.applyUpdate(input.workspaceId, input.update);
      return { success: true };
    }),

  // Get workspace activity
  getActivity: protectedProcedure
    .input(z.object({
      workspaceId: z.string(),
      limit: z.number().min(1).max(100).default(50),
    }))
    .query(async ({ input, ctx }) => {
      // Implementation would fetch activity log
      return { activities: [] };
    }),

  // Export workspace
  export: protectedProcedure
    .input(z.object({ workspaceId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      // Implementation would create export package
      return { downloadUrl: '' };
    }),

  // Import workspace
  import: protectedProcedure
    .input(z.object({ fileUrl: z.string().url() }))
    .use(chargeTokensMiddleware(20))
    .mutation(async ({ input, ctx }) => {
      // Implementation would import workspace from file
      return { workspace: null };
    }),
});