import mongoose, { Document } from 'mongoose';
export interface IBulkProvisionJob extends Document {
    _id: mongoose.Types.ObjectId;
    jobId: string;
    erpSchoolId: string;
    requestedBy: string;
    totalUsers: number;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
    startedAt: Date;
    completedAt?: Date;
    results: Array<{
        inputIndex: number;
        email: string;
        success: boolean;
        userId?: string;
        permanentBrtsId?: string;
        erpStudentId?: string;
        temporaryPassword?: string;
        error?: string;
        skipped?: boolean;
        skipReason?: string;
    }>;
    summary: {
        total: number;
        successful: number;
        failed: number;
        skipped: number;
    };
    options?: {
        sendWelcomeEmail?: boolean;
        generatePasswords?: boolean;
        defaultPassword?: string;
        sendCredentialsVia?: 'EMAIL' | 'SMS' | 'BOTH' | 'NONE';
    };
    error?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const BulkProvisionJob: mongoose.Model<{
    erpSchoolId: string;
    status: "PENDING" | "COMPLETED" | "FAILED" | "PROCESSING" | "PARTIAL";
    startedAt: NativeDate;
    results: mongoose.Types.DocumentArray<{
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }> & {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }>;
    jobId: string;
    requestedBy: string;
    totalUsers: number;
    error?: string | null | undefined;
    options?: any;
    completedAt?: NativeDate | null | undefined;
    summary?: {
        skipped: number;
        total: number;
        successful: number;
        failed: number;
    } | null | undefined;
} & mongoose.DefaultTimestampProps, {}, {}, {}, mongoose.Document<unknown, {}, {
    erpSchoolId: string;
    status: "PENDING" | "COMPLETED" | "FAILED" | "PROCESSING" | "PARTIAL";
    startedAt: NativeDate;
    results: mongoose.Types.DocumentArray<{
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }> & {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }>;
    jobId: string;
    requestedBy: string;
    totalUsers: number;
    error?: string | null | undefined;
    options?: any;
    completedAt?: NativeDate | null | undefined;
    summary?: {
        skipped: number;
        total: number;
        successful: number;
        failed: number;
    } | null | undefined;
} & mongoose.DefaultTimestampProps, {}, {
    timestamps: true;
}> & {
    erpSchoolId: string;
    status: "PENDING" | "COMPLETED" | "FAILED" | "PROCESSING" | "PARTIAL";
    startedAt: NativeDate;
    results: mongoose.Types.DocumentArray<{
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }> & {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }>;
    jobId: string;
    requestedBy: string;
    totalUsers: number;
    error?: string | null | undefined;
    options?: any;
    completedAt?: NativeDate | null | undefined;
    summary?: {
        skipped: number;
        total: number;
        successful: number;
        failed: number;
    } | null | undefined;
} & mongoose.DefaultTimestampProps & {
    _id: mongoose.Types.ObjectId;
} & {
    __v: number;
}, mongoose.Schema<any, mongoose.Model<any, any, any, any, any, any>, {}, {}, {}, {}, {
    timestamps: true;
}, {
    erpSchoolId: string;
    status: "PENDING" | "COMPLETED" | "FAILED" | "PROCESSING" | "PARTIAL";
    startedAt: NativeDate;
    results: mongoose.Types.DocumentArray<{
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }> & {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }>;
    jobId: string;
    requestedBy: string;
    totalUsers: number;
    error?: string | null | undefined;
    options?: any;
    completedAt?: NativeDate | null | undefined;
    summary?: {
        skipped: number;
        total: number;
        successful: number;
        failed: number;
    } | null | undefined;
} & mongoose.DefaultTimestampProps, mongoose.Document<unknown, {}, mongoose.FlatRecord<{
    erpSchoolId: string;
    status: "PENDING" | "COMPLETED" | "FAILED" | "PROCESSING" | "PARTIAL";
    startedAt: NativeDate;
    results: mongoose.Types.DocumentArray<{
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }> & {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }>;
    jobId: string;
    requestedBy: string;
    totalUsers: number;
    error?: string | null | undefined;
    options?: any;
    completedAt?: NativeDate | null | undefined;
    summary?: {
        skipped: number;
        total: number;
        successful: number;
        failed: number;
    } | null | undefined;
} & mongoose.DefaultTimestampProps>, {}, mongoose.ResolveSchemaOptions<{
    timestamps: true;
}>> & mongoose.FlatRecord<{
    erpSchoolId: string;
    status: "PENDING" | "COMPLETED" | "FAILED" | "PROCESSING" | "PARTIAL";
    startedAt: NativeDate;
    results: mongoose.Types.DocumentArray<{
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }> & {
        email: string;
        inputIndex: number;
        success: boolean;
        skipped: boolean;
        userId?: string | null | undefined;
        error?: string | null | undefined;
        permanentBrtsId?: string | null | undefined;
        erpStudentId?: string | null | undefined;
        temporaryPassword?: string | null | undefined;
        skipReason?: string | null | undefined;
    }>;
    jobId: string;
    requestedBy: string;
    totalUsers: number;
    error?: string | null | undefined;
    options?: any;
    completedAt?: NativeDate | null | undefined;
    summary?: {
        skipped: number;
        total: number;
        successful: number;
        failed: number;
    } | null | undefined;
} & mongoose.DefaultTimestampProps> & {
    _id: mongoose.Types.ObjectId;
} & {
    __v: number;
}>>;
export default BulkProvisionJob;
//# sourceMappingURL=bulk-provision.model.d.ts.map