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
exports.TimetableSync = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const mongo_1 = require("../mongo");
const TimetableEntrySchema = new mongoose_1.Schema({
    periodId: { type: String, required: true },
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
    periodNumber: { type: Number, required: true, min: 1 },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    subjectId: { type: String, required: true },
    subjectName: { type: String, required: true },
    teacherId: { type: String, required: true },
    teacherName: { type: String, required: true },
    classroomId: { type: String },
    classroomName: { type: String },
    sectionId: { type: String, required: true },
    className: { type: String, required: true },
    sectionName: { type: String, required: true },
    isRecurring: { type: Boolean, default: true },
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date },
    timetableVersion: { type: Number, default: 1 },
}, { _id: false });
const TimetableSyncSchema = new mongoose_1.Schema({
    prismaId: { type: String, required: true, unique: true, index: true },
    // Either teacher or section (mutually exclusive)
    teacherId: { type: String, index: true, sparse: true },
    teacherName: { type: String },
    sectionId: { type: String, index: true, sparse: true },
    className: { type: String },
    sectionName: { type: String },
    erpSchoolId: { type: String, required: true, index: true },
    entries: [TimetableEntrySchema],
    timetableVersion: { type: Number, default: 1 },
    lastUpdated: { type: Date, default: Date.now },
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date },
}, { timestamps: true });
// Apply soft delete plugin
TimetableSyncSchema.plugin(mongo_1.softDeletePlugin);
// Indexes
TimetableSyncSchema.index({ teacherId: 1, erpSchoolId: 1 }, { unique: true, sparse: true });
TimetableSyncSchema.index({ sectionId: 1, erpSchoolId: 1 }, { unique: true, sparse: true });
TimetableSyncSchema.index({ erpSchoolId: 1, lastUpdated: -1 });
// Methods
const TimetableSyncSchemaMethods = {
    /**
     * Get entries for a specific day of week
     */
    getEntriesForDay: function (dayOfWeek) {
        return this.entries
            .filter(function (entry) { return entry.dayOfWeek === dayOfWeek; })
            .sort(function (a, b) { return a.periodNumber - b.periodNumber; });
    },
    /**
     * Get entries for a specific subject
     */
    getEntriesForSubject: function (subjectId) {
        return this.entries.filter(function (entry) { return entry.subjectId === subjectId; });
    },
    /**
     * Get entries for a specific teacher
     */
    getEntriesForTeacher: function (teacherId) {
        return this.entries.filter(function (entry) { return entry.teacherId === teacherId; });
    },
    /**
     * Get entries for a specific section
     */
    getEntriesForSection: function (sectionId) {
        return this.entries.filter(function (entry) { return entry.sectionId === sectionId; });
    },
    /**
     * Get today's entries (based on current day of week)
     */
    getTodaysEntries: function () {
        var today = new Date().getDay(); // 0 = Sunday, 1 = Monday, etc.
        return this.getEntriesForDay(today);
    },
    /**
     * Get tomorrow's entries
     */
    getTomorrowsEntries: function () {
        var tomorrow = (new Date().getDay() + 1) % 7;
        return this.getEntriesForDay(tomorrow);
    },
    /**
     * Get this week's entries
     */
    getThisWeeksEntries: function () {
        var today = new Date();
        var dayOfWeek = today.getDay(); // 0 = Sunday
        var startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - dayOfWeek);
        startOfWeek.setHours(0, 0, 0, 0);
        var endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        endOfWeek.setHours(23, 59, 59, 999);
        return this.entries.filter(function (entry) {
            var entryDate = new Date(entry.effectiveFrom);
            return entryDate >= startOfWeek && entryDate <= endOfWeek;
        });
    },
    /**
     * Check if timetable is currently active
     */
    isActive: function () {
        var now = new Date();
        return this.effectiveFrom <= now && (!this.effectiveTo || this.effectiveTo > now);
    },
    /**
     * Get next class for a teacher/section
     */
    getNextClass: function (referenceTime) {
        if (!referenceTime)
            referenceTime = new Date();
        var currentDay = referenceTime.getDay();
        var currentTime = referenceTime.toTimeString().slice(0, 5); // HH:mm
        // Check today's entries after current time
        var todaysEntries = this.getEntriesForDay(referenceTime.getDay())
            .filter(function (entry) { return entry.startTime > currentTime; })
            .sort(function (a, b) { return a.startTime.localeCompare(b.startTime); });
        if (todaysEntries.length > 0) {
            return todaysEntries[0];
        }
        // Check next days
        for (var i = 1; i <= 7; i++) {
            var day = (referenceTime.getDay() + i) % 7;
            var entries = this.getEntriesForDay(day);
            if (entries.length > 0) {
                return entries[0];
            }
        }
        return null;
    },
    /**
     * Get free periods for a teacher/section
     */
    getFreePeriods: function (dayOfWeek, totalPeriods) {
        if (!totalPeriods)
            totalPeriods = 8;
        var dayEntries = this.getEntriesForDay(dayOfWeek);
        var occupiedPeriods = {};
        dayEntries.forEach(function (e) { occupiedPeriods[e.periodNumber] = true; });
        var freePeriods = [];
        for (var i = 1; i <= totalPeriods; i++) {
            if (!occupiedPeriods[i]) {
                freePeriods.push(i);
            }
        }
        return freePeriods;
    },
    /**
     * Get weekly overview
     */
    getWeeklyOverview: function () {
        var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        var overview = {};
        for (var day = 0; day < 7; day++) {
            var entries = this.getEntriesForDay(day);
            overview[days[day]] = {
                count: entries.length,
                periods: entries.map(function (e) {
                    return {
                        period: e.periodNumber,
                        subject: e.subjectName,
                        time: e.startTime + ' - ' + e.endTime,
                        classroom: e.classroomName,
                    };
                }),
            };
        }
        return overview;
    },
};
// Apply methods
Object.keys(TimetableSyncSchemaMethods).forEach(function (key) {
    TimetableSyncSchema.methods[key] = TimetableSyncSchemaMethods[key];
});
exports.TimetableSync = mongoose_1.default.model('TimetableSync', TimetableSyncSchema);
exports.default = exports.TimetableSync;
//# sourceMappingURL=timetable.model.js.map