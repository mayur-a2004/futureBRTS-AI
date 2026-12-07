import mongoose, { Schema, Document } from 'mongoose';

export interface ICurriculumSync extends Document {
    // Source identification
    source: 'DIKSHA' | 'NCERT' | 'CBSE' | 'GSEB' | 'UPMSP' | 'MAHARASHTRA' | 'BIHAR' | 'NIOS' | 'CISCE' | 'OTHER';
    sourceUrl: string;
    sourceIdentifier: string; // DIKSHA content ID, NCERT PDF URL, board syllabus PDF URL

    // Curriculum metadata
    board: string;
    medium: string; // english, hindi, gujarati, marathi, etc.
    class: string; // 1-12
    subject: string; // mathematics, science, english, hindi, etc.
    academicYear: string; // e.g., "2026-27"

    // Content
    chapters: ICurriculumChapter[];
    rawContentHash: string; // Hash of source content for change detection
    extractedAt: Date;
    extractedBy: 'DIKSHA_API' | 'PDF_PARSE' | 'HTML_SCRAPE' | 'OCR' | 'MANUAL';

    // Verification
    status: 'PENDING' | 'OFFICIAL' | 'VERIFIED' | 'PARTIAL' | 'MISMATCH' | 'NOT_AVAILABLE'; // OFFICIAL = as the board published it on DIKSHA
    textbookName?: string;
    singleClass?: boolean;
    publisher?: string;
    publishedAt?: Date;
    verifiedAt?: Date;
    verifiedBy?: string;
    mismatchDetails?: string;
    alternativeSources?: mongoose.Types.ObjectId[]; // Other sources for same board/medium/class/subject

    // Versioning
    version: number; // Incremented on each sync
    previousVersionId?: mongoose.Types.ObjectId;
    effectiveFrom: Date; // When this curriculum becomes active
    effectiveUntil?: Date; // When next version takes effect

    // Metadata
    language: string; // Primary language of content
    totalChapters: number;
    totalTopics: number;
    isActive: boolean;
    lastCheckedAt: Date;
    lastSyncAt?: Date;
    errorCount: number;
    lastError?: string;
}

export interface ICurriculumChapter {
    chapterNumber: number;
    chapterId: string; // Unique ID from source (e.g., DIKSHA chapter ID)
    title: string;
    titleLocal?: string; // Localized title (Hindi, Gujarati, etc.)
    topics: ICurriculumTopic[];
    sourceRef: {
        documentUrl: string; // Exact URL in source
        pageStart?: number;
        pageEnd?: number;
        sectionId?: string; // DIKSHA section ID
    };
    order: number;
    isOptional?: boolean;
    estimatedHours?: number;
}

export interface ICurriculumTopic {
    topicId: string;
    title: string;
    titleLocal?: string;
    subTopics?: string[];
    learningOutcomes?: string[];
    sourceRef: {
        documentUrl: string;
        sectionId?: string;
    };
    order: number;
}

const CurriculumTopicSchema = new Schema({
    topicId: { type: String, required: true },
    title: { type: String, required: true },
    titleLocal: { type: String },
    subTopics: [{ type: String }],
    learningOutcomes: [{ type: String }],
    sourceRef: {
        documentUrl: { type: String, required: true },
        sectionId: { type: String }
    },
    order: { type: Number, required: true }
}, { _id: false });

const CurriculumChapterSchema = new Schema({
    chapterNumber: { type: Number, required: true },
    chapterId: { type: String, required: true },
    title: { type: String, required: true },
    titleLocal: { type: String },
    topics: [CurriculumTopicSchema],
    sourceRef: {
        documentUrl: { type: String, required: true },
        pageStart: { type: Number },
        pageEnd: { type: Number },
        sectionId: { type: String }
    },
    order: { type: Number, required: true },
    isOptional: { type: Boolean, default: false },
    estimatedHours: { type: Number }
}, { _id: false });

const CurriculumSyncSchema = new Schema({
    source: {
        type: String,
        enum: ['DIKSHA', 'NCERT', 'CBSE', 'GSEB', 'UPMSP', 'MAHARASHTRA', 'BIHAR', 'NIOS', 'CISCE', 'OTHER'],
        required: true,
        index: true
    },
    sourceUrl: { type: String, required: true },
    sourceIdentifier: { type: String, required: true, index: true },

    board: { type: String, required: true, index: true },
    medium: { type: String, required: true, index: true },
    class: { type: String, required: true, index: true },
    subject: { type: String, required: true, index: true },
    academicYear: { type: String, required: true, index: true },

    chapters: [CurriculumChapterSchema],
    rawContentHash: { type: String, required: true },
    extractedAt: { type: Date, default: Date.now },
    extractedBy: {
        type: String,
        enum: ['DIKSHA_API', 'PDF_PARSE', 'HTML_SCRAPE', 'OCR', 'MANUAL'],
        required: true
    },

    status: {
        type: String,
        enum: ['PENDING', 'OFFICIAL', 'VERIFIED', 'PARTIAL', 'MISMATCH', 'NOT_AVAILABLE'],
        default: 'PENDING',
        index: true
    },
    textbookName: { type: String, default: '' },
    singleClass: { type: Boolean, default: false },   // the book is for one class and one subject (the class textbook)
    publisher: { type: String, default: '' },
    publishedAt: { type: Date },
    verifiedAt: { type: Date },
    verifiedBy: { type: String },
    mismatchDetails: { type: String },
    alternativeSources: [{ type: Schema.Types.ObjectId, ref: 'CurriculumSync' }],

    version: { type: Number, default: 1 },
    previousVersionId: { type: Schema.Types.ObjectId, ref: 'CurriculumSync' },
    effectiveFrom: { type: Date, required: true, index: true },
    effectiveUntil: { type: Date },

    language: { type: String, required: true },
    totalChapters: { type: Number, default: 0 },
    totalTopics: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    lastCheckedAt: { type: Date, default: Date.now },
    lastSyncAt: { type: Date },
    errorCount: { type: Number, default: 0 },
    lastError: { type: String }
}, {
    timestamps: true
});

// Compound indexes for getCurriculum queries
CurriculumSyncSchema.index({ board: 1, medium: 1, class: 1, subject: 1, isActive: 1, effectiveFrom: 1 });
CurriculumSyncSchema.index({ source: 1, sourceIdentifier: 1, version: 1 }, { unique: true }); // one row per version of a book

CurriculumSyncSchema.pre('save', function(next) {
    this.totalChapters = this.chapters.length;
    this.totalTopics = this.chapters.reduce((sum, ch) => sum + ch.topics.length, 0);
    next();
});

export default mongoose.model<ICurriculumSync>('CurriculumSync', CurriculumSyncSchema);