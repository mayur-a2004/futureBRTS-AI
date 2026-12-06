import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

export interface IWorkspace extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  type: 'LEARNING' | 'BUILDING' | 'RESEARCH' | 'MARKETING' | 'CHAT' | 'EDUCATION' | 'BUSINESS';
  title: string;
  description?: string;
  ownerId: mongoose.Types.ObjectId;
  context?: Record<string, unknown>;
  version: number;
  isPublic: boolean;
  yjsDocId?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const WorkspaceSchema = new Schema<IWorkspace>({
  prismaId: { type: String, required: true, unique: true, index: true },
  type: {
    type: String,
    enum: ['LEARNING', 'BUILDING', 'RESEARCH', 'MARKETING', 'CHAT', 'EDUCATION', 'BUSINESS'],
    required: true,
    index: true
  },
  title: { type: String, required: true, maxlength: 200 },
  description: { type: String, maxlength: 1000 },
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  context: { type: Schema.Types.Mixed },
  version: { type: Number, default: 1 },
  isPublic: { type: Boolean, default: false },
  yjsDocId: { type: String },
}, { timestamps: true });

WorkspaceSchema.plugin(softDeletePlugin);
WorkspaceSchema.index({ ownerId: 1, type: 1, updatedAt: -1 });
WorkspaceSchema.index({ ownerId: 1, updatedAt: -1 });

export interface IWorkspaceMember extends Document {
  _id: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
  joinedAt: Date;
}

const WorkspaceMemberSchema = new Schema<IWorkspaceMember>({
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  role: {
    type: String,
    enum: ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'],
    default: 'MEMBER'
  },
  joinedAt: { type: Date, default: Date.now },
}, { timestamps: { createdAt: 'joinedAt', updatedAt: false } });

WorkspaceMemberSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });

export interface IArtifact extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  workspaceId?: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  type: 'ZIP' | 'DOCX' | 'PDF' | 'PPTX' | 'IMAGE' | 'CHART' | 'CODE' | 'NOTE' | 'AUDIO' | 'VIDEO' | 'MARKDOWN' | 'JSON' | 'CSV' | 'ARCH_DIAGRAM' | 'SPEC_DOC' | 'TEST_REPORT';
  title: string;
  description?: string;
  s3Key: string;
  s3Bucket: string;
  mimeType: string;
  sizeBytes: number;
  metadata?: Record<string, unknown>;
  version: number;
  parentId?: mongoose.Types.ObjectId;
  generator?: string;
  prompt?: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const ArtifactSchema = new Schema<IArtifact>({
  prismaId: { type: String, required: true, unique: true, index: true },
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: {
    type: String,
    enum: ['ZIP', 'DOCX', 'PDF', 'PPTX', 'IMAGE', 'CHART', 'CODE', 'NOTE', 'AUDIO', 'VIDEO', 'MARKDOWN', 'JSON', 'CSV', 'ARCH_DIAGRAM', 'SPEC_DOC', 'TEST_REPORT'],
    required: true,
    index: true
  },
  title: { type: String, required: true, maxlength: 200 },
  description: { type: String, maxlength: 1000 },
  s3Key: { type: String, required: true },
  s3Bucket: { type: String, required: true },
  mimeType: { type: String, required: true },
  sizeBytes: { type: Number, required: true },
  metadata: { type: Schema.Types.Mixed },
  version: { type: Number, default: 1 },
  parentId: { type: Schema.Types.ObjectId, ref: 'Artifact', index: true },
  generator: { type: String, index: true },
  prompt: { type: String },
}, { timestamps: true });

ArtifactSchema.plugin(softDeletePlugin);
ArtifactSchema.index({ workspaceId: 1, createdAt: -1 });
ArtifactSchema.index({ userId: 1, type: 1, createdAt: -1 });
ArtifactSchema.index({ generator: 1, createdAt: -1 });

export interface INote extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  workspaceId?: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  title: string;
  content: string;
  contentHtml?: string;
  tags: string[];
  backlinks: mongoose.Types.ObjectId[];
  forwardLinks: mongoose.Types.ObjectId[];
  embedding?: number[];
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const NoteSchema = new Schema<INote>({
  prismaId: { type: String, required: true, unique: true, index: true },
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, maxlength: 200 },
  content: { type: String, required: true },
  contentHtml: { type: String },
  tags: [{ type: String, index: true }],
  backlinks: [{ type: Schema.Types.ObjectId, ref: 'Note' }],
  forwardLinks: [{ type: Schema.Types.ObjectId, ref: 'Note' }],
  embedding: { type: [Number] }, // pgvector would be used in Postgres
  isPublic: { type: Boolean, default: false },
}, { timestamps: true });

NoteSchema.plugin(softDeletePlugin);
NoteSchema.index({ userId: 1, createdAt: -1 });
NoteSchema.index({ workspaceId: 1, createdAt: -1 });
NoteSchema.index({ tags: 1 });

export const Workspace = mongoose.model('Workspace', WorkspaceSchema);
export const WorkspaceMember = mongoose.model('WorkspaceMember', WorkspaceMemberSchema);
export const Artifact = mongoose.model('Artifact', ArtifactSchema);
export const Note = mongoose.model('Note', NoteSchema);

export default { Workspace, WorkspaceMember, Artifact, Note };