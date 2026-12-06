import mongoose, { Document } from 'mongoose';
export interface IWorkspace extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    type: 'LEARNING' | 'BUILDING' | 'RESEARCH' | 'MARKETING' | 'CHAT' | 'EDUCATION' | 'BUSINESS';
    title: string;
    description?: string;
    ownerId: mongoose.Types.ObjectId;
    context?: Record<string, unknown>;
    version: number;
    isPublic: boolean;
    yjsDocId?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IWorkspaceMember extends Document {
    _id: mongoose.Types.ObjectId;
    workspaceId: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
    joinedAt: Date;
}
export interface IArtifact extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    workspaceId?: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    type: 'ZIP' | 'DOCX' | 'PDF' | 'PPTX' | 'IMAGE' | 'CHART' | 'CODE' | 'NOTE' | 'AUDIO' | 'VIDEO' | 'MARKDOWN' | 'JSON' | 'CSV' | 'ARCH_DIAGRAM' | 'SPEC_DOC' | 'TEST_REPORT';
    title: string;
    description?: string;
    s3Key: string;
    s3Bucket: string;
    mimeType: string;
    sizeBytes: number;
    metadata?: Record<string, unknown>;
    version: number;
    parentId?: mongoose.Types.ObjectId;
    generator?: string;
    prompt?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface INote extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    workspaceId?: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    title: string;
    content: string;
    contentHtml?: string;
    tags: string[];
    backlinks: mongoose.Types.ObjectId[];
    forwardLinks: mongoose.Types.ObjectId[];
    embedding?: number[];
    isPublic: boolean;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const Workspace: mongoose.Model<IWorkspace, {}, {}, {}, mongoose.Document<unknown, {}, IWorkspace, {}, mongoose.DefaultSchemaOptions> & IWorkspace & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IWorkspace, mongoose.Model<IWorkspace, any, any, any, mongoose.Document<unknown, any, IWorkspace, any, {}> & IWorkspace & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IWorkspace, mongoose.Document<unknown, {}, mongoose.FlatRecord<IWorkspace>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IWorkspace> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const WorkspaceMember: mongoose.Model<IWorkspaceMember, {}, {}, {}, mongoose.Document<unknown, {}, IWorkspaceMember, {}, mongoose.DefaultSchemaOptions> & IWorkspaceMember & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IWorkspaceMember, mongoose.Model<IWorkspaceMember, any, any, any, mongoose.Document<unknown, any, IWorkspaceMember, any, {}> & IWorkspaceMember & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IWorkspaceMember, mongoose.Document<unknown, {}, mongoose.FlatRecord<IWorkspaceMember>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IWorkspaceMember> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const Artifact: mongoose.Model<IArtifact, {}, {}, {}, mongoose.Document<unknown, {}, IArtifact, {}, mongoose.DefaultSchemaOptions> & IArtifact & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IArtifact, mongoose.Model<IArtifact, any, any, any, mongoose.Document<unknown, any, IArtifact, any, {}> & IArtifact & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IArtifact, mongoose.Document<unknown, {}, mongoose.FlatRecord<IArtifact>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IArtifact> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const Note: mongoose.Model<INote, {}, {}, {}, mongoose.Document<unknown, {}, INote, {}, mongoose.DefaultSchemaOptions> & INote & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<INote, mongoose.Model<INote, any, any, any, mongoose.Document<unknown, any, INote, any, {}> & INote & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, INote, mongoose.Document<unknown, {}, mongoose.FlatRecord<INote>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<INote> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
declare const _default: {
    Workspace: mongoose.Model<IWorkspace, {}, {}, {}, mongoose.Document<unknown, {}, IWorkspace, {}, mongoose.DefaultSchemaOptions> & IWorkspace & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IWorkspace, mongoose.Model<IWorkspace, any, any, any, mongoose.Document<unknown, any, IWorkspace, any, {}> & IWorkspace & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IWorkspace, mongoose.Document<unknown, {}, mongoose.FlatRecord<IWorkspace>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IWorkspace> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    WorkspaceMember: mongoose.Model<IWorkspaceMember, {}, {}, {}, mongoose.Document<unknown, {}, IWorkspaceMember, {}, mongoose.DefaultSchemaOptions> & IWorkspaceMember & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IWorkspaceMember, mongoose.Model<IWorkspaceMember, any, any, any, mongoose.Document<unknown, any, IWorkspaceMember, any, {}> & IWorkspaceMember & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IWorkspaceMember, mongoose.Document<unknown, {}, mongoose.FlatRecord<IWorkspaceMember>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IWorkspaceMember> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    Artifact: mongoose.Model<IArtifact, {}, {}, {}, mongoose.Document<unknown, {}, IArtifact, {}, mongoose.DefaultSchemaOptions> & IArtifact & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IArtifact, mongoose.Model<IArtifact, any, any, any, mongoose.Document<unknown, any, IArtifact, any, {}> & IArtifact & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IArtifact, mongoose.Document<unknown, {}, mongoose.FlatRecord<IArtifact>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IArtifact> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    Note: mongoose.Model<INote, {}, {}, {}, mongoose.Document<unknown, {}, INote, {}, mongoose.DefaultSchemaOptions> & INote & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<INote, mongoose.Model<INote, any, any, any, mongoose.Document<unknown, any, INote, any, {}> & INote & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, INote, mongoose.Document<unknown, {}, mongoose.FlatRecord<INote>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<INote> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
};
export default _default;
//# sourceMappingURL=workspace.model.d.ts.map