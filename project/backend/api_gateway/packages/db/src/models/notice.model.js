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
exports.NoticeSync = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const NoticeSyncSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    noticeId: { type: String, required: true, unique: true, index: true },
    erpSchoolId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    summary: { type: String },
    category: {
        type: String,
        enum: ['ANNOUNCEMENT', 'HOLIDAY', 'EXAM', 'EVENT', 'URGENT', 'ACADEMIC', 'ADMIN', 'SPORTS', 'CULTURAL'],
        default: 'ANNOUNCEMENT',
        index: true,
    },
    priority: {
        type: String,
        enum: ['LOW', 'NORMAL', 'HIGH', 'URGENT'],
        default: 'NORMAL',
        index: true,
    },
    targetAudience: {
        type: String,
        enum: ['ALL', 'STUDENTS', 'TEACHERS', 'PARENTS', 'STAFF', 'CLASS', 'SECTION'],
        default: 'ALL',
        index: true,
    },
    targetClasses: [{ type: String }],
    targetSections: [{ type: String }],
    publishedAt: { type: Date, required: true, index: true },
    expiresAt: { type: Date, index: true },
    attachments: [{
            name: { type: String },
            url: { type: String },
            type: { type: String },
            size: { type: Number },
        }],
    authorId: { type: String },
    authorName: { type: String },
    status: {
        type: String,
        enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED', 'EXPIRED'],
        default: 'PUBLISHED',
        index: true,
    },
    isPinned: { type: Boolean, default: false, index: true },
    viewCount: { type: Number, default: 0 },
    tags: [{ type: String }],
}, { timestamps: true });
NoticeSyncSchema.plugin(mongo_1.softDeletePlugin);
// Indexes
NoticeSyncSchema.index({ erpSchoolId: 1, status: 1, publishedAt: -1 });
NoticeSyncSchema.index({ erpSchoolId: 1, targetAudience: 1, publishedAt: -1 });
NoticeSyncSchema.index({ erpSchoolId: 1, category: 1, publishedAt: -1 });
NoticeSyncSchema.index({ erpSchoolId: 1, isPinned: 1, publishedAt: -1 });
NoticeSyncSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL for expired notices
// Virtual for checking if notice is active
NoticeSyncSchema.virtual('isActive').get(function () {
    const now = new Date();
    return this.status === 'PUBLISHED' &&
        this.publishedAt <= now &&
        (!this.expiresAt || this.expiresAt > now);
});
// Methods
NoticeSyncSchema.methods.incrementViewCount = async function () {
    this.viewCount += 1;
    return this.save();
};
NoticeSyncSchema.methods.canView = function (userRole, userSections, userClasses) {
    if (this.targetAudience === 'ALL')
        return true;
    if (this.targetAudience === userRole.toUpperCase())
        return true;
    if (this.targetAudience === 'CLASS' && this.targetClasses.some(c => userClasses.includes(c)))
        return true;
    if (this.targetAudience === 'SECTION' && this.targetSections.some(s => userSections.includes(s)))
        return true;
    return false;
};
// Statics
NoticeSyncSchema.statics.findActiveForUser = function (erpSchoolId, userRole, userSections, userClasses, limit = 20) {
    const now = new Date();
    return this.find({
        erpSchoolId,
        status: 'PUBLISHED',
        publishedAt: { $lte: new Date() },
        $or: [
            { expiresAt: { $exists: false } },
            { expiresAt: null },
            { expiresAt: { $gt: new Date() } },
        ],
        $or: [
            { targetAudience: 'ALL' },
            { targetAudience: userRole.toUpperCase() },
            { targetAudience: 'CLASS', targetClasses: { $in: userClasses } },
            { targetAudience: 'SECTION', targetSections: { $in: userSections } },
        ],
        deletedAt: null,
    })
        .sort({ isPinned: -1, publishedAt: -1 })
        .limit(limit);
};
NoticeSyncSchema.statics.getPinnedNotices = function (erpSchoolId, limit = 5) {
    return this.find({
        erpSchoolId,
        isPinned: true,
        status: 'PUBLISHED',
        deletedAt: null,
    })
        .sort({ publishedAt: -1 })
        .limit(limit);
};
NoticeSyncSchema.statics.getNoticesByCategory = function (erpSchoolId, category, limit = 20) {
    return this.find({
        erpSchoolId,
        category: category.toUpperCase(),
        status: 'PUBLISHED',
        deletedAt: null,
    })
        .sort({ isPinned: -1, publishedAt: -1 })
        .limit(limit);
};
exports.NoticeSync = mongoose_1.default.model('NoticeSync', NoticeSyncSchema);
exports.default = exports.NoticeSync;
//# sourceMappingURL=notice.model.js.map