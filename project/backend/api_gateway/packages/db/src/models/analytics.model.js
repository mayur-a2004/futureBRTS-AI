"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.CustomDashboard = exports.Funnel = exports.AnalyticsEvent = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const AnalyticsEventSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', index: true },
    eventName: { type: String, required: true, index: true },
    properties: { type: mongoose_1.Schema.Types.Mixed },
    sessionId: { type: String, index: true },
    workspaceId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Workspace', index: true },
    projectId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Project', index: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
AnalyticsEventSchema.index({ userId: 1, createdAt: -1 });
AnalyticsEventSchema.index({ eventName: 1, createdAt: -1 });
AnalyticsEventSchema.index({ sessionId: 1 });
AnalyticsEventSchema.index({ workspaceId: 1, createdAt: -1 });
const FunnelSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, maxlength: 200 },
    steps: [{
            eventName: { type: String, required: true },
            properties: { type: mongoose_1.Schema.Types.Mixed },
            order: { type: Number, required: true },
        }],
    windowMinutes: { type: Number, default: 1440 },
}, { timestamps: true });
FunnelSchema.plugin(mongo_1.softDeletePlugin);
FunnelSchema.index({ userId: 1, createdAt: -1 });
const CustomDashboardSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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
            query: { type: mongoose_1.Schema.Types.Mixed, required: true },
            visualization: { type: mongoose_1.Schema.Types.Mixed },
        }],
    isPublic: { type: Boolean, default: false },
}, { timestamps: true });
CustomDashboardSchema.plugin(mongo_1.softDeletePlugin);
CustomDashboardSchema.index({ userId: 1, createdAt: -1 });
exports.AnalyticsEvent = mongoose_1.default.model('AnalyticsEvent', AnalyticsEventSchema);
exports.Funnel = mongoose_1.default.model('Funnel', FunnelSchema);
exports.CustomDashboard = mongoose_1.default.model('CustomDashboard', CustomDashboardSchema);
exports.default = { AnalyticsEvent: exports.AnalyticsEvent, Funnel: exports.Funnel, CustomDashboard: exports.CustomDashboard };
//# sourceMappingURL=analytics.model.js.map