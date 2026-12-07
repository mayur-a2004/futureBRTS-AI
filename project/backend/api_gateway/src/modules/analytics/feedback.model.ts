import mongoose, { Schema, Document } from 'mongoose';

// A 👍 / 👎 on one chat answer. The question and the answer are copied by the server from the
// stored conversation when the rating is given (never taken from the browser), so the admin can
// review a 👎 later even if the chat is deleted. One rating per person and answer (a new click
// replaces it).
export interface IFeedback extends Document {
    userId?: mongoose.Types.ObjectId;
    sessionId?: mongoose.Types.ObjectId;
    messageId?: string;
    type: 'up' | 'down';
    surface?: 'builder' | 'minerva';
    question?: string;
    answer?: string;
    reason?: string;                                    // what the user said was wrong (optional)
    status?: 'NEW' | 'REVIEWED' | 'ADDED_TO_EVAL';     // admin review of a 👎
    reviewNote?: string;
    reviewedBy?: mongoose.Types.ObjectId;
    reviewedAt?: Date;
    timestamp: Date;
}

const FeedbackSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    sessionId: { type: Schema.Types.ObjectId },
    messageId: { type: String },
    type: { type: String, enum: ['up', 'down'], required: true },
    surface: { type: String, enum: ['builder', 'minerva'] },
    question: { type: String, maxlength: 4000 },
    answer: { type: String, maxlength: 8000 },
    reason: { type: String, maxlength: 500 },
    status: { type: String, enum: ['NEW', 'REVIEWED', 'ADDED_TO_EVAL'], default: 'NEW' },
    reviewNote: { type: String, maxlength: 1000 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    timestamp: { type: Date, default: Date.now },
});

FeedbackSchema.index({ type: 1 });
FeedbackSchema.index({ timestamp: -1 });
FeedbackSchema.index({ type: 1, status: 1, timestamp: -1 });
FeedbackSchema.index({ userId: 1, messageId: 1 });

export default (mongoose.models.Feedback as mongoose.Model<IFeedback>) || mongoose.model<IFeedback>('Feedback', FeedbackSchema);
