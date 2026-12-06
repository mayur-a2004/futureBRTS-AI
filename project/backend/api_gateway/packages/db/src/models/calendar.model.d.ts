import mongoose, { Document } from 'mongoose';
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
export declare const CalendarEventSync: mongoose.Model<ICalendarEventSync, {}, {}, {}, mongoose.Document<unknown, {}, ICalendarEventSync, {}, {}> & ICalendarEventSync & Required<{
    _id: mongoose.Types.ObjectId;
}> & {
    __v: number;
}, any>;
export default CalendarEventSync;
//# sourceMappingURL=calendar.model.d.ts.map