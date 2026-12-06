import mongoose, { Schema, Document } from 'mongoose';

// ── THE SEGMENTS, THE CAMPAIGNS AND THE WORKFLOWS OF THE PLATFORM ─────────────
// The admin of the platform works with three things: the segments (a group of people that the
// rules pick), the campaigns (a message to a segment) and the workflows (a chain of steps that
// runs itself). They are records of the platform, so they live in the database and the admin
// screens read them from here. Nothing is written in a page of the frontend.

export interface IAdminSegment extends Document {
  key: string;
  name: string;
  description: string;
  rules: Array<{ field: string; operator: string; value: any }>;
  isDynamic: boolean;
  userCount: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const AdminSegmentSchema = new Schema<IAdminSegment>(
  {
    key: { type: String, required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    rules: {
      type: [
        {
          field: { type: String, required: true },
          operator: { type: String, required: true },
          value: { type: Schema.Types.Mixed, default: '' },
        },
      ],
      default: [],
    },
    isDynamic: { type: Boolean, default: true },
    userCount: { type: Number, default: 0 },
    createdBy: { type: String, default: '' },
  },
  { timestamps: true }
);

export interface IAdminCampaign extends Document {
  key: string;
  name: string;
  type: 'email' | 'push' | 'sms' | 'whatsapp' | 'in_app';
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'paused' | 'failed';
  segmentKey: string;
  subject: string;
  body: string;
  scheduledAt: Date | null;
  sentAt: Date | null;
  sentCount: number;
  openCount: number;
  clickCount: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const AdminCampaignSchema = new Schema<IAdminCampaign>(
  {
    key: { type: String, required: true, index: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['email', 'push', 'sms', 'whatsapp', 'in_app'], default: 'email' },
    status: { type: String, enum: ['draft', 'scheduled', 'sending', 'sent', 'paused', 'failed'], default: 'draft' },
    segmentKey: { type: String, default: '' },
    subject: { type: String, default: '' },
    body: { type: String, default: '' },
    scheduledAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    sentCount: { type: Number, default: 0 },
    openCount: { type: Number, default: 0 },
    clickCount: { type: Number, default: 0 },
    createdBy: { type: String, default: '' },
  },
  { timestamps: true }
);

export interface IAdminWorkflow extends Document {
  key: string;
  name: string;
  description: string;
  status: 'active' | 'paused' | 'draft' | 'archived';
  category: string;
  trigger: string;
  /** The graph of the workflow: the nodes (the steps) and the edges (what follows what). */
  nodes: Array<{ id: string; type: string; name: string; position: { x: number; y: number }; config: any; inputs: string[]; outputs: string[] }>;
  edges: Array<{ id: string; source: string; target: string; sourceHandle?: string; targetHandle?: string }>;
  triggers: Array<{ type: string; config: any }>;
  steps: Array<{ order: number; action: string; config: any }>;
  schedule: string;
  nextRun: Date | null;
  runCount: number;
  successCount: number;
  failureCount: number;
  lastRunAt: Date | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const AdminWorkflowSchema = new Schema<IAdminWorkflow>(
  {
    key: { type: String, required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    status: { type: String, enum: ['active', 'paused', 'draft', 'archived'], default: 'draft' },
    category: { type: String, default: '' },
    trigger: { type: String, default: '' },
    nodes: {
      type: [
        {
          id: { type: String, required: true },
          type: { type: String, required: true },
          name: { type: String, default: '' },
          position: { x: { type: Number, default: 0 }, y: { type: Number, default: 0 } },
          config: { type: Schema.Types.Mixed, default: {} },
          inputs: { type: [String], default: [] },
          outputs: { type: [String], default: [] },
        },
      ],
      default: [],
    },
    edges: {
      type: [
        {
          id: { type: String, required: true },
          source: { type: String, required: true },
          target: { type: String, required: true },
          sourceHandle: { type: String, default: '' },
          targetHandle: { type: String, default: '' },
        },
      ],
      default: [],
    },
    triggers: {
      type: [
        {
          type: { type: String, required: true },
          config: { type: Schema.Types.Mixed, default: {} },
        },
      ],
      default: [],
    },
    schedule: { type: String, default: '' },
    nextRun: { type: Date, default: null },
    steps: {
      type: [
        {
          order: { type: Number, default: 0 },
          action: { type: String, required: true },
          config: { type: Schema.Types.Mixed, default: {} },
        },
      ],
      default: [],
    },
    runCount: { type: Number, default: 0 },
    successCount: { type: Number, default: 0 },
    failureCount: { type: Number, default: 0 },
    lastRunAt: { type: Date, default: null },
    createdBy: { type: String, default: '' },
  },
  { timestamps: true }
);

export const AdminSegmentModel =
  (mongoose.models.AdminSegment as mongoose.Model<IAdminSegment>) ||
  mongoose.model<IAdminSegment>('AdminSegment', AdminSegmentSchema);

export const AdminCampaignModel =
  (mongoose.models.AdminCampaign as mongoose.Model<IAdminCampaign>) ||
  mongoose.model<IAdminCampaign>('AdminCampaign', AdminCampaignSchema);

export const AdminWorkflowModel =
  (mongoose.models.AdminWorkflow as mongoose.Model<IAdminWorkflow>) ||
  mongoose.model<IAdminWorkflow>('AdminWorkflow', AdminWorkflowSchema);
