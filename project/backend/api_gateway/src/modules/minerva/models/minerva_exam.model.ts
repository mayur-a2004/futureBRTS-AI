import mongoose, { Schema, Document } from 'mongoose';

export interface IExamQuestion {
    section: string;
    question_number: number;
    type: string; // 'mcq' | 'short' | 'long' | 'fill_blank' | 'true_false'
    question: string;
    options?: string[];
    marks: number;
    topic: string;
    difficulty: string;
    expected_answer?: string;
    source?: string;
    page?: number;
    bookTitle?: string;
    sourceUrl?: string;
    evidence?: string;
}

export interface IMinervaExam extends Document {
    session_id: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    title: string;
    exam_type: string; // 'chapter_test' | 'mid_term' | 'grand_finale' | 'topic_test'
    board: string;
    grade_level: string;
    subject: string;
    medium?: string; // the medium of the textbook the paper is written from
    total_marks: number;
    duration_minutes: number;
    sections: any[];
    questions: IExamQuestion[];
    // Attempt
    status: string; // 'generated' | 'attempted' | 'submitted' | 'graded'
    student_answers: any[];
    total_obtained: number;
    percentage: number;
    grade: string; // 'A+' | 'A' | 'B' | etc.
    ai_report: string; // detailed feedback
    review_status?: string; // 'FINAL' | 'AI_ESTIMATE_PENDING_TEACHER'
    tab_switches?: number;
    weak_areas: string[];
    strong_areas: string[];
    submitted_at: Date | null;
    time_taken_minutes: number;
    // PDF
    pdf_path: string;
    appeals: any[];
    tabOutCount?: number;
    copyCount?: number;
    proctoringLogs?: Array<{ event: string; timestamp: Date; details: string }>;
    createdAt: Date;
    updatedAt: Date;
}

const ExamQuestionSchema = new Schema({
    section: String,
    question_number: Number,
    type: { type: String, enum: ['mcq', 'short', 'long', 'fill_blank', 'true_false'] },
    question: String,
    options: [String],
    marks: Number,
    topic: String,
    difficulty: String,
    expected_answer: String,
    // where the question comes from: the page of the official textbook
    source: String,
    page: Number,
    bookTitle: String,
    sourceUrl: String,
    evidence: String,
}, { _id: false });

const MinervaExamSchema = new Schema({
    session_id: { type: Schema.Types.ObjectId, ref: 'MinervaStudySession', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    exam_type: { 
        type: String, 
        enum: ['chapter_test', 'mid_term', 'grand_finale', 'topic_test', 'weekly_test'], 
        default: 'chapter_test' 
    },
    board: { type: String, default: '' },
    grade_level: { type: String, default: '' },
    subject: { type: String, default: '' },
    medium: { type: String, default: '' },
    total_marks: { type: Number, default: 50 },
    duration_minutes: { type: Number, default: 60 },
    sections: { type: Schema.Types.Mixed, default: [] },
    questions: { type: [ExamQuestionSchema], default: [] },
    status: { 
        type: String, 
        enum: ['generated', 'attempted', 'submitted', 'graded'], 
        default: 'generated' 
    },
    student_answers: { type: Schema.Types.Mixed, default: [] },
    total_obtained: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 },
    grade: { type: String, default: '' },
    ai_report: { type: String, default: '' },
    // written answers marked by the AI stay "AI ka andaaza, teacher jaanchega" until a teacher checks them
    review_status: { type: String, enum: ['', 'FINAL', 'AI_ESTIMATE_PENDING_TEACHER'], default: '' },
    tab_switches: { type: Number, default: 0 },
    weak_areas: { type: [String], default: [] },
    strong_areas: { type: [String], default: [] },
    submitted_at: { type: Date, default: null },
    time_taken_minutes: { type: Number, default: 0 },
    pdf_path: { type: String, default: '' },
    appeals: { type: Schema.Types.Mixed, default: [] },
    tabOutCount: { type: Number, default: 0 },
    copyCount: { type: Number, default: 0 },
    proctoringLogs: {
        type: [{
            event: { type: String, required: true },
            timestamp: { type: Date, default: Date.now },
            details: { type: String, default: '' }
        }],
        default: []
    }
}, { timestamps: true });

MinervaExamSchema.index({ userId: 1, status: 1 });
MinervaExamSchema.index({ session_id: 1 });

const MinervaExam = mongoose.model<IMinervaExam>('MinervaExam', MinervaExamSchema);
export default MinervaExam;
