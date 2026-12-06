import mongoose, { Document } from 'mongoose';
export interface ISchoolMapping extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    brtsSchoolId: string;
    erpSchoolId: string;
    erpTrustId: string;
    erpPlatformId: string;
    name: string;
    udiseCode: string;
    board: string;
    medium: string;
    isPremium: boolean;
    premiumExpiresAt?: Date;
    syncStatus: 'ACTIVE' | 'PAUSED' | 'ERROR';
    lastSyncAt: Date;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IERPOutboxEvent extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    eventType: 'LINK' | 'RESULT' | 'USAGE';
    payload: Record<string, unknown>;
    idempotencyKey: string;
    signature: string;
    timestamp: Date;
    status: 'PENDING' | 'SENT' | 'ACKNOWLEDGED' | 'FAILED' | 'DEAD_LETTER';
    attempts: number;
    nextRetryAt: Date;
    ackReceivedAt?: Date;
    errorLog: string[];
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IERPSyncLog extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    schoolId: string;
    syncType: 'CURRICULUM' | 'HOMEWORK' | 'EXAM_RESULTS' | 'ATTENDANCE' | 'FEES' | 'NOTICES' | 'TIMETABLE' | 'TEACHERS' | 'STUDENTS';
    status: 'SUCCESS' | 'PARTIAL_FAILED' | 'FAILED';
    recordsProcessed: number;
    recordsFailed: number;
    errorDetails?: Record<string, unknown>;
    startedAt: Date;
    completedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IClassTestSubmission extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    testId: string;
    studentId: mongoose.Types.ObjectId;
    permanentBrtsId: string;
    erpStudentId: string;
    erpSectionId: string;
    setCode: string;
    answers: Record<number, unknown>;
    score: number;
    percentage: number;
    rank: number;
    submittedAt: Date;
    syncedToERP: boolean;
    erpSyncAt?: Date;
    erpResultId?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IHomeworkAICheck extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    assignmentId: string;
    submissionId: string;
    studentId: mongoose.Types.ObjectId;
    permanentBrtsId: string;
    erpStudentId: string;
    aiScore: number;
    maxMarks: number;
    aiFeedbackSummary: string;
    breakdown: Array<{
        criterion: string;
        aiMarks: number;
        maxMarks: number;
        comment: string;
    }>;
    aiConfidenceScore: number;
    checkedAt: Date;
    model: string;
    calibration: boolean;
    syncedToERP: boolean;
    erpSyncAt?: Date;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IAttendanceSync extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    studentId: mongoose.Types.ObjectId;
    permanentBrtsId: string;
    erpStudentId: string;
    erpSectionId: string;
    date: Date;
    status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
    source: 'LAB' | 'MANUAL' | 'ERP';
    syncedToERP: boolean;
    erpSyncAt?: Date;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const SchoolMapping: mongoose.Model<ISchoolMapping, {}, {}, {}, mongoose.Document<unknown, {}, ISchoolMapping, {}, mongoose.DefaultSchemaOptions> & ISchoolMapping & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<ISchoolMapping, mongoose.Model<ISchoolMapping, any, any, any, mongoose.Document<unknown, any, ISchoolMapping, any, {}> & ISchoolMapping & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ISchoolMapping, mongoose.Document<unknown, {}, mongoose.FlatRecord<ISchoolMapping>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ISchoolMapping> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const ERPOutboxEvent: mongoose.Model<IERPOutboxEvent, {}, {}, {}, mongoose.Document<unknown, {}, IERPOutboxEvent, {}, mongoose.DefaultSchemaOptions> & IERPOutboxEvent & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IERPOutboxEvent, mongoose.Model<IERPOutboxEvent, any, any, any, mongoose.Document<unknown, any, IERPOutboxEvent, any, {}> & IERPOutboxEvent & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IERPOutboxEvent, mongoose.Document<unknown, {}, mongoose.FlatRecord<IERPOutboxEvent>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IERPOutboxEvent> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const ERPSyncLog: mongoose.Model<IERPSyncLog, {}, {}, {}, mongoose.Document<unknown, {}, IERPSyncLog, {}, mongoose.DefaultSchemaOptions> & IERPSyncLog & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IERPSyncLog, mongoose.Model<IERPSyncLog, any, any, any, mongoose.Document<unknown, any, IERPSyncLog, any, {}> & IERPSyncLog & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IERPSyncLog, mongoose.Document<unknown, {}, mongoose.FlatRecord<IERPSyncLog>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IERPSyncLog> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const ClassTestSubmission: mongoose.Model<IClassTestSubmission, {}, {}, {}, mongoose.Document<unknown, {}, IClassTestSubmission, {}, mongoose.DefaultSchemaOptions> & IClassTestSubmission & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IClassTestSubmission, mongoose.Model<IClassTestSubmission, any, any, any, mongoose.Document<unknown, any, IClassTestSubmission, any, {}> & IClassTestSubmission & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IClassTestSubmission, mongoose.Document<unknown, {}, mongoose.FlatRecord<IClassTestSubmission>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IClassTestSubmission> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const HomeworkAICheck: mongoose.Model<IHomeworkAICheck, {}, {}, {}, mongoose.Document<unknown, {}, IHomeworkAICheck, {}, mongoose.DefaultSchemaOptions> & IHomeworkAICheck & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IHomeworkAICheck, mongoose.Model<IHomeworkAICheck, any, any, any, mongoose.Document<unknown, any, IHomeworkAICheck, any, {}> & IHomeworkAICheck & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IHomeworkAICheck, mongoose.Document<unknown, {}, mongoose.FlatRecord<IHomeworkAICheck>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IHomeworkAICheck> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const AttendanceSync: mongoose.Model<IAttendanceSync, {}, {}, {}, mongoose.Document<unknown, {}, IAttendanceSync, {}, mongoose.DefaultSchemaOptions> & IAttendanceSync & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IAttendanceSync, mongoose.Model<IAttendanceSync, any, any, any, mongoose.Document<unknown, any, IAttendanceSync, any, {}> & IAttendanceSync & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IAttendanceSync, mongoose.Document<unknown, {}, mongoose.FlatRecord<IAttendanceSync>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IAttendanceSync> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
