import mongoose, { Document } from 'mongoose';
export interface ILearningPath extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    userId: mongoose.Types.ObjectId;
    name: string;
    type: 'SCHOOL_SYLLABUS' | 'COMPETITIVE' | 'CUSTOM' | 'SKILL';
    source: 'ERP_CURRICULUM' | 'AI_GENERATED' | 'USER_CREATED';
    targetDate?: Date;
    erpClassId?: string;
    erpSectionId?: string;
    erpTrackId?: string;
    nodes: Array<{
        id: string;
        conceptId: string;
        prerequisites: string[];
        weight: number;
        order: number;
        masteryScore?: number;
        completedAt?: Date;
    }>;
    currentNodeId?: string;
    progress: number;
    masteryAvg: number;
    estimatedDays?: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface ITask extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    userId: mongoose.Types.ObjectId;
    workspaceId?: mongoose.Types.ObjectId;
    learningPathId?: mongoose.Types.ObjectId;
    title: string;
    description?: string;
    type: 'HOMEWORK' | 'PRACTICE' | 'REVISION' | 'CHAPTER_TEST' | 'MOCK_TEST' | 'PROJECT' | 'READING' | 'FLASHCARDS' | 'MINDMAP';
    source: 'ERP_HOMEWORK' | 'ROADMAP_PRACTICE' | 'ROADMAP_REVISION' | 'CHAPTER_TEST' | 'MOCK_TEST' | 'PROJECT' | 'READING' | 'USER_CREATED';
    erpAssignmentId?: string;
    erpSubmissionId?: string;
    dueDate?: Date;
    startDate?: Date;
    estimatedMinutes?: number;
    content?: Record<string, unknown>;
    attachments?: Array<{
        type: 'image' | 'pdf' | 'document' | 'code' | 'audio' | 'video';
        url: string;
        name: string;
        size: number;
        mimeType: string;
    }>;
    status: 'PENDING' | 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED' | 'COMPLETED' | 'OVERDUE';
    submittedAt?: Date;
    gradedAt?: Date;
    score?: number;
    maxScore?: number;
    feedback?: string;
    aiChecked: boolean;
    aiCheckId?: string;
    isRecurring: boolean;
    recurrenceRule?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IStudyMaterial extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    userId: mongoose.Types.ObjectId;
    workspaceId?: mongoose.Types.ObjectId;
    learningPathId?: mongoose.Types.ObjectId;
    conceptId?: string;
    title: string;
    type: 'NOTES' | 'MINDMAP' | 'FLASHCARDS' | 'SUMMARY' | 'FORMULA_SHEET' | 'DIAGRAM_LABELS' | 'PYQ' | 'PRACTICE_SHEET' | 'VIDEO_PLAYLIST';
    format: 'MARKDOWN' | 'MERMAID' | 'ANKI' | 'PDF' | 'PNG' | 'JSON' | 'HTML';
    content: string;
    contentHtml?: string;
    generatedBy: string;
    prompt?: string;
    sourceMaterial?: Record<string, unknown>;
    tags: string[];
    subject: string;
    topic: string;
    chapter?: string;
    board?: string;
    class?: string;
    isPublic: boolean;
    viewCount: number;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IConceptMastery extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    userId: mongoose.Types.ObjectId;
    conceptId: string;
    subject: string;
    topic: string;
    chapter?: string;
    board?: string;
    class?: string;
    theta: number;
    thetaSE: number;
    masteryScore: number;
    confidence: number;
    easinessFactor: number;
    interval: number;
    repetitions: number;
    nextReview: Date;
    lastReviewed?: Date;
    evidence?: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface ISRCard extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    userId: mongoose.Types.ObjectId;
    conceptId: string;
    question: string;
    answer: string;
    difficulty: number;
    questionType: 'MCQ' | 'SUBJECTIVE' | 'VIVA' | 'DIAGRAM';
    easinessFactor: number;
    interval: number;
    repetitions: number;
    nextReview: Date;
    lastReviewed?: Date;
    lastGrade?: 'AGAIN' | 'HARD' | 'GOOD' | 'EASY';
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IQuizBattle extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    title: string;
    subject: string;
    topic: string;
    class: string;
    board: string;
    medium: string;
    mode: 'CLASS_BATTLE' | 'ARENA_1V1' | 'ARENA_4PLAYER' | 'TOURNAMENT' | 'PRACTICE';
    status: 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'CANCELLED';
    createdBy: mongoose.Types.ObjectId;
    erpSectionId?: string;
    erpTeacherId?: string;
    durationMinutes: number;
    totalQuestions: number;
    numberOfSets: number;
    language: string;
    questions: Array<{
        questionNumber: number;
        type: 'MCQ' | 'SUBJECTIVE' | 'VIVA' | 'DIAGRAM';
        question: string;
        options?: string[];
        correctAnswer: unknown;
        marks: number;
        conceptId?: string;
        difficulty: number;
    }>;
    answerKey: Record<number, unknown>;
    sets: Array<{
        setCode: string;
        studentIds: mongoose.Types.ObjectId[];
    }>;
    scheduledAt: Date;
    startedAt?: Date;
    endedAt?: Date;
    results?: Array<{
        studentId: mongoose.Types.ObjectId;
        permanentBrtsId: string;
        setCode: string;
        score: number;
        percentage: number;
        rank: number;
        answers: Record<number, unknown>;
        timeSpentMs: number;
    }>;
    syncedToERP: boolean;
    erpSyncAt?: Date;
    erpQuizSummaryId?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IQuizBattleParticipant extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    battleId: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    permanentBrtsId: string;
    setCode: string;
    joinedAt: Date;
    submittedAt?: Date;
    score?: number;
    percentage?: number;
    rank?: number;
    answers?: Record<number, unknown>;
}
export interface IExam extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    title: string;
    type: 'ADAPTIVE_CAT' | 'BOARD_PATTERN' | 'VIVA' | 'CHAPTER_TEST' | 'MOCK_TEST';
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    subject: string;
    topic?: string;
    chapter?: string;
    board?: string;
    class?: string;
    medium?: string;
    blueprint?: Record<string, unknown>;
    totalMarks?: number;
    durationMinutes?: number;
    negativeMarking?: number;
    targetSE?: number;
    maxQuestions?: number;
    minQuestions?: number;
    questions?: Array<{
        questionNumber: number;
        type: 'MCQ' | 'SUBJECTIVE' | 'VIVA' | 'DIAGRAM';
        question: string;
        options?: string[];
        correctAnswer: unknown;
        marks: number;
        conceptId?: string;
        difficulty: number;
        chapter?: string;
    }>;
    answerKey?: Record<number, unknown>;
    proctoringEnabled: boolean;
    proctoringConfig?: Record<string, unknown>;
    vivaConfig?: Record<string, unknown>;
    isPublic: boolean;
    accessCode?: string;
    createdBy?: mongoose.Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export interface IExamAttempt extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    examId: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    status: 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED' | 'ABANDONED' | 'FLAGGED';
    startedAt: Date;
    submittedAt?: Date;
    timeSpentMinutes?: number;
    currentTheta?: number;
    currentSE?: number;
    questionsAsked: number;
    questionsCorrect: number;
    answers: Array<{
        questionNumber: number;
        answer: unknown;
        timeSpentMs: number;
        isCorrect?: boolean;
        marksObtained?: number;
        conceptId?: string;
    }>;
    proctoringEvents?: Array<{
        timestamp: number;
        type: 'TAB_SWITCH' | 'FACE_ABSENT' | 'MULTIPLE_FACES' | 'PHONE_DETECTED';
        details?: Record<string, unknown>;
    }>;
    integrityScore?: number;
    score?: number;
    maxScore?: number;
    percentage?: number;
    percentile?: number;
    rank?: number;
    masteryUpdates?: Array<{
        conceptId: string;
        thetaDelta: number;
        evidence: Record<string, unknown>;
    }>;
    vivaRecordingUrl?: string;
    vivaTranscript?: string;
    vivaScores?: Array<{
        criterion: string;
        score: number;
        feedback: string;
    }>;
    syncedToERP: boolean;
    erpSyncAt?: Date;
    erpResultId?: string;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const LearningPath: mongoose.Model<ILearningPath, {}, {}, {}, mongoose.Document<unknown, {}, ILearningPath, {}, mongoose.DefaultSchemaOptions> & ILearningPath & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<ILearningPath, mongoose.Model<ILearningPath, any, any, any, mongoose.Document<unknown, any, ILearningPath, any, {}> & ILearningPath & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ILearningPath, mongoose.Document<unknown, {}, mongoose.FlatRecord<ILearningPath>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ILearningPath> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const Task: mongoose.Model<ITask, {}, {}, {}, mongoose.Document<unknown, {}, ITask, {}, mongoose.DefaultSchemaOptions> & ITask & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<ITask, mongoose.Model<ITask, any, any, any, mongoose.Document<unknown, any, ITask, any, {}> & ITask & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ITask, mongoose.Document<unknown, {}, mongoose.FlatRecord<ITask>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ITask> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const StudyMaterial: mongoose.Model<IStudyMaterial, {}, {}, {}, mongoose.Document<unknown, {}, IStudyMaterial, {}, mongoose.DefaultSchemaOptions> & IStudyMaterial & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IStudyMaterial, mongoose.Model<IStudyMaterial, any, any, any, mongoose.Document<unknown, any, IStudyMaterial, any, {}> & IStudyMaterial & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IStudyMaterial, mongoose.Document<unknown, {}, mongoose.FlatRecord<IStudyMaterial>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IStudyMaterial> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const ConceptMastery: mongoose.Model<IConceptMastery, {}, {}, {}, mongoose.Document<unknown, {}, IConceptMastery, {}, mongoose.DefaultSchemaOptions> & IConceptMastery & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IConceptMastery, mongoose.Model<IConceptMastery, any, any, any, mongoose.Document<unknown, any, IConceptMastery, any, {}> & IConceptMastery & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IConceptMastery, mongoose.Document<unknown, {}, mongoose.FlatRecord<IConceptMastery>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IConceptMastery> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const SRCard: mongoose.Model<ISRCard, {}, {}, {}, mongoose.Document<unknown, {}, ISRCard, {}, mongoose.DefaultSchemaOptions> & ISRCard & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<ISRCard, mongoose.Model<ISRCard, any, any, any, mongoose.Document<unknown, any, ISRCard, any, {}> & ISRCard & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ISRCard, mongoose.Document<unknown, {}, mongoose.FlatRecord<ISRCard>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ISRCard> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const QuizBattle: mongoose.Model<IQuizBattle, {}, {}, {}, mongoose.Document<unknown, {}, IQuizBattle, {}, mongoose.DefaultSchemaOptions> & IQuizBattle & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IQuizBattle, mongoose.Model<IQuizBattle, any, any, any, mongoose.Document<unknown, any, IQuizBattle, any, {}> & IQuizBattle & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IQuizBattle, mongoose.Document<unknown, {}, mongoose.FlatRecord<IQuizBattle>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IQuizBattle> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const QuizBattleParticipant: mongoose.Model<IQuizBattleParticipant, {}, {}, {}, mongoose.Document<unknown, {}, IQuizBattleParticipant, {}, mongoose.DefaultSchemaOptions> & IQuizBattleParticipant & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IQuizBattleParticipant, mongoose.Model<IQuizBattleParticipant, any, any, any, mongoose.Document<unknown, any, IQuizBattleParticipant, any, {}> & IQuizBattleParticipant & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IQuizBattleParticipant, mongoose.Document<unknown, {}, mongoose.FlatRecord<IQuizBattleParticipant>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IQuizBattleParticipant> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const Exam: mongoose.Model<IExam, {}, {}, {}, mongoose.Document<unknown, {}, IExam, {}, mongoose.DefaultSchemaOptions> & IExam & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IExam, mongoose.Model<IExam, any, any, any, mongoose.Document<unknown, any, IExam, any, {}> & IExam & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IExam, mongoose.Document<unknown, {}, mongoose.FlatRecord<IExam>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IExam> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
