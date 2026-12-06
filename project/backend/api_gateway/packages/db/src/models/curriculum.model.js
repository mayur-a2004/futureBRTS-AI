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
exports.Curriculum = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const TopicSchema = new mongoose_1.Schema({
    topicId: { type: String, required: true },
    topicName: { type: String, required: true },
    topicNumber: { type: Number, required: true },
    learningObjectives: [{ type: String }],
    weightage: { type: Number, default: 10 },
    difficulty: {
        type: String,
        enum: ['EASY', 'MEDIUM', 'HARD'],
        default: 'MEDIUM'
    },
    estimatedHours: { type: Number, default: 1 },
}, { _id: false });
const ChapterSchema = new mongoose_1.Schema({
    chapterId: { type: String, required: true },
    chapterName: { type: String, required: true },
    chapterNumber: { type: Number, required: true },
    topics: [TopicSchema],
}, { _id: false });
const CurriculumSchema = new mongoose_1.Schema({
    prismaId: { type: String, unique: true, sparse: true, index: true },
    erpSchoolId: { type: String, required: true, index: true },
    board: { type: String, required: true, index: true },
    medium: { type: String, required: true, index: true },
    class: { type: String, required: true, index: true },
    subject: { type: String, required: true, index: true },
    chapters: [ChapterSchema],
    version: { type: Number, default: 1 },
    lastSyncedAt: { type: Date, default: Date.now },
}, { timestamps: true });
CurriculumSchema.plugin(mongo_1.softDeletePlugin);
CurriculumSchema.index({ erpSchoolId: 1, board: 1, medium: 1, class: 1, subject: 1 }, { unique: true });
CurriculumSchema.index({ erpSchoolId: 1, class: 1, subject: 1 });
CurriculumSchema.index({ board: 1, medium: 1, class: 1, subject: 1 });
CurriculumSchema.index({ lastSyncedAt: -1 });
CurriculumSchema.virtual('totalTopics').get(function () {
    var sum = 0;
    this.chapters.forEach(function (chapter) {
        sum += chapter.topics.length;
    });
    return sum;
});
CurriculumSchema.virtual('totalChapters').get(function () {
    return this.chapters.length;
});
CurriculumSchema.methods.getChapterById = function (chapterId) {
    return this.chapters.find(function (ch) { return ch.chapterId === chapterId; });
};
CurriculumSchema.methods.getTopicById = function (chapterId, topicId) {
    var chapter = this.chapters.find(function (ch) { return ch.chapterId === chapterId; });
    return chapter ? chapter.topics.find(function (t) { return t.topicId === topicId; }) : null;
};
CurriculumSchema.statics.findBySchoolAndSubject = function (erpSchoolId, board, medium, className, subject) {
    return this.findOne({
        erpSchoolId: erpSchoolId,
        board: board,
        medium: medium,
        class: className,
        subject: subject,
        deletedAt: null
    });
};
CurriculumSchema.statics.findBySchool = function (erpSchoolId) {
    return this.find({ erpSchoolId: erpSchoolId, deletedAt: null })
        .sort({ class: 1, subject: 1 });
};
CurriculumSchema.statics.findByClass = function (className) {
    return this.find({ class: className, deletedAt: null })
        .sort({ board: 1, medium: 1, subject: 1 });
};
CurriculumSchema.statics.getSubjectsForClass = function (className, board, medium) {
    var query = { class: className, deletedAt: null };
    if (board)
        query.board = board;
    if (medium)
        query.medium = medium;
    return this.distinct('subject', query);
};
CurriculumSchema.statics.getBoardsForClass = function (className) {
    return this.distinct('board', { class: className, deletedAt: null });
};
CurriculumSchema.statics.getMediumsForBoardAndClass = function (board, className) {
    return this.distinct('medium', { board: board, class: className, deletedAt: null });
};
exports.Curriculum = mongoose_1.default.model('Curriculum', CurriculumSchema);
exports.default = exports.Curriculum;
//# sourceMappingURL=curriculum.model.js.map