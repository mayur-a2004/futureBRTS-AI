import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

// MongoDB User Model (extends Prisma User with flexible fields)
export interface IMongoUser extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string; // Reference to PostgreSQL User

  // Flexible profile data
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

  // Education specific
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

  // Teacher specific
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

  // Parent specific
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

  // ERP tokens (encrypted)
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
    sections?: Array<{ erpSectionId: string; erpTrackId: string; erpClassId: string }>;
    studentId?: string;
  };

  // Learning preferences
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

  // Gamification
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

  // Onboarding
  onboardingStatus?: 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';
  onboardingStep?: number;
  onboardingData?: Record<string, unknown>;

  // Activity tracking
  lastActiveAt?: Date;
  loginStreak?: number;
  lastLoginAt?: Date;

  // Device & location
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

  // Session version for forced logout
  sessionVersion?: number;

  // Timestamps
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const UserSchema = new Schema<IMongoUser>({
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
  onboardingData: { type: Schema.Types.Mixed, default: {} },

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
UserSchema.plugin(softDeletePlugin);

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
UserSchema.virtual('fullName').get(function() {
  // This would need prismaId lookup - not available in Mongo directly
  return '';
});

// Methods
UserSchema.methods.getAge = function(): number | null {
  // Would need date of birth from Prisma
  return null;
};

// Static methods
UserSchema.statics.findByPrismaId = function(prismaId: string) {
  return this.findOne({ prismaId, deletedAt: null });
};

UserSchema.statics.findByTenantOrgId = function(tenantOrgId: string) {
  return this.find({ 'education.tenantOrgId': tenantOrgId, deletedAt: null });
};

export const MongoUser = mongoose.model<IMongoUser>('User', UserSchema);
export default MongoUser;