declare const _default: {
    SchoolMapping: mongoose.Model<ISchoolMapping, {}, {}, {}, mongoose.Document<unknown, {}, ISchoolMapping, {}, mongoose.DefaultSchemaOptions> & ISchoolMapping & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<ISchoolMapping, mongoose.Model<ISchoolMapping, any, any, any, mongoose.Document<unknown, any, ISchoolMapping, any, {}> & ISchoolMapping & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ISchoolMapping, mongoose.Document<unknown, {}, mongoose.FlatRecord<ISchoolMapping>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ISchoolMapping> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    ERPOutboxEvent: mongoose.Model<IERPOutboxEvent, {}, {}, {}, mongoose.Document<unknown, {}, IERPOutboxEvent, {}, mongoose.DefaultSchemaOptions> & IERPOutboxEvent & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IERPOutboxEvent, mongoose.Model<IERPOutboxEvent, any, any, any, mongoose.Document<unknown, any, IERPOutboxEvent, any, {}> & IERPOutboxEvent & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IERPOutboxEvent, mongoose.Document<unknown, {}, mongoose.FlatRecord<IERPOutboxEvent>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IERPOutboxEvent> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    ERPSyncLog: mongoose.Model<IERPSyncLog, {}, {}, {}, mongoose.Document<unknown, {}, IERPSyncLog, {}, mongoose.DefaultSchemaOptions> & IERPSyncLog & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IERPSyncLog, mongoose.Model<IERPSyncLog, any, any, any, mongoose.Document<unknown, any, IERPSyncLog, any, {}> & IERPSyncLog & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IERPSyncLog, mongoose.Document<unknown, {}, mongoose.FlatRecord<IERPSyncLog>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IERPSyncLog> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    ClassTestSubmission: mongoose.Model<IClassTestSubmission, {}, {}, {}, mongoose.Document<unknown, {}, IClassTestSubmission, {}, mongoose.DefaultSchemaOptions> & IClassTestSubmission & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IClassTestSubmission, mongoose.Model<IClassTestSubmission, any, any, any, mongoose.Document<unknown, any, IClassTestSubmission, any, {}> & IClassTestSubmission & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IClassTestSubmission, mongoose.Document<unknown, {}, mongoose.FlatRecord<IClassTestSubmission>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IClassTestSubmission> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    HomeworkAICheck: mongoose.Model<IHomeworkAICheck, {}, {}, {}, mongoose.Document<unknown, {}, IHomeworkAICheck, {}, mongoose.DefaultSchemaOptions> & IHomeworkAICheck & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IHomeworkAICheck, mongoose.Model<IHomeworkAICheck, any, any, any, mongoose.Document<unknown, any, IHomeworkAICheck, any, {}> & IHomeworkAICheck & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IHomeworkAICheck, mongoose.Document<unknown, {}, mongoose.FlatRecord<IHomeworkAICheck>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IHomeworkAICheck> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    AttendanceSync: mongoose.Model<IAttendanceSync, {}, {}, {}, mongoose.Document<unknown, {}, IAttendanceSync, {}, mongoose.DefaultSchemaOptions> & IAttendanceSync & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IAttendanceSync, mongoose.Model<IAttendanceSync, any, any, any, mongoose.Document<unknown, any, IAttendanceSync, any, {}> & IAttendanceSync & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IAttendanceSync, mongoose.Document<unknown, {}, mongoose.FlatRecord<IAttendanceSync>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IAttendanceSync> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
};
export default _default;
//# sourceMappingURL=erp.model.d.ts.map