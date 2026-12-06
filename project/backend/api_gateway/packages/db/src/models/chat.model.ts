import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

export interface IChatSession extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  userId: mongoose.Types.ObjectId;
  workspaceId?: mongoose.Types.ObjectId;
  title: string;
  persona: 'CHILD' | 'STUDENT' | 'ADULT' | 'SENIOR' | 'EXPERT';
  complexity: 'SIMPLE' | 'STANDARD' | 'DEEP' | 'EXPERT';
  language: 'EN' | 'HI' | 'GU' | 'MR' | 'BN' | 'TA' | 'TE';
  mode: 'TUTOR' | 'BUILDER' | 'MARKETING' | 'GENERAL';
  context?: Record<string, unknown>;
  isPinned: boolean;
  isArchived: boolean;
  messageCount: number;
  lastMessageAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const ChatSessionSchema = new Schema<IChatSession>({
  prismaId: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', index: true },
  title: { type: String, required: true, maxlength: 200 },
  persona: {
    type: String,
    enum: ['CHILD', 'STUDENT', 'ADULT', 'SENIOR', 'EXPERT'],
    default: 'STUDENT'
  },
  complexity: {
    type: String,
    enum: ['SIMPLE', 'STANDARD', 'DEEP', 'EXPERT'],
    default: 'STANDARD'
  },
  language: {
    type: String,
    enum: ['EN', 'HI', 'GU', 'MR', 'BN', 'TA', 'TE'],
    default: 'EN'
  },
  mode: {
    type: String,
    enum: ['TUTOR', 'BUILDER', 'MARKETING', 'GENERAL'],
    default: 'TUTOR'
  },
  context: { type: Schema.Types.Mixed },
  isPinned: { type: Boolean, default: false, index: true },
  isArchived: { type: Boolean, default: false },
  messageCount: { type: Number, default: 0 },
  lastMessageAt: { type: Date, index: true },
}, { timestamps: true });

ChatSessionSchema.plugin(softDeletePlugin);
ChatSessionSchema.index({ userId: 1, updatedAt: -1 });
ChatSessionSchema.index({ userId: 1, isPinned: -1, updatedAt: -1 });
ChatSessionSchema.index({ workspaceId: 1, updatedAt: -1 });

export const ChatSession = mongoose.model<IChatSession>('ChatSession', ChatSessionSchema);

export interface IChatMessage extends Document {
  _id: mongoose.Types.ObjectId;
  sessionId: mongoose.Types.ObjectId;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL';
  content: string;
  contentHtml?: string;
  attachments?: Array<{
    type: 'image' | 'pdf' | 'document' | 'code' | 'audio' | 'video';
    url: string;
    name: string;
    size: number;
    mimeType: string;
    ocrText?: string;
  }>;
  tokensUsed: number;
  model: string;
  latencyMs: number;
  feedback?: 'POSITIVE' | 'NEGATIVE';
  feedbackComment?: string;
  artifacts?: mongoose.Types.ObjectId[];
  createdAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>({
  sessionId: { type: Schema.Types.ObjectId, ref: 'ChatSession', required: true, index: true },
  role: {
    type: String,
    enum: ['USER', 'ASSISTANT', 'SYSTEM', 'TOOL'],
    required: true
  },
  content: { type: String, required: true },
  contentHtml: { type: String },
  attachments: [{
    type: {
      type: String,
      enum: ['image', 'pdf', 'document', 'code', 'audio', 'video']
    },
    url: { type: String },
    name: { type: String },
    size: { type: Number },
    mimeType: { type: String },
    ocrText: { type: String },
  }],
  tokensUsed: { type: Number, default: 0 },
  model: { type: String },
  latencyMs: { type: Number },
  feedback: { type: String, enum: ['POSITIVE', 'NEGATIVE'] },
  feedbackComment: { type: String },
  artifacts: [{ type: Schema.Types.ObjectId, ref: 'Artifact' }],
}, { timestamps: { createdAt: true, updatedAt: false } });

ChatMessageSchema.index({ sessionId: 1, createdAt: 1 });
ChatMessageSchema.index({ createdAt: -1 });

export const ChatMessage = mongoose.model<IChatMessage>('ChatMessage', ChatMessageSchema);

export interface IChatArtifact extends Document {
  _id: mongoose.Types.ObjectId;
  sessionId: mongoose.Types.ObjectId;
  messageId?: mongoose.Types.ObjectId;
  artifactId: mongoose.Types.ObjectId;
  position: number;
  createdAt: Date;
}

const ChatArtifactSchema = new Schema<IChatArtifact>({
  sessionId: { type: Schema.Types.ObjectId, ref: 'ChatSession', required: true, index: true },
  messageId: { type: Schema.Types.ObjectId, ref: 'ChatMessage', index: true },
  artifactId: { type: Schema.Types.ObjectId, ref: 'Artifact', required: true },
  position: { type: Number, default: 0 },
}, { timestamps: { createdAt: true, updatedAt: false } });

ChatArtifactSchema.index({ sessionId: 1, position: 1 });

export const ChatArtifact = mongoose.model<IChatArtifact>('ChatArtifact', ChatArtifactSchema);

export default { ChatSession, ChatMessage, ChatArtifact };