import mongoose, { Schema, Document } from 'mongoose';

export interface IHomeworkGrading extends Document {
    submissionId: string;
    studentId: mongoose.Types.ObjectId;
    assignmentId?: mongoose.Types.ObjectId;
    imageUrl: string;
    subject: string;
    chapter: string;
    topic: string;
    board: string;
    medium: string;
    class: string;
    language: string;
    status: 'GRADED' | 'PENDING_CALIBRATION' | 'UNREADABLE' | 'ERROR';
    overallScore: number;
    maxScore: number;
    percentage: number;
    stepByStepFeedback: any[];
    aiSummary: string;
    aiConfidence: number;
    calibratedBy?: mongoose.Types.ObjectId;
    calibratedAt?: Date;
    calibratedScore?: number;
    originalScore?: number;
    gradedAt: Date;
    extractedText?: string;
    mathExpressions?: string[];
    diagrams?: string[];
}

const HomeworkGradingSchema = new Schema({
    submissionId: { type: String, required: true, unique: true, index: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    assignmentId: { type: Schema.Types.ObjectId, index: true },
    imageUrl: { type: String, required: true },
    subject: { type: String, required: true, index: true },
    chapter: { type: String, required: true },
    topic: { type: String, required: true },
    board: { type: String, required: true },
    medium: { type: String },
    class: { type: String },
    language: { type: String },
    status: {
        type: String,
        enum: ['GRADED', 'PENDING_CALIBRATION', 'UNREADABLE', 'ERROR'],
        default: 'GRADED',
        index: true
    },
    overallScore: { type: Number, required: true },
    maxScore: { type: Number, required: true },
    percentage: { type: Number, required: true },
    stepByStepFeedback: [{ type: Schema.Types.Mixed }],
    aiSummary: { type: String },
    aiConfidence: { type: Number, default: 0.8 },
    calibratedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    calibratedAt: { type: Date },
    calibratedScore: { type: Number },
    originalScore: { type: Number },
    gradedAt: { type: Date, default: Date.now, index: true },
    extractedText: { type: String },
    mathExpressions: [{ type: String }],
    diagrams: [{ type: String }]
}, { timestamps: true });

HomeworkGradingSchema.index({ studentId: 1, gradedAt: -1 });
HomeworkGradingSchema.index({ assignmentId: 1, status: 1 });
HomeworkGradingSchema.index({ subject: 1, chapter: 1, topic: 1 });

export const HomeworkGradingModel = mongoose.model('HomeworkGrading', HomeworkGradingSchema);

export default HomeworkGradingModel;