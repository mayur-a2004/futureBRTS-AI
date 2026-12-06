import mongoose, { Document } from 'mongoose';
export interface IMongoUser extends Document {
    _id: mongoose.Types.ObjectId;
    prismaId: string;
    profile?: {
        bio?: string;
        location?: string;
        skills?: string[];
        socialLinks?: {
            github?: string;
            linkedin?: string;
            twitter?: string;
            website?: string;
        };
        avatar?: {
            url: string;
            thumbnailUrl?: string;
            publicId?: string;
        };
    };
    education?: {
        board?: string;
        standard?: string;
        section?: string;
        stream?: string;
        medium?: string;
        rollNumber?: string;
        enrollmentNo?: string;
        schoolName?: string;
        udiseCode?: string;
        city?: string;
        tenantOrgId?: string;
        isSchoolStudent?: boolean;
    };
    teacherDetails?: {
        schoolName?: string;
        udiseCode?: string;
        teacherId?: string;
        schoolAddress?: string;
        subject?: string;
        roleInSchool?: string;
        gender?: string;
        whatsappNumber?: string;
        assignedClasses?: string[];
        assignedSubjects?: string[];
        assignedBoards?: string[];
        assignedMediums?: string[];
        assignedSchools?: string[];
    };
    parentDetails?: {
        parentEmail?: string;
        parentPhone?: string;
        parentEmailVerified?: boolean;
        linkedStudents?: Array<{
            studentId: string;
            permanentBrtsId: string;
            erpSchoolId: string;
            relation: string;
        }>;
    };
    erpTokens?: {
        accessTokenEnc?: string;
        refreshTokenEnc?: string;
        expiresAt?: Date;
        schoolId?: string;
        brtsView?: string;
        trackId?: string;
        erpClassId?: string;
        erpSectionId?: string;
        erpTrackId?: string;
        gradeNumber?: number;
        sections?: Array<{
            erpSectionId: string;
            erpTrackId: string;
            erpClassId: string;
        }>;
        studentId?: string;
    };
    learningPreferences?: {
        preferredSubjects?: string[];
        studyTimePreference?: 'morning' | 'afternoon' | 'evening' | 'night';
        difficultyPreference?: 'easy' | 'medium' | 'hard' | 'adaptive';
        languagePreference?: string;
        notificationSettings?: {
            email: boolean;
            push: boolean;
            sms: boolean;
            homeworkReminders: boolean;
            testReminders: boolean;
            battleInvites: boolean;
            streakReminders: boolean;
        };
    };
    xp?: number;
    level?: number;
    badges?: Array<{
        name: string;
        icon: string;
        unlockedAt: Date;
        category: string;
    }>;
    battleStats?: {
        totalBattles?: number;
        wins?: number;
        losses?: number;
        draws?: number;
        totalDamageDealt?: number;
        longestStreak?: number;
        currentStreak?: number;
        eloRating?: number;
    };
    onboardingStatus?: 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';
    onboardingStep?: number;
    onboardingData?: Record<string, unknown>;
    lastActiveAt?: Date;
    loginStreak?: number;
    lastLoginAt?: Date;
    deviceInfo?: string;
    lastIpAddress?: string;
    locationDetails?: {
        ip?: string;
        city?: string;
        region?: string;
        country?: string;
        countryCode?: string;
        isp?: string;
    };
    sessionVersion?: number;
    createdAt: Date;
    updatedAt: Date;
    deletedAt?: Date;
}
export declare const MongoUser: mongoose.Model<IMongoUser, {}, {}, {}, mongoose.Document<unknown, {}, IMongoUser, {}, {}> & IMongoUser & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
export default MongoUser;
//# sourceMappingURL=user.model.d.ts.map