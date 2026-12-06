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
exports.ChatArtifact = exports.ChatMessage = exports.ChatSession = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const ChatSessionSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workspaceId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Workspace', index: true },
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
    context: { type: mongoose_1.Schema.Types.Mixed },
    isPinned: { type: Boolean, default: false, index: true },
    isArchived: { type: Boolean, default: false },
    messageCount: { type: Number, default: 0 },
    lastMessageAt: { type: Date, index: true },
}, { timestamps: true });
ChatSessionSchema.plugin(mongo_1.softDeletePlugin);
ChatSessionSchema.index({ userId: 1, updatedAt: -1 });
ChatSessionSchema.index({ userId: 1, isPinned: -1, updatedAt: -1 });
ChatSessionSchema.index({ workspaceId: 1, updatedAt: -1 });
exports.ChatSession = mongoose_1.default.model('ChatSession', ChatSessionSchema);
const ChatMessageSchema = new mongoose_1.Schema({
    sessionId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'ChatSession', required: true, index: true },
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
    artifacts: [{ type: mongoose_1.Schema.Types.ObjectId, ref: 'Artifact' }],
}, { timestamps: { createdAt: true, updatedAt: false } });
ChatMessageSchema.index({ sessionId: 1, createdAt: 1 });
ChatMessageSchema.index({ createdAt: -1 });
exports.ChatMessage = mongoose_1.default.model('ChatMessage', ChatMessageSchema);
const ChatArtifactSchema = new mongoose_1.Schema({
    sessionId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'ChatSession', required: true, index: true },
    messageId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'ChatMessage', index: true },
    artifactId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Artifact', required: true },
    position: { type: Number, default: 0 },
}, { timestamps: { createdAt: true, updatedAt: false } });
ChatArtifactSchema.index({ sessionId: 1, position: 1 });
exports.ChatArtifact = mongoose_1.default.model('ChatArtifact', ChatArtifactSchema);
exports.default = { ChatSession: exports.ChatSession, ChatMessage: exports.ChatMessage, ChatArtifact: exports.ChatArtifact };
//# sourceMappingURL=chat.model.js.map