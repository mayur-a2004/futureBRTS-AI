import mongoose, { Document } from 'mongoose';
/**
 * Curriculum Cache Model
 * Stores curriculum data synced from ERP for offline access
 */
export interface ICurriculum extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    erpSchoolId: string;
    board: string;
    medium: string;
    class: string;
    subject: string;
    chapters: Array<{
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: Array<{
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            difficulty: 'EASY' | 'MEDIUM' | 'HARD';
            estimatedHours: number;
        }>;
    }>;
    version: number;
    lastSyncedAt: Date;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const Curriculum: mongoose.Model<{
    subject: string;
    medium: string;
    version: number;
    board: string;
    erpSchoolId: string;
    class: string;
    chapters: mongoose.Types.DocumentArray<{
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }> & {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }>;
    lastSyncedAt: NativeDate;
    prismaId?: string | null | undefined;
} & mongoose.DefaultTimestampProps, {}, {}, {}, mongoose.Document<unknown, {}, {
    subject: string;
    medium: string;
    version: number;
    board: string;
    erpSchoolId: string;
    class: string;
    chapters: mongoose.Types.DocumentArray<{
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }> & {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }>;
    lastSyncedAt: NativeDate;
    prismaId?: string | null | undefined;
} & mongoose.DefaultTimestampProps, {}, {
    timestamps: true;
}> & {
    subject: string;
    medium: string;
    version: number;
    board: string;
    erpSchoolId: string;
    class: string;
    chapters: mongoose.Types.DocumentArray<{
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }> & {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }>;
    lastSyncedAt: NativeDate;
    prismaId?: string | null | undefined;
} & mongoose.DefaultTimestampProps & {
    _id: mongoose.Types.ObjectId;
} & {
    __v: number;
}, mongoose.Schema<any, mongoose.Model<any, any, any, any, any, any>, {}, {}, {}, {}, {
    timestamps: true;
}, {
    subject: string;
    medium: string;
    version: number;
    board: string;
    erpSchoolId: string;
    class: string;
    chapters: mongoose.Types.DocumentArray<{
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }> & {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }>;
    lastSyncedAt: NativeDate;
    prismaId?: string | null | undefined;
} & mongoose.DefaultTimestampProps, mongoose.Document<unknown, {}, mongoose.FlatRecord<{
    subject: string;
    medium: string;
    version: number;
    board: string;
    erpSchoolId: string;
    class: string;
    chapters: mongoose.Types.DocumentArray<{
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }> & {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }>;
    lastSyncedAt: NativeDate;
    prismaId?: string | null | undefined;
} & mongoose.DefaultTimestampProps>, {}, mongoose.ResolveSchemaOptions<{
    timestamps: true;
}>> & mongoose.FlatRecord<{
    subject: string;
    medium: string;
    version: number;
    board: string;
    erpSchoolId: string;
    class: string;
    chapters: mongoose.Types.DocumentArray<{
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }> & {
        chapterId: string;
        chapterName: string;
        chapterNumber: number;
        topics: mongoose.Types.DocumentArray<{
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }, mongoose.Types.Subdocument<mongoose.mongo.BSON.ObjectId, any, {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }> & {
            difficulty: "HARD" | "EASY" | "MEDIUM";
            topicId: string;
            topicName: string;
            topicNumber: number;
            learningObjectives: string[];
            weightage: number;
            estimatedHours: number;
        }>;
    }>;
    lastSyncedAt: NativeDate;
    prismaId?: string | null | undefined;
} & mongoose.DefaultTimestampProps> & {
    _id: mongoose.Types.ObjectId;
} & {
    __v: number;
}>>;
export default Curriculum;
//# sourceMappingURL=curriculum.model.d.ts.map