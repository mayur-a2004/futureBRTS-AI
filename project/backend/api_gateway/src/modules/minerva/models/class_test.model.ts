import mongoose, { Schema, Document } from 'mongoose';

export interface IClassTest extends Document {
    teacherId: mongoose.Types.ObjectId;
    blueprint: any; // ExamBlueprint
    questions: any[]; // ExamQuestion[]
    answerKey: Record<number, any>;
    assignedSections: string[];
    startTime: Date;
    endTime: Date;
    allowRetake: boolean;
    shuffleQuestions: boolean;
    status: 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'ARCHIVED';
    seed: string; // For reproducibility (R6: same paper for all)
    totalMarks: number;
    durationMinutes: number;
    config?: any; // Full class test config
    generatedSets?: Array<{ setCode: string; questionCount: number; fingerprint: string; questions?: any[] }>;
    generatedAt?: Date;
    approvedAt?: Date;
    approvedBy?: mongoose.Types.ObjectId;
    publishedAt?: Date;
    publishedBy?: mongoose.Types.ObjectId;
    setCode?: string;   // the set the student was given
    sourcePaperId?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

export interface IClassTestSubmission extends Document {
    testId: mongoose.Types.ObjectId;
    studentId: mongoose.Types.ObjectId;
    answers: Record<number, any>; // questionNumber -> student answer
    results: any[]; // Detailed per-question results
    score: number;
    percentage: number;
    submittedAt: Date;
    isRetake: boolean;
    timeTakenMinutes: number;
    tabSwitchCount: number;
    proctoringFlags: string[];
}

const ClassTestSchema = new Schema({
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    blueprint: { type: Schema.Types.Mixed, required: true },
    questions: [{ type: Schema.Types.Mixed }],
    answerKey: { type: Schema.Types.Mixed, required: true },
    assignedSections: [{ type: String }],
    startTime: { type: Date, required: true, index: true },
    endTime: { type: Date, required: true, index: true },
    allowRetake: { type: Boolean, default: false },
    shuffleQuestions: { type: Boolean, default: true },
    status: {
        type: String,
        enum: ['DRAFT', 'SCHEDULED', 'ACTIVE', 'ENDED', 'ARCHIVED'],
        default: 'DRAFT',
        index: true
    },
    seed: { type: String, required: true }, // R6: Same paper for all
    totalMarks: { type: Number, required: true },
    durationMinutes: { type: Number, required: true },
    config: { type: Schema.Types.Mixed },
    generatedSets: [{
        setCode: { type: String },
        questionCount: { type: Number },
        fingerprint: { type: String },
        questions: { type: [Schema.Types.Mixed], default: [] }   // the questions of this set
    }],
    generatedAt: { type: Date },
    approvedAt: { type: Date },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    publishedAt: { type: Date },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    sourcePaperId: { type: Schema.Types.ObjectId, ref: 'ExamGeneratorPaper' }
}, { timestamps: true });

ClassTestSchema.index({ teacherId: 1, status: 1, startTime: 1 });
ClassTestSchema.index({ assignedSections: 1, status: 1 });

const ClassTestSubmissionSchema = new Schema({
    setCode: { type: String },   // the set of questions this student was given
    testId: { type: Schema.Types.ObjectId, ref: 'ClassTest', required: true, index: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    answers: { type: Schema.Types.Mixed, required: true },
    results: [{ type: Schema.Types.Mixed }],
    score: { type: Number, required: true },
    percentage: { type: Number, required: true },
    submittedAt: { type: Date, default: Date.now, index: true },
    isRetake: { type: Boolean, default: false },
    timeTakenMinutes: { type: Number },
    tabSwitchCount: { type: Number, default: 0 },
    proctoringFlags: [{ type: String }]
}, { timestamps: true });

ClassTestSubmissionSchema.index({ testId: 1, studentId: 1 }, { unique: true });
ClassTestSubmissionSchema.index({ studentId: 1, submittedAt: -1 });

export const ClassTestModel = mongoose.model('ClassTest', ClassTestSchema);
export const ClassTestSubmissionModel = mongoose.model('ClassTestSubmission', ClassTestSubmissionSchema);

export default ClassTestModel;