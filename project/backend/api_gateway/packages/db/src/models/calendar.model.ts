import mongoose, { Schema, Document } from 'mongoose';
import { softDeletePlugin } from '../mongo';

/**
 * Calendar Event Sync Model
 * Stores calendar events synced from ERP for BRTS display
 */
export interface ICalendarEventSync extends Document {
  _id: mongoose.Types.ObjectId;
  prismaId: string;
  eventId: string;
  erpSchoolId: string;
  title: string;
  description?: string;
  startDate: Date;
  endDate: Date;
  allDay: boolean;
  eventType: 'HOLIDAY' | 'EXAM' | 'PTM' | 'EVENT' | 'HOLIDAY_LIST' | 'EXAM_SCHEDULE' | 'ACTIVITY' | 'MEETING';
  category: 'ACADEMIC' | 'ADMINISTRATIVE' | 'CULTURAL' | 'SPORTS' | 'HOLIDAY';
  targetAudience: 'ALL' | 'STUDENTS' | 'TEACHERS' | 'PARENTS' | 'STAFF' | 'CLASS' | 'SECTION';
  targetClasses: string[];
  targetSections: string[];
  location?: string;
  isRecurring: boolean;
  recurrenceRule?: string;
  color?: string;
  isPublic: boolean;
  status: 'SCHEDULED' | 'ONGOING' | 'COMPLETED' | 'CANCELLED' | 'POSTPONED';
  organizerId?: string;
  organizerName?: string;
  reminderSettings?: {
    beforeEvent: number[];
    notificationTypes: ('EMAIL' | 'SMS' | 'PUSH' | 'IN_APP')[];
  };
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

const CalendarEventSyncSchema = new Schema<ICalendarEventSync>({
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

CalendarEventSyncSchema.plugin(softDeletePlugin);

// Indexes
CalendarEventSyncSchema.index({ erpSchoolId: 1, startDate: 1, endDate: 1 });
CalendarEventSyncSchema.index({ erpSchoolId: 1, eventType: 1, startDate: 1 });
CalendarEventSyncSchema.index({ erpSchoolId: 1, category: 1, startDate: 1 });
CalendarEventSyncSchema.index({ erpSchoolId: 1, targetAudience: 1, startDate: 1 });
CalendarEventSyncSchema.index({ erpSchoolId: 1, status: 1, startDate: 1 });
CalendarEventSyncSchema.index({ startDate: 1, endDate: 1 });

// Virtual for checking if event is upcoming
CalendarEventSyncSchema.virtual('isUpcoming').get(function() {
  return this.status === 'SCHEDULED' && this.startDate > new Date();
});

// Virtual for checking if event is currently ongoing
CalendarEventSyncSchema.virtual('isOngoing').get(function() {
  const now = new Date();
  return this.status === 'ONGOING' || (this.status === 'SCHEDULED' && this.startDate <= new Date() && this.endDate >= new Date());
});

// Virtual for event duration in minutes
CalendarEventSyncSchema.virtual('durationMinutes').get(function() {
  return Math.round((this.endDate.getTime() - this.startDate.getTime()) / (1000 * 60));
});

// Methods
CalendarEventSyncSchema.methods.canView = function(userRole: string, userSections: string[], userClasses: string[]): boolean {
  if (this.targetAudience === 'ALL') return true;
  if (this.targetAudience === userRole.toUpperCase()) return true;
  if (this.targetAudience === 'CLASS' && this.targetClasses.some(c => userClasses.includes(c))) return true;
  if (this.targetAudience === 'SECTION' && this.targetSections.some(s => userSections.includes(s))) return true;
  return false;
};

CalendarEventSyncSchema.methods.checkIsUpcoming = function(): boolean {
  return this.status === 'SCHEDULED' && this.startDate > new Date();
};

CalendarEventSyncSchema.methods.checkIsOngoing = function(): boolean {
  var now = new Date();
  return (this.status === 'ONGOING') ||
    (this.status === 'SCHEDULED' && this.startDate <= now && this.endDate >= now);
};

CalendarEventSyncSchema.methods.getTimeUntilStart = function(): number {
  return this.startDate.getTime() - Date.now();
};

CalendarEventSyncSchema.methods.getTimeUntilEnd = function(): number {
  return this.endDate.getTime() - Date.now();
};

CalendarEventSyncSchema.methods.addReminder = function(minutesBefore: number, type: 'EMAIL' | 'SMS' | 'PUSH' | 'IN_APP') {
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
CalendarEventSyncSchema.statics.findUpcoming = function(
  erpSchoolId: string,
  userRole: string,
  userSections: string[],
  userClasses: string[],
  daysAhead: number = 30,
  limit: number = 50
) {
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

CalendarEventSyncSchema.statics.findByDateRange = function(
  erpSchoolId: string,
  startDate: Date,
  endDate: Date,
  filters: {
    eventType?: string;
    category?: string;
    targetAudience?: string;
  } = {},
  limit: number = 100
) {
  const query: any = {
    erpSchoolId,
    startDate: { $gte: startDate, $lte: endDate },
    deletedAt: null,
  };

  if (filters.eventType) query.eventType = filters.eventType;
  if (filters.category) query.category = filters.category;
  if (filters.targetAudience) query.targetAudience = filters.targetAudience;

  return this.find(query)
    .sort({ startDate: 1 })
    .limit(limit);
};

CalendarEventSyncSchema.statics.getTodaysEvents = function(erpSchoolId: string) {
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

CalendarEventSyncSchema.statics.getThisWeeksEvents = function(erpSchoolId: string) {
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

CalendarEventSyncSchema.statics.getEventsByType = function(
  erpSchoolId: string,
  eventType: string,
  startDate?: Date,
  endDate?: Date,
  limit: number = 50
) {
  const query: any = { erpSchoolId, eventType, deletedAt: null };

  if (startDate || endDate) {
    query.startDate = {};
    if (startDate) query.startDate.$gte = startDate;
    if (endDate) query.startDate.$lte = endDate;
  }

  return this.find(query)
    .sort({ startDate: 1 })
    .limit(limit);
};

CalendarEventSyncSchema.statics.getHolidayList = function(
  erpSchoolId: string,
  academicYear?: string
) {
  const query: any = {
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

CalendarEventSyncSchema.statics.getExamSchedule = function(
  erpSchoolId: string,
  className?: string,
  section?: string
) {
  const query: any = {
    erpSchoolId,
    eventType: 'EXAM',
    deletedAt: null,
  };

  if (className) query.targetClasses = className;
  if (section) query.targetSections = section;

  return this.find(query)
    .sort({ startDate: 1 });
};

export const CalendarEventSync = mongoose.model<ICalendarEventSync>('CalendarEventSync', CalendarEventSyncSchema);
export default CalendarEventSync;