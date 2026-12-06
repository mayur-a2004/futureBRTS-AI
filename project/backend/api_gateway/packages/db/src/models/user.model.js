"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.MongoUser = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const UserSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    profile: {
        bio: { type: String, default: '' },
        location: { type: String, default: '' },
        skills: [{ type: String }],
        socialLinks: {
            github: { type: String },
            linkedin: { type: String },
            twitter: { type: String },
            website: { type: String },
        },
        avatar: {
            url: { type: String },
            thumbnailUrl: { type: String },
            publicId: { type: String },
        },
    },
    education: {
        board: { type: String, default: '' },
        standard: { type: String, default: '' },
        section: { type: String, default: '' },
        stream: { type: String, default: '' },
        medium: { type: String, default: '' },
        rollNumber: { type: String, default: '' },
        enrollmentNo: { type: String, default: '' },
        schoolName: { type: String, default: '' },
        udiseCode: { type: String, default: '', index: true },
        city: { type: String, default: '' },
        tenantOrgId: { type: String, default: '', index: true },
        isSchoolStudent: { type: Boolean, default: true },
    },
    teacherDetails: {
        schoolName: { type: String, default: '' },
        udiseCode: { type: String, default: '' },
        teacherId: { type: String, default: '' },
        schoolAddress: { type: String, default: '' },
        subject: { type: String, default: '' },
        roleInSchool: { type: String, default: '' },
        gender: { type: String, default: '' },
        whatsappNumber: { type: String, default: '' },
        assignedClasses: [{ type: String }],
        assignedSubjects: [{ type: String }],
        assignedBoards: [{ type: String }],
        assignedMediums: [{ type: String }],
        assignedSchools: [{ type: String }],
    },
    parentDetails: {
        parentEmail: { type: String, lowercase: true, default: '' },
        parentPhone: { type: String, default: '' },
        parentEmailVerified: { type: Boolean, default: false },
        linkedStudents: [{
                studentId: { type: String },
                permanentBrtsId: { type: String },
                erpSchoolId: { type: String },
                relation: { type: String },
            }],
    },
    erpTokens: {
        accessTokenEnc: { type: String },
        refreshTokenEnc: { type: String },
        expiresAt: { type: Date },
        schoolId: { type: String },
        brtsView: { type: String },
        trackId: { type: String },
        erpClassId: { type: String, index: true },
        erpSectionId: { type: String, index: true },
        erpTrackId: { type: String, index: true },
        gradeNumber: { type: Number },
        sections: [{
                erpSectionId: { type: String },
                erpTrackId: { type: String },
                erpClassId: { type: String },
            }],
        studentId: { type: String },
    },
    learningPreferences: {
        preferredSubjects: [{ type: String }],
        studyTimePreference: {
            type: String,
            enum: ['morning', 'afternoon', 'evening', 'night'],
            default: 'evening'
        },
        difficultyPreference: {
            type: String,
            enum: ['easy', 'medium', 'hard', 'adaptive'],
            default: 'adaptive'
        },
        languagePreference: { type: String, default: 'english' },
        notificationSettings: {
            email: { type: Boolean, default: true },
            push: { type: Boolean, default: true },
            sms: { type: Boolean, default: false },
            homeworkReminders: { type: Boolean, default: true },
            testReminders: { type: Boolean, default: true },
            battleInvites: { type: Boolean, default: true },
            streakReminders: { type: Boolean, default: true },
        },
    },
    xp: { type: Number, default: 0 },
    level: { type: Number, default: 1 },
    badges: [{
            name: { type: String },
            icon: { type: String },
            unlockedAt: { type: Date, default: Date.now },
            category: { type: String },
        }],
    battleStats: {
        totalBattles: { type: Number, default: 0 },
        wins: { type: Number, default: 0 },
        losses: { type: Number, default: 0 },
        draws: { type: Number, default: 0 },
        totalDamageDealt: { type: Number, default: 0 },
        longestStreak: { type: Number, default: 0 },
        currentStreak: { type: Number, default: 0 },
        eloRating: { type: Number, default: 1200 },
    },
    onboardingStatus: {
        type: String,
        enum: ['NOT_STARTED', 'IN_PROGRESS', 'DONE'],
        default: 'NOT_STARTED'
    },
    onboardingStep: { type: Number, default: 0 },
    onboardingData: { type: mongoose_1.Schema.Types.Mixed, default: {} },
    lastActiveAt: { type: Date, default: Date.now, index: true },
    loginStreak: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
    deviceInfo: { type: String, default: '' },
    lastIpAddress: { type: String, default: '' },
    locationDetails: {
        ip: { type: String },
        city: { type: String },
        region: { type: String },
        country: { type: String },
        countryCode: { type: String },
        isp: { type: String },
    },
    sessionVersion: { type: Number, default: 0 },
}, { timestamps: true });
// Apply soft delete plugin
UserSchema.plugin(mongo_1.softDeletePlugin);
// Indexes
UserSchema.index({ prismaId: 1 }, { unique: true });
UserSchema.index({ 'education.tenantOrgId': 1 });
UserSchema.index({ 'education.udiseCode': 1 });
UserSchema.index({ 'erpTokens.erpClassId': 1 });
UserSchema.index({ 'erpTokens.erpSectionId': 1 });
UserSchema.index({ 'erpTokens.studentId': 1 });
UserSchema.index({ lastActiveAt: -1 });
UserSchema.index({ createdAt: -1 });
// Virtual for full name
UserSchema.virtual('fullName').get(function () {
    // This would need prismaId lookup - not available in Mongo directly
    return '';
});
// Methods
UserSchema.methods.getAge = function () {
    // Would need date of birth from Prisma
    return null;
};
// Static methods
UserSchema.statics.findByPrismaId = function (prismaId) {
    return this.findOne({ prismaId, deletedAt: null });
};
UserSchema.statics.findByTenantOrgId = function (tenantOrgId) {
    return this.find({ 'education.tenantOrgId': tenantOrgId, deletedAt: null });
};
exports.MongoUser = mongoose_1.default.model('User', UserSchema);
exports.default = exports.MongoUser;
//# sourceMappingURL=user.model.js.map