import mongoose, { Schema, Document } from 'mongoose';

export interface ILabModule extends Document {
    moduleId: string;
    title: string;
    titleLocal?: Record<string, string>;
    subject: string;
    grade: string;
    board: string;
    concepts: string[];
    phetSimulations: string[];
    sketchfabModels: string[];
    videos: string[];
    diagrams: string[];
    steps: any[];
    safetyNotes: string;
    materialsNeeded: string[];
    estimatedDurationMinutes: number;
    difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
    language: string;
    isPublished: boolean;
    createdBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const LabModuleSchema = new Schema({
    moduleId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    titleLocal: { type: Schema.Types.Mixed },
    subject: { type: String, required: true, index: true },
    grade: { type: String, required: true, index: true },
    board: { type: String, required: true, index: true },
    concepts: [{ type: String }],
    phetSimulations: [{ type: String }],
    sketchfabModels: [{ type: String }],
    videos: [{ type: String }],
    diagrams: [{ type: String }],
    steps: [{ type: Schema.Types.Mixed }],
    safetyNotes: { type: String },
    materialsNeeded: [{ type: String }],
    estimatedDurationMinutes: { type: Number, default: 45 },
    difficulty: { type: String, enum: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'], default: 'INTERMEDIATE' },
    language: { type: String, default: 'english' },
    isPublished: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

LabModuleSchema.index({ subject: 1, grade: 1, board: 1, isPublished: 1 });
LabModuleSchema.index({ concepts: 1 });

export const LabModuleModel = mongoose.model('LabModule', LabModuleSchema);

export default LabModuleModel;