import mongoose, { Document } from 'mongoose';
export interface IChatSession extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    userId: mongoose.Types.ObjectId;
    workspaceId?: mongoose.Types.ObjectId;
    title: string;
    persona: 'CHILD' | 'STUDENT' | 'ADULT' | 'SENIOR' | 'EXPERT';
    complexity: 'SIMPLE' | 'STANDARD' | 'DEEP' | 'EXPERT';
    language: 'EN' | 'HI' | 'GU' | 'MR' | 'BN' | 'TA' | 'TE';
    mode: 'TUTOR' | 'BUILDER' | 'MARKETING' | 'GENERAL';
    context?: Record<string, unknown>;
    isPinned: boolean;
    isArchived: boolean;
    messageCount: number;
    lastMessageAt?: Date;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const ChatSession: mongoose.Model<IChatSession, {}, {}, {}, mongoose.Document<unknown, {}, IChatSession, {}, {}> & IChatSession & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
export interface IChatMessage extends Document {
    _id: mongoose.Types.ObjectId;
    sessionId: mongoose.Types.ObjectId;
    role: 'USER' | 'ASSISTANT' | 'SYSTEM' | 'TOOL';
    content: string;
    contentHtml?: string;
    attachments?: Array<{
        type: 'image' | 'pdf' | 'document' | 'code' | 'audio' | 'video';
        url: string;
        name: string;
        size: number;
        mimeType: string;
        ocrText?: string;
    }>;
    tokensUsed: number;
    model: string;
    latencyMs: number;
    feedback?: 'POSITIVE' | 'NEGATIVE';
    feedbackComment?: string;
    artifacts?: mongoose.Types.ObjectId[];
    createdAt: Date;
}
export declare const ChatMessage: mongoose.Model<IChatMessage, {}, {}, {}, mongoose.Document<unknown, {}, IChatMessage, {}, {}> & IChatMessage & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
export interface IChatArtifact extends Document {
    _id: mongoose.Types.ObjectId;
    sessionId: mongoose.Types.ObjectId;
    messageId?: mongoose.Types.ObjectId;
    artifactId: mongoose.Types.ObjectId;
    position: number;
    createdAt: Date;
}
export declare const ChatArtifact: mongoose.Model<IChatArtifact, {}, {}, {}, mongoose.Document<unknown, {}, IChatArtifact, {}, {}> & IChatArtifact & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
declare const _default: {
    ChatSession: mongoose.Model<IChatSession, {}, {}, {}, mongoose.Document<unknown, {}, IChatSession, {}, {}> & IChatSession & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>;
    ChatMessage: mongoose.Model<IChatMessage, {}, {}, {}, mongoose.Document<unknown, {}, IChatMessage, {}, {}> & IChatMessage & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>;
    ChatArtifact: mongoose.Model<IChatArtifact, {}, {}, {}, mongoose.Document<unknown, {}, IChatArtifact, {}, {}> & IChatArtifact & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>;
};
export default _default;
//# sourceMappingURL=chat.model.d.ts.map