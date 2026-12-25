// 👉 User schema jo login aur profile details store karta hai
// 👉 Isme local aur social (Google/GitHub) dono login supported hain

import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
    sessionVersion?: number;   // every session of the login ends when it goes up
    firstName: string;
    lastName: string;
    email: string;
    passwordHash?: string;
    dateOfBirth?: Date;
    age?: number;
    grade?: number;            // Class 6-12 — for quiz battle grade matching
    schoolName?: string;       // e.g. "DPS Gandhinagar" — for school leaderboard
    udiseCode?: string;        // e.g. "24070101501" — official Govt UDISE Code
    city?: string;             // e.g. "Gandhinagar" — for city-wise leaderboard
    tenantOrgId?: string;      // e.g. "mount_carmel_school"
    educationType?: 'k12' | 'higher_ed' | 'competitive';
    board?: string;            // e.g. "CBSE", "ICSE", "GSEB"
    standard?: string;         // e.g. "10", "11", "B.Tech"
    section?: string;          // e.g. "A", "B", "CSE-1"
    stream?: string;           // e.g. "Science", "Commerce", "Arts"
    medium?: string;           // e.g. "english", "hindi", "gujarati"
    mobile_number?: string;
    rollNumber?: string;       // e.g. "14"
    life_stage?: string;       // onboarding: school / college / competitive / working
    field?: string;            // onboarding: field of study or work
    class_level?: string;      // onboarding: class/year level
    final_goal?: string;       // onboarding: user's final goal
    target_outcome?: string;   // onboarding: target outcome
    enrollmentNo?: string;     // e.g. "12-ER-2026-1001"
    isSchoolStudent?: boolean;
    avatarUrl?: string;
    avatar?: string;
    branch?: string;
    semester?: string;
    provider: 'local' | 'google' | 'github' | 'erp_sso';
    parentDetails?: {
        parentEmail?: string;
        parentPhone?: string;
        parentEmailVerified?: boolean;
        parentVerificationToken?: string;
    };
    xp?: number;
    level?: number;
    battleStats?: {
        totalBattles?: number;
        wins?: number;
        losses?: number;
        draws?: number;
        totalDamageDealt?: number;
        longestStreak?: number;
    };
    badges?: Array<{
        name: string;
        icon: string;
        unlockedAt?: Date;
    }>;
    onboarding_status?: 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';
    resetPasswordToken?: string;
    resetPasswordExpiry?: Date;
    onboardingCompleted: boolean;
    profile?: {
        type?: string;
        bio?: string;
        location?: string;
        skills?: string[];
        socialLinks?: {
            github?: string;
            linkedin?: string;
            twitter?: string;
            website?: string;
        };
    };
    role: 'user' | 'admin' | 'teacher' | 'STUDENT' | 'TEACHER';
    status: 'active' | 'inactive' | 'suspended' | 'pending_erasure';
    tokenBalance: number;
    isPremium: boolean;
    subscriptionTier: 'free' | 'day' | 'week' | 'monthly' | '3_month' | '6_month' | 'yearly' | 'school_premium';
    subscriptionExpiresAt?: Date;
    lastTokenRefreshedAt: Date;
    adConsumptionCount: number;
    lastActiveAt: Date;
    lastDailyChallengePlayedAt?: Date; // To track daily challenge limit
    isTeacher?: boolean;
    teacherDetails?: {
        schoolName?: string;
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
    lastIpAddress?: string;
    registeredIpAddress?: string;
    locationDetails?: {
        ip?: string;
        city?: string;
        region?: string;
        country?: string;
        countryCode?: string;
        isp?: string;
    };
    deviceInfo?: string;
    // Per-school feature toggles synced from ERP via school.features_updated webhook
    enabledFeatures?: Record<string, boolean>;
    // ERP Integration fields
    permanentBrtsId?: string;
    erpTokens?: {
        accessTokenEnc?: string;
        refreshTokenEnc?: string;
        expiresAt?: Date;
        schoolId?: string;
        brtsView?: string;
        trackId?: string;
        // P2 fields (Contract 13.4)
        erpClassId?: string;
        erpSectionId?: string;
        erpTrackId?: string;
        gradeNumber?: number;
        sections?: Array<{ erpSectionId: string; erpTrackId: string; erpClassId: string }>;
        studentId?: string;
    };
    languagePreference?: string;
    linkedStudents?: Array<{ studentId: string; permanentBrtsId: string; erpSchoolId: string }>;
    lastErpSyncAt?: Date;
    consentState?: 'GIVEN' | 'WITHDRAWN';
    consentVersion?: string;
    consentGivenBy?: string;
    dataHidden?: boolean;
    dataHiddenBy?: string;
    dataHiddenAt?: Date;
    erasureRequestedAt?: Date;
    createdAt: Date;
}

