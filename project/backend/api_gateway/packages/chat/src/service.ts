import { ChatSession, ChatMessage, ChatArtifact } from '@future-os/db/mongo';
import { Types } from 'mongoose';

export interface CreateChatSessionInput {
  userId: string;
  title?: string;
  initialPrompt?: string;
  mode: 'TUTOR' | 'BUILDER' | 'MARKETING' | 'GENERAL';
  workspaceId?: string;
  persona: 'CHILD' | 'STUDENT' | 'ADULT' | 'SENIOR' | 'EXPERT';
  complexity?: 'SIMPLE' | 'STANDARD' | 'DEEP' | 'EXPERT';
  language?: 'EN' | 'HI' | 'GU' | 'MR' | 'BN' | 'TA' | 'TE';
}

export interface SendMessageInput {
  sessionId: string;
  userId: string;
  content: string;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL';
  model?: string;
  tokensUsed?: number;
  latencyMs?: number;
  attachments?: Array<{
    type: 'image' | 'pdf' | 'document' | 'code' | 'audio' | 'video';
    url: string;
    name: string;
    size: number;
    mimeType: string;
    ocrText?: string;
  }>;
}

export async function createChatSession(input: CreateChatSessionInput) {
  const session = await ChatSession.create({
    userId: new Types.ObjectId(input.userId),
    workspaceId: input.workspaceId ? new Types.ObjectId(input.workspaceId) : undefined,
    title: input.title || 'New Chat',
    persona: input.persona,
    complexity: input.complexity || 'STANDARD',
    language: input.language || 'EN',
    mode: input.mode,
    context: {},
    isPinned: false,
    isArchived: false,
    messageCount: 0,
  });

  if (input.initialPrompt) {
    await ChatMessage.create({
      sessionId: session._id,
      role: 'USER',
      content: input.initialPrompt,
      tokensUsed: 0,
      model: 'system',
      latencyMs: 0,
    });
    session.messageCount = 1;
    session.lastMessageAt = new Date();
    await session.save();
  }

  return session;
}

export async function getChatSessions(userId: string, options?: {
  workspaceId?: string;
  mode?: 'TUTOR' | 'BUILDER' | 'MARKETING' | 'GENERAL';
  isPinned?: boolean;
  isArchived?: boolean;
  limit?: number;
  offset?: number;
}) {
  const query: any = { userId: new Types.ObjectId(userId) };

  if (options?.workspaceId) {
    query.workspaceId = new Types.ObjectId(options.workspaceId);
  }
  if (options?.mode) {
    query.mode = options.mode;
  }
  if (options?.isPinned !== undefined) {
    query.isPinned = options.isPinned;
  }
  if (options?.isArchived !== undefined) {
    query.isArchived = options.isArchived;
  }

  const sessions = await ChatSession.find(query)
    .sort({ isPinned: -1, lastMessageAt: -1, updatedAt: -1 })
    .skip(options?.offset || 0)
    .limit(options?.limit || 20)
    .lean();

  const total = await ChatSession.countDocuments(query);

  return { sessions, total };
}

export async function getChatSession(sessionId: string, userId: string) {
  const session = await ChatSession.findOne({
    _id: new Types.ObjectId(sessionId),
    userId: new Types.ObjectId(userId),
  }).lean();

  if (!session) {
    return null;
  }

  const messages = await ChatMessage.find({ sessionId: new Types.ObjectId(sessionId) })
    .sort({ createdAt: 1 })
    .lean();

  const artifacts = await ChatArtifact.find({ sessionId: new Types.ObjectId(sessionId) })
    .sort({ position: 1 })
    .populate('artifactId')
    .lean();

  return { session, messages, artifacts };
}

export async function sendMessage(input: SendMessageInput) {
  const session = await ChatSession.findById(new Types.ObjectId(input.sessionId));
  if (!session) {
    throw new Error('Session not found');
  }

  if (session.userId.toString() !== input.userId) {
    throw new Error('Unauthorized');
  }

  const message = await ChatMessage.create({
    sessionId: new Types.ObjectId(input.sessionId),
    role: input.role,
    content: input.content,
    model: input.model || 'unknown',
    tokensUsed: input.tokensUsed || 0,
    latencyMs: input.latencyMs || 0,
    attachments: input.attachments || [],
  });

  session.messageCount += 1;
  session.lastMessageAt = new Date();
  await session.save();

  return { message, session };
}

export async function streamMessage(input: SendMessageInput) {
  // For now, just call sendMessage
  // In production, this would stream the response
  return sendMessage(input);
}

export async function deleteChatSession(sessionId: string, userId: string) {
  const session = await ChatSession.findOneAndDelete({
    _id: new Types.ObjectId(sessionId),
    userId: new Types.ObjectId(userId),
  });

  if (session) {
    await ChatMessage.deleteMany({ sessionId: new Types.ObjectId(sessionId) });
    await ChatArtifact.deleteMany({ sessionId: new Types.ObjectId(sessionId) });
  }

  return !!session;
}

export async function pinChatSession(sessionId: string, userId: string, pin: boolean) {
  const session = await ChatSession.findOneAndUpdate(
    { _id: new Types.ObjectId(sessionId), userId: new Types.ObjectId(userId) },
    { isPinned: pin },
    { new: true }
  ).lean();

  return session;
}

export async function renameChatSession(sessionId: string, userId: string, title: string) {
  const session = await ChatSession.findOneAndUpdate(
    { _id: new Types.ObjectId(sessionId), userId: new Types.ObjectId(userId) },
    { title },
    { new: true }
  ).lean();

  return session;
}

export async function addMessageFeedback(messageId: string, userId: string, feedback: 'POSITIVE' | 'NEGATIVE', comment?: string) {
  const message = await ChatMessage.findOneAndUpdate(
    { _id: new Types.ObjectId(messageId) },
    { feedback, feedbackComment: comment },
    { new: true }
  ).lean();

  return message;
}

export async function getChatAnalytics(userId: string) {
  const sessions = await ChatSession.find({ userId: new Types.ObjectId(userId) }).lean();
  const totalMessages = sessions.reduce((sum, s) => sum + s.messageCount, 0);
  const totalSessions = sessions.length;
  const modes = sessions.reduce((acc, s) => {
    acc[s.mode] = (acc[s.mode] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return { totalSessions, totalMessages, modes };
}