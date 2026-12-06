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
exports.Note = exports.Artifact = exports.WorkspaceMember = exports.Workspace = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const WorkspaceSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    type: {
        type: String,
        enum: ['LEARNING', 'BUILDING', 'RESEARCH', 'MARKETING', 'CHAT', 'EDUCATION', 'BUSINESS'],
        required: true,
        index: true
    },
    title: { type: String, required: true, maxlength: 200 },
    description: { type: String, maxlength: 1000 },
    ownerId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    context: { type: mongoose_1.Schema.Types.Mixed },
    version: { type: Number, default: 1 },
    isPublic: { type: Boolean, default: false },
    yjsDocId: { type: String },
}, { timestamps: true });
WorkspaceSchema.plugin(mongo_1.softDeletePlugin);
WorkspaceSchema.index({ ownerId: 1, type: 1, updatedAt: -1 });
WorkspaceSchema.index({ ownerId: 1, updatedAt: -1 });
const WorkspaceMemberSchema = new mongoose_1.Schema({
    workspaceId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: {
        type: String,
        enum: ['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'],
        default: 'MEMBER'
    },
    joinedAt: { type: Date, default: Date.now },
}, { timestamps: { createdAt: 'joinedAt', updatedAt: false } });
WorkspaceMemberSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });
const ArtifactSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    workspaceId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Workspace', index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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
    metadata: { type: mongoose_1.Schema.Types.Mixed },
    version: { type: Number, default: 1 },
    parentId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Artifact', index: true },
    generator: { type: String, index: true },
    prompt: { type: String },
}, { timestamps: true });
ArtifactSchema.plugin(mongo_1.softDeletePlugin);
ArtifactSchema.index({ workspaceId: 1, createdAt: -1 });
ArtifactSchema.index({ userId: 1, type: 1, createdAt: -1 });
ArtifactSchema.index({ generator: 1, createdAt: -1 });
const NoteSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    workspaceId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'Workspace', index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, maxlength: 200 },
    content: { type: String, required: true },
    contentHtml: { type: String },
    tags: [{ type: String, index: true }],
    backlinks: [{ type: mongoose_1.Schema.Types.ObjectId, ref: 'Note' }],
    forwardLinks: [{ type: mongoose_1.Schema.Types.ObjectId, ref: 'Note' }],
    embedding: { type: [Number] }, // pgvector would be used in Postgres
    isPublic: { type: Boolean, default: false },
}, { timestamps: true });
NoteSchema.plugin(mongo_1.softDeletePlugin);
NoteSchema.index({ userId: 1, createdAt: -1 });
NoteSchema.index({ workspaceId: 1, createdAt: -1 });
NoteSchema.index({ tags: 1 });
exports.Workspace = mongoose_1.default.model('Workspace', WorkspaceSchema);
exports.WorkspaceMember = mongoose_1.default.model('WorkspaceMember', WorkspaceMemberSchema);
exports.Artifact = mongoose_1.default.model('Artifact', ArtifactSchema);
exports.Note = mongoose_1.default.model('Note', NoteSchema);
exports.default = { Workspace: exports.Workspace, WorkspaceMember: exports.WorkspaceMember, Artifact: exports.Artifact, Note: exports.Note };
//# sourceMappingURL=workspace.model.js.map