export declare const ExamAttempt: mongoose.Model<IExamAttempt, {}, {}, {}, mongoose.Document<unknown, {}, IExamAttempt, {}, mongoose.DefaultSchemaOptions> & IExamAttempt & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, mongoose.Schema<IExamAttempt, mongoose.Model<IExamAttempt, any, any, any, mongoose.Document<unknown, any, IExamAttempt, any, {}> & IExamAttempt & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IExamAttempt, mongoose.Document<unknown, {}, mongoose.FlatRecord<IExamAttempt>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IExamAttempt> & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}>>;
declare const _default: {
    LearningPath: mongoose.Model<ILearningPath, {}, {}, {}, mongoose.Document<unknown, {}, ILearningPath, {}, mongoose.DefaultSchemaOptions> & ILearningPath & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<ILearningPath, mongoose.Model<ILearningPath, any, any, any, mongoose.Document<unknown, any, ILearningPath, any, {}> & ILearningPath & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ILearningPath, mongoose.Document<unknown, {}, mongoose.FlatRecord<ILearningPath>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ILearningPath> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    Task: mongoose.Model<ITask, {}, {}, {}, mongoose.Document<unknown, {}, ITask, {}, mongoose.DefaultSchemaOptions> & ITask & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<ITask, mongoose.Model<ITask, any, any, any, mongoose.Document<unknown, any, ITask, any, {}> & ITask & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ITask, mongoose.Document<unknown, {}, mongoose.FlatRecord<ITask>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ITask> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    StudyMaterial: mongoose.Model<IStudyMaterial, {}, {}, {}, mongoose.Document<unknown, {}, IStudyMaterial, {}, mongoose.DefaultSchemaOptions> & IStudyMaterial & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IStudyMaterial, mongoose.Model<IStudyMaterial, any, any, any, mongoose.Document<unknown, any, IStudyMaterial, any, {}> & IStudyMaterial & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IStudyMaterial, mongoose.Document<unknown, {}, mongoose.FlatRecord<IStudyMaterial>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IStudyMaterial> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    ConceptMastery: mongoose.Model<IConceptMastery, {}, {}, {}, mongoose.Document<unknown, {}, IConceptMastery, {}, mongoose.DefaultSchemaOptions> & IConceptMastery & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IConceptMastery, mongoose.Model<IConceptMastery, any, any, any, mongoose.Document<unknown, any, IConceptMastery, any, {}> & IConceptMastery & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IConceptMastery, mongoose.Document<unknown, {}, mongoose.FlatRecord<IConceptMastery>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IConceptMastery> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    SRCard: mongoose.Model<ISRCard, {}, {}, {}, mongoose.Document<unknown, {}, ISRCard, {}, mongoose.DefaultSchemaOptions> & ISRCard & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<ISRCard, mongoose.Model<ISRCard, any, any, any, mongoose.Document<unknown, any, ISRCard, any, {}> & ISRCard & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, ISRCard, mongoose.Document<unknown, {}, mongoose.FlatRecord<ISRCard>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<ISRCard> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    QuizBattle: mongoose.Model<IQuizBattle, {}, {}, {}, mongoose.Document<unknown, {}, IQuizBattle, {}, mongoose.DefaultSchemaOptions> & IQuizBattle & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IQuizBattle, mongoose.Model<IQuizBattle, any, any, any, mongoose.Document<unknown, any, IQuizBattle, any, {}> & IQuizBattle & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IQuizBattle, mongoose.Document<unknown, {}, mongoose.FlatRecord<IQuizBattle>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IQuizBattle> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    QuizBattleParticipant: mongoose.Model<IQuizBattleParticipant, {}, {}, {}, mongoose.Document<unknown, {}, IQuizBattleParticipant, {}, mongoose.DefaultSchemaOptions> & IQuizBattleParticipant & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IQuizBattleParticipant, mongoose.Model<IQuizBattleParticipant, any, any, any, mongoose.Document<unknown, any, IQuizBattleParticipant, any, {}> & IQuizBattleParticipant & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IQuizBattleParticipant, mongoose.Document<unknown, {}, mongoose.FlatRecord<IQuizBattleParticipant>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IQuizBattleParticipant> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    Exam: mongoose.Model<IExam, {}, {}, {}, mongoose.Document<unknown, {}, IExam, {}, mongoose.DefaultSchemaOptions> & IExam & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IExam, mongoose.Model<IExam, any, any, any, mongoose.Document<unknown, any, IExam, any, {}> & IExam & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IExam, mongoose.Document<unknown, {}, mongoose.FlatRecord<IExam>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IExam> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
    ExamAttempt: mongoose.Model<IExamAttempt, {}, {}, {}, mongoose.Document<unknown, {}, IExamAttempt, {}, mongoose.DefaultSchemaOptions> & IExamAttempt & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, mongoose.Schema<IExamAttempt, mongoose.Model<IExamAttempt, any, any, any, mongoose.Document<unknown, any, IExamAttempt, any, {}> & IExamAttempt & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }, any>, {}, {}, {}, {}, mongoose.DefaultSchemaOptions, IExamAttempt, mongoose.Document<unknown, {}, mongoose.FlatRecord<IExamAttempt>, {}, mongoose.ResolveSchemaOptions<mongoose.DefaultSchemaOptions>> & mongoose.FlatRecord<IExamAttempt> & Required<{
        _id: mongoose.Types.ObjectId;
    }> & {
        __v: number;
    }>>;
};
export default _default;
//# sourceMappingURL=education.model.d.ts.map