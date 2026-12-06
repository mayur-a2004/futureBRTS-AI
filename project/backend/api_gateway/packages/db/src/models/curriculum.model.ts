import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

/**
 * Curriculum Cache Model
 * Stores curriculum data synced from ERP for offline access
 */
export interface ICurriculum extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  erpSchoolId: string;
  board: string;
  medium: string;
  class: string;
  subject: string;
  chapters: Array<{
    chapterId: string;
    chapterName: string;
    chapterNumber: number;
    topics: Array<{
      topicId: string;
      topicName: string;
      topicNumber: number;
      learningObjectives: string[];
      weightage: number;
      difficulty: 'EASY' | 'MEDIUM' | 'HARD';
      estimatedHours: number;
    }>;
  }>;
  version: number;
  lastSyncedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const TopicSchema = new Schema({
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

const ChapterSchema = new Schema({
  chapterId: { type: String, required: true },
  chapterName: { type: String, required: true },
  chapterNumber: { type: Number, required: true },
  topics: [TopicSchema],
}, { _id: false });

const CurriculumSchema = new Schema({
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

CurriculumSchema.plugin(softDeletePlugin);

CurriculumSchema.index({ erpSchoolId: 1, board: 1, medium: 1, class: 1, subject: 1 }, { unique: true });
CurriculumSchema.index({ erpSchoolId: 1, class: 1, subject: 1 });
CurriculumSchema.index({ board: 1, medium: 1, class: 1, subject: 1 });
CurriculumSchema.index({ lastSyncedAt: -1 });

CurriculumSchema.virtual('totalTopics').get(function() {
  var sum = 0;
  this.chapters.forEach(function(chapter) {
    sum += chapter.topics.length;
  });
  return sum;
});

CurriculumSchema.virtual('totalChapters').get(function() {
  return this.chapters.length;
});

CurriculumSchema.methods.getChapterById = function(chapterId) {
  return this.chapters.find(function(ch) { return ch.chapterId === chapterId; });
};

CurriculumSchema.methods.getTopicById = function(chapterId, topicId) {
  var chapter = this.chapters.find(function(ch) { return ch.chapterId === chapterId; });
  return chapter ? chapter.topics.find(function(t) { return t.topicId === topicId; }) : null;
};

CurriculumSchema.statics.findBySchoolAndSubject = function(erpSchoolId, board, medium, className, subject) {
  return this.findOne({
    erpSchoolId: erpSchoolId,
    board: board,
    medium: medium,
    class: className,
    subject: subject,
    deletedAt: null
  });
};

CurriculumSchema.statics.findBySchool = function(erpSchoolId) {
  return this.find({ erpSchoolId: erpSchoolId, deletedAt: null })
    .sort({ class: 1, subject: 1 });
};

CurriculumSchema.statics.findByClass = function(className) {
  return this.find({ class: className, deletedAt: null })
    .sort({ board: 1, medium: 1, subject: 1 });
};

CurriculumSchema.statics.getSubjectsForClass = function(className, board, medium) {
  var query = { class: className, deletedAt: null };
  if (board) query.board = board;
  if (medium) query.medium = medium;
  return this.distinct('subject', query);
};

CurriculumSchema.statics.getBoardsForClass = function(className) {
  return this.distinct('board', { class: className, deletedAt: null });
};

CurriculumSchema.statics.getMediumsForBoardAndClass = function(board, className) {
  return this.distinct('medium', { board: board, class: className, deletedAt: null });
};

export const Curriculum = mongoose.model('Curriculum', CurriculumSchema);
export default Curriculum;