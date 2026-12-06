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
exports.CalendarEventSync = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const CalendarEventSyncSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    eventId: { type: String, required: true, unique: true, index: true },
    erpSchoolId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    description: { type: String },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true, index: true },
    allDay: { type: Boolean, default: false },
    eventType: {
        type: String,
        enum: ['HOLIDAY', 'EXAM', 'PTM', 'EVENT', 'HOLIDAY_LIST', 'EXAM_SCHEDULE', 'ACTIVITY', 'MEETING'],
        default: 'EVENT',
        index: true,
    },
    category: {
        type: String,
        enum: ['ACADEMIC', 'ADMINISTRATIVE', 'CULTURAL', 'SPORTS', 'HOLIDAY'],
        default: 'ACADEMIC',
        index: true,
    },
    targetAudience: {
        type: String,
        enum: ['ALL', 'STUDENTS', 'TEACHERS', 'PARENTS', 'STAFF', 'CLASS', 'SECTION'],
        default: 'ALL',
        index: true,
    },
    targetClasses: [{ type: String }],
    targetSections: [{ type: String }],
    location: { type: String },
    isRecurring: { type: Boolean, default: false },
    recurrenceRule: { type: String },
    color: { type: String, default: '#4f46e5' },
    isPublic: { type: Boolean, default: true },
    status: {
        type: String,
        enum: ['SCHEDULED', 'ONGOING', 'COMPLETED', 'CANCELLED', 'POSTPONED'],
        default: 'SCHEDULED',
        index: true,
    },
    organizerId: { type: String },
    organizerName: { type: String },
    reminderSettings: {
        beforeEvent: [{ type: Number }],
        notificationTypes: [{ type: String, enum: ['EMAIL', 'SMS', 'PUSH', 'IN_APP'] }],
    },
}, { timestamps: true });
CalendarEventSyncSchema.plugin(mongo_1.softDeletePlugin);
// Indexes
CalendarEventSyncSchema.index({ erpSchoolId: 1, startDate: 1, endDate: 1 });
CalendarEventSyncSchema.index({ erpSchoolId: 1, eventType: 1, startDate: 1 });
CalendarEventSyncSchema.index({ erpSchoolId: 1, category: 1, startDate: 1 });
CalendarEventSyncSchema.index({ erpSchoolId: 1, targetAudience: 1, startDate: 1 });
CalendarEventSyncSchema.index({ erpSchoolId: 1, status: 1, startDate: 1 });
CalendarEventSyncSchema.index({ startDate: 1, endDate: 1 });
// Virtual for checking if event is upcoming
CalendarEventSyncSchema.virtual('isUpcoming').get(function () {
    return this.status === 'SCHEDULED' && this.startDate > new Date();
});
// Virtual for checking if event is currently ongoing
CalendarEventSyncSchema.virtual('isOngoing').get(function () {
    const now = new Date();
    return this.status === 'ONGOING' || (this.status === 'SCHEDULED' && this.startDate <= new Date() && this.endDate >= new Date());
});
// Virtual for event duration in minutes
CalendarEventSyncSchema.virtual('durationMinutes').get(function () {
    return Math.round((this.endDate.getTime() - this.startDate.getTime()) / (1000 * 60));
});
// Methods
CalendarEventSyncSchema.methods.canView = function (userRole, userSections, userClasses) {
    if (this.targetAudience === 'ALL')
        return true;
    if (this.targetAudience === userRole.toUpperCase())
        return true;
    if (this.targetAudience === 'CLASS' && this.targetClasses.some(c => userClasses.includes(c)))
        return true;
    if (this.targetAudience === 'SECTION' && this.targetSections.some(s => userSections.includes(s)))
        return true;
    return false;
};
CalendarEventSyncSchema.methods.checkIsUpcoming = function () {
    return this.status === 'SCHEDULED' && this.startDate > new Date();
};
CalendarEventSyncSchema.methods.checkIsOngoing = function () {
    var now = new Date();
    return (this.status === 'ONGOING') ||
        (this.status === 'SCHEDULED' && this.startDate <= now && this.endDate >= now);
};
CalendarEventSyncSchema.methods.getTimeUntilStart = function () {
    return this.startDate.getTime() - Date.now();
};
CalendarEventSyncSchema.methods.getTimeUntilEnd = function () {
    return this.endDate.getTime() - Date.now();
};
CalendarEventSyncSchema.methods.addReminder = function (minutesBefore, type) {
    if (!this.reminderSettings) {
        this.reminderSettings = { beforeEvent: [], notificationTypes: [] };
    }
    if (!this.reminderSettings.beforeEvent.includes(minutesBefore)) {
        this.reminderSettings.beforeEvent.push(minutesBefore);
        this.reminderSettings.beforeEvent.sort((a, b) => a - b);
    }
    if (!this.reminderSettings.notificationTypes.includes(type)) {
        this.reminderSettings.notificationTypes.push(type);
    }
    return this.save();
};
// Statics
CalendarEventSyncSchema.statics.findUpcoming = function (erpSchoolId, userRole, userSections, userClasses, daysAhead = 30, limit = 50) {
    const now = new Date();
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + daysAhead);
    return this.find({
        erpSchoolId,
        status: { $in: ['SCHEDULED', 'ONGOING'] },
        startDate: { $gte: new Date(), $lte: new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000) },
        $or: [
            { targetAudience: 'ALL' },
            { targetAudience: userRole.toUpperCase() },
            { targetAudience: 'CLASS', targetClasses: { $in: userClasses } },
            { targetAudience: 'SECTION', targetSections: { $in: userSections } },
        ],
        deletedAt: null,
    })
        .sort({ startDate: 1 })
        .limit(limit);
};
CalendarEventSyncSchema.statics.findByDateRange = function (erpSchoolId, startDate, endDate, filters = {}, limit = 100) {
    const query = {
        erpSchoolId,
        startDate: { $gte: startDate, $lte: endDate },
        deletedAt: null,
    };
    if (filters.eventType)
        query.eventType = filters.eventType;
    if (filters.category)
        query.category = filters.category;
    if (filters.targetAudience)
        query.targetAudience = filters.targetAudience;
    return this.find(query)
        .sort({ startDate: 1 })
        .limit(limit);
};
CalendarEventSyncSchema.statics.getTodaysEvents = function (erpSchoolId) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return this.find({
        erpSchoolId,
        startDate: { $gte: today, $lt: tomorrow },
        status: { $in: ['SCHEDULED', 'ONGOING'] },
        deletedAt: null,
    }).sort({ startDate: 1 });
};
CalendarEventSyncSchema.statics.getThisWeeksEvents = function (erpSchoolId) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nextWeek = new Date(today);
    nextWeek.setDate(nextWeek.getDate() + 7);
    return this.find({
        erpSchoolId,
        startDate: { $gte: today, $lt: nextWeek },
        status: { $in: ['SCHEDULED', 'ONGOING'] },
        deletedAt: null,
    }).sort({ startDate: 1 });
};
CalendarEventSyncSchema.statics.getEventsByType = function (erpSchoolId, eventType, startDate, endDate, limit = 50) {
    const query = { erpSchoolId, eventType, deletedAt: null };
    if (startDate || endDate) {
        query.startDate = {};
        if (startDate)
            query.startDate.$gte = startDate;
        if (endDate)
            query.startDate.$lte = endDate;
    }
    return this.find(query)
        .sort({ startDate: 1 })
        .limit(limit);
};
CalendarEventSyncSchema.statics.getHolidayList = function (erpSchoolId, academicYear) {
    const query = {
        erpSchoolId,
        eventType: 'HOLIDAY',
        category: 'HOLIDAY',
        deletedAt: null,
    };
    if (academicYear) {
        const year = parseInt(academicYear);
        const start = new Date(year, 3, 1); // April 1st
        const end = new Date(year + 1, 2, 31); // March 31st
        query.startDate = { $gte: start, $lte: end };
    }
    return this.find(query).sort({ startDate: 1 });
};
CalendarEventSyncSchema.statics.getExamSchedule = function (erpSchoolId, className, section) {
    const query = {
        erpSchoolId,
        eventType: 'EXAM',
        deletedAt: null,
    };
    if (className)
        query.targetClasses = className;
    if (section)
        query.targetSections = section;
    return this.find(query)
        .sort({ startDate: 1 });
};
exports.CalendarEventSync = mongoose_1.default.model('CalendarEventSync', CalendarEventSyncSchema);
exports.default = exports.CalendarEventSync;
//# sourceMappingURL=calendar.model.js.map