const UserSchema: Schema = new Schema({
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, select: false },
    dateOfBirth: { type: Date },
    age: { type: Number },
    grade: { type: Number },          // Class 6-12
    schoolName: { type: String, default: '' },      // "DPS Gandhinagar"
    udiseCode: { type: String, default: '', index: true },       // "24070101501"
    city: { type: String, default: '' },
    tenantOrgId: { type: String, default: '', index: true },
    educationType: { type: String, enum: ['k12', 'higher_ed', 'competitive'], default: 'k12' },
    board: { type: String, default: '' },
    standard: { type: String, default: '' },
    section: { type: String, default: '' },
    stream: { type: String, default: '' },
    medium: { type: String, default: '' },
    mobile_number: { type: String, default: '' },
    rollNumber: { type: String, default: '' },
    enrollmentNo: { type: String, default: '' },
    isSchoolStudent: { type: Boolean, default: true },
    // P0-9: Flag to identify old bulk-synced ERP users (disabled until ERP API integration)
    isBulkSyncedFromErp: { type: Boolean, default: false, index: true },
    avatarUrl: { type: String, default: '' },
    avatar: { type: String, default: '' },
    branch: { type: String, default: '' },
    semester: { type: String, default: '' },
    provider: { type: String, enum: ['local', 'google', 'github', 'erp_sso'], default: 'local' },
    auth_source: { type: String, default: 'Direct Email Registration' },
    parentDetails: {
        parentEmail: { type: String, lowercase: true, default: "" },
        parentPhone: { type: String, default: "" },
        parentEmailVerified: { type: Boolean, default: false },
        parentVerificationToken: { type: String, default: "" }
    },
    xp: { type: Number, default: 0 },
    level: { type: Number, default: 1 },
    battleStats: {
        totalBattles: { type: Number, default: 0 },
        wins: { type: Number, default: 0 },
        losses: { type: Number, default: 0 },
        draws: { type: Number, default: 0 },
        totalDamageDealt: { type: Number, default: 0 },
        longestStreak: { type: Number, default: 0 }
    },
    badges: [{
        name: { type: String },
        icon: { type: String },
        unlockedAt: { type: Date, default: Date.now }
    }],
    onboarding_status: { type: String, enum: ['NOT_STARTED', 'IN_PROGRESS', 'DONE'], default: 'NOT_STARTED' },
    onboardingCompleted: { type: Boolean, default: false },
    profile: {
        type: { type: String },
        bio: { type: String, default: '' },
        location: { type: String, default: '' },
        skills: { type: [String], default: [] },
        socialLinks: {
            github: { type: String },
            linkedin: { type: String },
            twitter: { type: String },
            website: { type: String }
        }
    },
    role: { type: String, enum: ['user', 'admin', 'teacher', 'student', 'TEACHER', 'STUDENT'], default: 'STUDENT' },
    status: { type: String, enum: ['active', 'inactive', 'suspended', 'pending_erasure'], default: 'active' },
    tokenBalance: { type: Number, default: 1000 }, // 1000 for new users as requested
    isPremium: { type: Boolean, default: false },
    subscriptionTier: { type: String, enum: ['free', 'day', 'week', 'monthly', '3_month', '6_month', 'yearly', 'school_premium'], default: 'free' },
    subscriptionExpiresAt: { type: Date },
    lastTokenRefreshedAt: { type: Date, default: Date.now },
    adConsumptionCount: { type: Number, default: 0 },
    lastActiveAt: { type: Date, default: Date.now },
    lastDailyChallengePlayedAt: { type: Date },
    resetPasswordToken: { type: String },

    resetPasswordExpiry: { type: Date },
    teacherDetails: {
        schoolName: { type: String, default: '' },
        udiseCode: { type: String, default: '' },
        teacherId: { type: String, default: '' },
        schoolAddress: { type: String, default: '' },
        subject: { type: String, default: '' },
        roleInSchool: { type: String, default: '' },
        gender: { type: String, default: '' },
        whatsappNumber: { type: String, default: '' },
        assignedClasses: { type: [String], default: [] },
        assignedSubjects: { type: [String], default: [] },
        assignedMediums: { type: [String], default: [] },
        assignedBoards: { type: [String], default: [] },
        assignedSchools: { type: [String], default: [] }
    },
    lastIpAddress: { type: String, default: '' },
    registeredIpAddress: { type: String, default: '' },
    locationDetails: {
        ip: { type: String, default: '' },
        city: { type: String, default: '' },
        region: { type: String, default: '' },
        country: { type: String, default: '' },
        countryCode: { type: String, default: '' },
        isp: { type: String, default: '' }
    },
    deviceInfo: { type: String, default: '' },
    // P0-18: Per-user session version for forced logout / token invalidation
    sessionVersion: { type: Number, default: 0 },
    // ERP Integration fields
    permanentBrtsId: { type: String, default: '', index: true },
    erpTokens: {
        accessTokenEnc: { type: String },
        refreshTokenEnc: { type: String },
        expiresAt: { type: Date },
        schoolId: { type: String },
        brtsView: { type: String },
        trackId: { type: String },
        // P2 fields (Contract 13.4)
        erpClassId: { type: String },
        erpSectionId: { type: String },
        erpTrackId: { type: String },
        gradeNumber: { type: Number },
        sections: [{
            erpSectionId: { type: String },
            erpTrackId: { type: String },
            erpClassId: { type: String }
        }],
        studentId: { type: String }
    },
    languagePreference: { type: String },
    linkedStudents: [{
        studentId: { type: String },
        permanentBrtsId: { type: String },
        erpSchoolId: { type: String }
    }],
    lastErpSyncAt: { type: Date },
    consentState: { type: String, enum: ['GIVEN', 'WITHDRAWN'] },
    consentVersion: { type: String },
    consentGivenBy: { type: String },
    dataHidden: { type: Boolean, default: false },
    dataHiddenBy: { type: String },
    dataHiddenAt: { type: Date },
    erasureRequestedAt: { type: Date },
    enabledFeatures: { type: Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now }
});

// 👉 Janam tarikh se age calculate karne ka logic
UserSchema.pre('save', function (this: IUser, next) {
    if (this.dateOfBirth) {
        const today = new Date();
        let age = today.getFullYear() - (this.dateOfBirth as Date).getFullYear();
        const m = today.getMonth() - (this.dateOfBirth as Date).getMonth();
        if (m < 0 || (m === 0 && today.getDate() < (this.dateOfBirth as Date).getDate())) {
            age--;
        }
        this.age = age;
    }
    next();
});

export default mongoose.model<IUser>('User', UserSchema);


