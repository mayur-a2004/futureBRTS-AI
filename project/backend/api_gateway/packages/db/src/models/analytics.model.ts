import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

// ============================================================
// ANALYTICS EVENT
// ============================================================

export interface IAnalyticsEvent extends Document {
  _id: mongoose.Types.ObjectId;
  eventId: string; // Replaces prismaId - unique event identifier
  userId?: mongoose.Types.ObjectId;
  eventName: string;
  properties?: Record<string, unknown>;
  sessionId?: string;
  workspaceId?: mongoose.Types.ObjectId;
  projectId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const AnalyticsEventSchema = new Schema<IAnalyticsEvent>({
  eventId: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  eventName: { type: String, required: true, index: true },
  properties: { type: Schema.Types.Mixed },
  sessionId: { type: String, index: true },
  workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', index: true },
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

AnalyticsEventSchema.index({ userId: 1, createdAt: -1 });
AnalyticsEventSchema.index({ eventName: 1, createdAt: -1 });
AnalyticsEventSchema.index({ sessionId: 1 });
AnalyticsEventSchema.index({ workspaceId: 1, createdAt: -1 });

// ============================================================
// FUNNEL
// ============================================================

export interface IFunnel extends Document {
  _id: mongoose.Types.ObjectId;
  funnelId: string; // Replaces prismaId
  userId: mongoose.Types.ObjectId;
  name: string;
  steps: Array<{
    eventName: string;
    properties?: Record<string, unknown>;
    order: number;
  }>;
  windowMinutes: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const FunnelSchema = new Schema<IFunnel>({
  funnelId: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, maxlength: 200 },
  steps: [{
    eventName: { type: String, required: true },
    properties: { type: Schema.Types.Mixed },
    order: { type: Number, required: true },
  }],
  windowMinutes: { type: Number, default: 1440 },
}, { timestamps: true });

FunnelSchema.plugin(softDeletePlugin);
FunnelSchema.index({ userId: 1, createdAt: -1 });

// ============================================================
// CUSTOM DASHBOARD
// ============================================================

export interface ICustomDashboard extends Document {
  _id: mongoose.Types.ObjectId;
  dashboardId: string; // Replaces prismaId
  userId: mongoose.Types.ObjectId;
  name: string;
  description?: string;
  layout: Array<{
    widgetId: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }>;
  widgets: Array<{
    id: string;
    type: 'LINE_CHART' | 'BAR_CHART' | 'PIE_CHART' | 'METRIC' | 'TABLE' | 'FUNNEL' | 'RETENTION' | 'HEATMAP';
    title: string;
    query: Record<string, unknown>;
    visualization?: Record<string, unknown>;
  }>;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const CustomDashboardSchema = new Schema<ICustomDashboard>({
  dashboardId: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, maxlength: 200 },
  description: { type: String, maxlength: 1000 },
  layout: [{
    widgetId: { type: String, required: true },
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    w: { type: Number, required: true },
    h: { type: Number, required: true },
  }],
  widgets: [{
    id: { type: String, required: true },
    type: {
      type: String,
      enum: ['LINE_CHART', 'BAR_CHART', 'PIE_CHART', 'METRIC', 'TABLE', 'FUNNEL', 'RETENTION', 'HEATMAP'],
      required: true
    },
    title: { type: String, required: true },
    query: { type: Schema.Types.Mixed, required: true },
    visualization: { type: Schema.Types.Mixed },
  }],
  isPublic: { type: Boolean, default: false },
}, { timestamps: true });

CustomDashboardSchema.plugin(softDeletePlugin);
CustomDashboardSchema.index({ userId: 1, createdAt: -1 });

export const AnalyticsEvent = mongoose.model('AnalyticsEvent', AnalyticsEventSchema);
export const Funnel = mongoose.model('Funnel', FunnelSchema);
export const CustomDashboard = mongoose.model('CustomDashboard', CustomDashboardSchema);

export default { AnalyticsEvent, Funnel, CustomDashboard };