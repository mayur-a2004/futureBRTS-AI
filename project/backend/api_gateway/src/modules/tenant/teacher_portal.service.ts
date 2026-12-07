import crypto from 'crypto';
import { 
  TeacherAssignmentModel, 
  HomeworkSubmissionModel, 
  AttendanceRecordModel, 
  TimetableScheduleModel, 
  TeacherExamPaperModel,
  LiveExamRoomModel,
  SchoolCalendarEventModel,
  SchoolExamScheduleModel,
  SchoolRollNoConfigModel
} from './teacher_portal.model';
import { VisionHomeworkCheckerService } from '../homework/vision_homework_checker.service';
import { TenantUserModel } from './tenant_user.model';
import User from '../auth/user.model';
import { TenantAnalyticsLogModel } from './tenant_analytics_log.model';

export const cleanTenantOrgId = (name: string): string => {
  if (!name) return '';
  return name.toLowerCase().trim().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
};

export class TeacherPortalService {

  // --- 1. HOMEWORK & ASSIGNMENTS ---
  static async createAssignment(params: {
    tenantOrgId: string;
    classId: string;
    grade: string;
    section?: string;
    subject: string;
    board?: string;
    chapter?: string;
    topic?: string;
    language?: string;
    mode?: 'AI_GEN' | 'MANUAL_EDITOR';
    rubric?: string;
    teacherId: string;
    teacherName: string;
    title: string;
    description: string;
    attachmentUrl?: string;
    videoUrl?: string;
    attachmentType?: 'IMAGE' | 'PDF' | 'VIDEO' | 'NONE';
    maxScore?: number;
    dueDate: Date;
  }): Promise<any> {
    const assignment = await (TeacherAssignmentModel as any).create({
      tenantOrgId: params.tenantOrgId,
      classId: params.classId,
      grade: params.grade,
      section: params.section || '',
      subject: params.subject,
      board: params.board || '',
      chapter: params.chapter || '',
      topic: params.topic || '',
      language: params.language || '',
      mode: params.mode || 'MANUAL_EDITOR',
      rubric: params.rubric || '',
      teacherId: params.teacherId,
      teacherName: params.teacherName,
      title: params.title,
      description: params.description,
      attachmentUrl: params.attachmentUrl || '',
      videoUrl: params.videoUrl || '',
      attachmentType: params.attachmentType || 'NONE',
      maxScore: params.maxScore || 0,
      dueDate: params.dueDate,
      submissionsCount: 0
    });
    return assignment;
  }

  static async getAssignments(tenantOrgId: string, classId: string, teacherId?: string): Promise<any[]> {
    const filter: any = {};
    if (tenantOrgId && tenantOrgId.toLowerCase() !== 'all' && tenantOrgId.toLowerCase() !== 'independent_teacher') {
      const cleanOrg = cleanTenantOrgId(tenantOrgId);
      if (cleanOrg) {
        filter.tenantOrgId = { $regex: new RegExp(cleanOrg.replace(/_/g, '.*'), 'i') };
      }
    }
    if (classId && classId !== 'ALL') {
      const stdNum = classId.match(/\d+/)?.[0];
      if (stdNum) {
        const secMatch = classId.match(/(?:[-_\s]|CLASS)?(?:\d+)?(?:[A-Z\s]+)?[-_\s]*([A-Z])(?:$|[-_\s])/i);
        const sec = secMatch ? secMatch[1].toUpperCase() : '';
        if (sec) {
          filter.classId = { $regex: new RegExp(`${stdNum}.*${sec}`, 'i') };
        } else {
          filter.classId = { $regex: new RegExp(stdNum, 'i') };
        }
      }
    }
    if (teacherId && teacherId !== 'ALL') {
      filter.$or = [
        { teacherId },
        { teacherName: { $regex: new RegExp(teacherId, 'i') } }
      ];
    }

    const assignments = await (TeacherAssignmentModel as any).find(filter).sort({ createdAt: -1 });
    return assignments || [];
  }

  // --- 2. HOMEWORK SUBMISSION & VISION AI AUTO-GRADING ---
  static async submitHomework(params: {
    assignmentId: string;
    tenantOrgId: string;
    classId: string;
    studentId: string;
    studentName: string;
    imageUrl: string;
    subject?: string;
  }): Promise<any> {
    // The answer is saved for the teacher. A mark comes only from the teacher (or a real AI check, which
    // runs through the ERP homework AI check, contract §32); nothing is scored here.
    const assignment = await (TeacherAssignmentModel as any).findOne({ _id: params.assignmentId, tenantOrgId: params.tenantOrgId }).catch(() => null);
    if (!assignment) throw Object.assign(new Error('Homework not found in your school.'), { status: 404 });
    const submission = await (HomeworkSubmissionModel as any).create({
      assignmentId: params.assignmentId,
      tenantOrgId: params.tenantOrgId,
      classId: params.classId,
      studentId: params.studentId,
      studentName: params.studentName,
      imageUrl: params.imageUrl,
      scoreObtained: null,
      maxScore: assignment.maxScore || 0,
      feedback: '',
      rightAnswers: [],
      wrongAnswers: [],
      teacherRemarks: '',
      status: 'SUBMITTED'
    });
    await (TeacherAssignmentModel as any).findByIdAndUpdate(params.assignmentId, { $inc: { submissionsCount: 1 } });
    return submission;
  }

  static async getSubmissions(assignmentId: string, tenantOrgId: string): Promise<any[]> {
    const submissions = await (HomeworkSubmissionModel as any).find({ assignmentId, tenantOrgId }).sort({ createdAt: -1 });
    return submissions;
  }

  static async updateSubmissionGrade(params: {
    submissionId: string;
    tenantOrgId: string;
    scoreObtained?: number;
    feedback?: string;
    teacherRemarks?: string;
    teacherAttachmentUrl?: string;
    status?: string;
    gradingMode?: string;
  }): Promise<any> {
    const updateData: any = {};
    if (params.scoreObtained !== undefined) updateData.scoreObtained = params.scoreObtained;
    if (params.feedback !== undefined) updateData.feedback = params.feedback;
    if (params.teacherRemarks !== undefined) updateData.teacherRemarks = params.teacherRemarks;
    if (params.teacherAttachmentUrl !== undefined) updateData.teacherAttachmentUrl = params.teacherAttachmentUrl;
    if (params.status !== undefined) updateData.status = params.status;
    else updateData.status = 'REVIEWED';

    const submission = await (HomeworkSubmissionModel as any).findOneAndUpdate(
      { _id: params.submissionId, tenantOrgId: params.tenantOrgId },
      { $set: updateData },
      { new: true, runValidators: true }
    ).catch(() => null);
    if (!submission) throw Object.assign(new Error('Submission not found.'), { status: 404 });
    return submission;
  }

  // --- 3. ATTENDANCE MANAGEMENT MODULE ---
  static async markAttendance(params: {
    tenantOrgId: string;
    classId: string;
    grade: string;
    section?: string;
    date: string; // YYYY-MM-DD
    records: Array<{ studentId: string; studentName: string; status: 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE' }>;
    markedByTeacherId: string;
    markedByTeacherName?: string;
  }): Promise<{ updatedCount: number }> {
    let updatedCount = 0;
    const STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'LEAVE'];
    for (const r of params.records || []) {
      // a row the teacher did not mark (or a made-up status) is not saved
      if (!r || !r.studentId || !STATUSES.includes(String(r.status))) continue;
      await (AttendanceRecordModel as any).findOneAndUpdate(
        { tenantOrgId: params.tenantOrgId, classId: params.classId, date: params.date, studentId: r.studentId },
        {
          tenantOrgId: params.tenantOrgId,
          classId: params.classId,
          grade: params.grade,
          section: params.section || '',
          date: params.date,
          studentId: r.studentId,
          studentName: r.studentName,
          status: r.status,
          isLocked: true,
          markedByTeacherId: params.markedByTeacherId,
          markedByTeacherName: params.markedByTeacherName || ''
        },
        { upsert: true, new: true }
      );
      updatedCount++;
    }
    return { updatedCount };
  }

  static async getAttendanceReport(tenantOrgId: string, classId: string, date?: string, range?: string): Promise<any> {
    const filter: any = {};
    if (tenantOrgId && tenantOrgId.toLowerCase() !== 'all' && tenantOrgId.toLowerCase() !== 'independent_student') {
      const cleanOrg = cleanTenantOrgId(tenantOrgId);
      if (cleanOrg) {
        filter.tenantOrgId = { $regex: new RegExp(cleanOrg.replace(/_/g, '.*'), 'i') };
      }
    }
    if (classId && classId !== 'ALL') {
      filter.classId = classId;
    }

    const targetDate = date || new Date().toISOString().split('T')[0];
    if (date) {
      filter.date = date;
    } else if (range) {
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];
      if (range === 'today') {
        filter.date = todayStr;
      } else if (range === 'yesterday') {
        const yest = new Date(today);
        yest.setDate(yest.getDate() - 1);
        filter.date = yest.toISOString().split('T')[0];
      } else if (range === 'last7days') {
        const d7 = new Date(today);
        d7.setDate(d7.getDate() - 7);
        filter.date = { $gte: d7.toISOString().split('T')[0], $lte: todayStr };
      } else if (range === 'yearly') {
        const y1 = new Date(today);
        y1.setFullYear(y1.getFullYear() - 1);
        filter.date = { $gte: y1.toISOString().split('T')[0], $lte: todayStr };
      }
    }

    const records = await (AttendanceRecordModel as any).find(filter).sort({ date: -1, studentName: 1 });
    const hasSavedRecords = records && records.length > 0;
    const isLocked = hasSavedRecords;

    // Merge with enrolled class roster if no records saved yet
    if (!hasSavedRecords) {
      try {
        const rosterList = await this.getClassStudentsRoster(tenantOrgId, classId);
        if (Array.isArray(rosterList) && rosterList.length > 0) {
          for (const stu of rosterList) {
            const stuId = stu.studentId || stu.id || (stu._id ? stu._id.toString() : '');
            if (stuId) {
              records.push({
                _id: `ROSTER-${stuId}`,
                tenantOrgId,
                classId: classId || '',
                grade: stu.grade || '',
                section: stu.section || '',
                date: targetDate,
                studentId: stuId,
                studentName: stu.name || stu.studentName,
                status: 'NOT_MARKED',
                isLocked: false,
                markedByTeacherId: '',
                markedByTeacherName: ''
              });
            }
          }
        }
      } catch (e) {}
    }

    return {
      classId,
      date: targetDate,
      isLocked,
      totalEnrolled: records.length,
      presentCount: records.filter((r: any) => r.status === 'PRESENT').length,
      absentCount: records.filter((r: any) => r.status === 'ABSENT').length,
      lateCount: records.filter((r: any) => r.status === 'LATE').length,
      leaveCount: records.filter((r: any) => r.status === 'LEAVE').length,
      notMarkedCount: records.filter((r: any) => r.status === 'NOT_MARKED').length,
      records
    };
  }

  static async getStudentAttendanceSummary(tenantOrgId: string, studentId: string, classId?: string, range?: string): Promise<any> {
    const filter: any = {};
    if (tenantOrgId && tenantOrgId.toLowerCase() !== 'all' && tenantOrgId.toLowerCase() !== 'independent_student') {
      const cleanOrg = cleanTenantOrgId(tenantOrgId);
      if (cleanOrg) {
        filter.tenantOrgId = { $regex: new RegExp(cleanOrg.replace(/_/g, '.*'), 'i') };
      }
    }
    if (classId && classId !== 'ALL') {
      filter.classId = classId;
    }
    if (!studentId) return { summary: null, records: [] };
    filter.studentId = studentId;

    const records = await (AttendanceRecordModel as any).find(filter).sort({ date: -1 });

    // Look up student details for exact name matching
    let targetStudentName = '';
    try {
      if (studentId) {
        const studentUser = await User.findById(studentId).catch(() => null) || 
                            await TenantUserModel.findOne({ externalId: studentId }).catch(() => null);
        if (studentUser) {
          targetStudentName = (studentUser as any).name || (studentUser as any).fullName || '';
        }
      }
    } catch (e) {}

    let studentRecords: any[] = [];
    if (records && records.length > 0) {
      studentRecords = records.filter((r: any) => {
        if (!studentId) return true;
        const idMatch = r.studentId === studentId || r.studentId?.toString() === studentId?.toString();
        const nameMatch = targetStudentName && r.studentName && 
          r.studentName.toLowerCase().trim() === targetStudentName.toLowerCase().trim();
        return idMatch || nameMatch;
      });
    }

    // Deduplicate records by date so student workspace never shows multiple entries for the same day
    const uniqueRecordsByDate: any[] = [];
    const seenDates = new Set<string>();
    for (const r of studentRecords) {
      const d = r.date || (r.createdAt ? new Date(r.createdAt).toISOString().split('T')[0] : '');
      if (!d) continue;
      if (!seenDates.has(d)) {
        seenDates.add(d);
        uniqueRecordsByDate.push(r);
      }
    }
    studentRecords = uniqueRecordsByDate;

    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    const totalWorkingDays = studentRecords.length;
    const presentCount = studentRecords.filter((r: any) => r.status === 'PRESENT').length;
    const absentCount = studentRecords.filter((r: any) => r.status === 'ABSENT').length;
    const lateCount = studentRecords.filter((r: any) => r.status === 'LATE').length;
    const leaveCount = studentRecords.filter((r: any) => r.status === 'LEAVE').length;

    const attendanceRate = totalWorkingDays > 0 
      ? Math.min(100, Math.round(((presentCount + lateCount * 0.8) / totalWorkingDays) * 100)) 
      : null;

    const todayRecord = studentRecords.find((r: any) => r.date === todayStr);

    const summaryPayload = {
      totalWorkingDays,
      presentCount,
      absentCount,
      lateCount,
      leaveCount,
      attendanceRate,
      todayStatus: todayRecord ? todayRecord.status : (studentRecords.length > 0 ? studentRecords[0]?.status : 'NOT_MARKED'),
      markedByTeacherName: studentRecords.length > 0 ? (studentRecords[0]?.markedByTeacherName || '') : '',
      records: studentRecords
    };

    return {
      summary: summaryPayload,
      ...summaryPayload
    };
  }

  // --- STUDENT GRADED HOMEWORK & FEEDBACK FETCH ---
  static async getStudentSubmissions(studentId: string, tenantOrgId: string): Promise<any[]> {
    // by the exact id and school only (a name match pulled in other students with a similar name)
    const filter: any = { studentId: String(studentId), tenantOrgId };
    const submissions = await (HomeworkSubmissionModel as any).find(filter).sort({ createdAt: -1 });
    return submissions || [];
  }

  static async getTimetableSchedule(tenantOrgId: string, classId?: string, teacherId?: string): Promise<any[]> {
    const filter: any = {};
    if (tenantOrgId && tenantOrgId.toLowerCase() !== 'all' && tenantOrgId.toLowerCase() !== 'independent_student') {
      const cleanOrg = cleanTenantOrgId(tenantOrgId);
      if (cleanOrg) {
        filter.tenantOrgId = { $regex: new RegExp(cleanOrg.replace(/_/g, '.*'), 'i') };
      }
    }
    if (classId && classId !== 'ALL') filter.classId = classId;
    if (teacherId && teacherId !== 'ALL') filter.teacherId = teacherId;

    const schedule = await (TimetableScheduleModel as any).find(filter).sort({ periodNumber: 1 });
    return schedule || [];
  }

  static async saveTimetableSchedule(params: {
    tenantOrgId: string;
    classId: string;
    dayOfWeek: string;
    periodNumber: number;
    subject: string;
    teacherName?: string;
    teacherId?: string;
    timeSlot?: string;
    roomNumber?: string;
  }): Promise<any> {
    const filter = {
      tenantOrgId: params.tenantOrgId,
      classId: params.classId,
      dayOfWeek: params.dayOfWeek,
      periodNumber: params.periodNumber
    };
    return await (TimetableScheduleModel as any).findOneAndUpdate(filter, params, { upsert: true, new: true });
  }

  static async batchSaveTimetable(params: {
    tenantOrgId: string;
    classId: string;
    schedules: Array<any>;
  }): Promise<{ updatedCount: number }> {
    let updatedCount = 0;
    for (const item of params.schedules) {
      await (TimetableScheduleModel as any).findOneAndUpdate(
        { tenantOrgId: params.tenantOrgId, classId: params.classId, dayOfWeek: item.dayOfWeek, periodNumber: item.periodNumber },
        { ...item, tenantOrgId: params.tenantOrgId, classId: params.classId },
        { upsert: true, new: true }
      );
      updatedCount++;
    }
    return { updatedCount };
  }

  // --- 4A. CALENDAR & EVENT MODULE ---
  static async addCalendarEvent(params: any): Promise<any> {
    return await (SchoolCalendarEventModel as any).create(params);
  }

  static async getCalendarEvents(tenantOrgId: string, classId?: string): Promise<any[]> {
    const filter: any = {};
    if (tenantOrgId && tenantOrgId !== 'all') filter.tenantOrgId = tenantOrgId;
    if (classId && classId !== 'ALL') {
      const cleanClass = classId.replace(/^Class\s+/i, '').replace(/^CLASS-?/i, '');
      filter.$or = [{ classId: 'ALL' }, { classId: { $regex: new RegExp(cleanClass, 'i') } }];
    }
    return await (SchoolCalendarEventModel as any).find(filter).sort({ date: 1 });
  }

  static async deleteCalendarEvent(eventId: string, tenantOrgId: string): Promise<any> {
    return await (SchoolCalendarEventModel as any).findOneAndDelete({ _id: eventId, tenantOrgId });
  }

  // --- 4B. EXAM SCHEDULE MODULE ---
  static async addExamSchedule(params: any): Promise<any> {
    return await (SchoolExamScheduleModel as any).create(params);
  }

  static async getExamSchedules(tenantOrgId: string, classId?: string): Promise<any[]> {
    const filter: any = {};
    if (tenantOrgId && tenantOrgId !== 'all') filter.tenantOrgId = tenantOrgId;
    if (classId && classId !== 'ALL') {
      const cleanClass = classId.replace(/^Class\s+/i, '').replace(/^CLASS-?/i, '');
      filter.classId = { $regex: new RegExp(cleanClass, 'i') };
    }
    return await (SchoolExamScheduleModel as any).find(filter).sort({ examDate: 1 });
  }

  static async deleteExamSchedule(examId: string, tenantOrgId: string): Promise<any> {
    return await (SchoolExamScheduleModel as any).findOneAndDelete({ _id: examId, tenantOrgId });
  }

  // --- 4B. DAILY END-OF-SCHOOL AUTO-SYNC ENGINE ---
  static async syncDailySchoolData(params: {
    tenantOrgId: string;
    classId: string;
    date?: string;
    teacherId?: string;
    teacherName?: string;
  }): Promise<any> {
    const dateStr = params.date || new Date().toISOString().split('T')[0];
    const report = await this.getAttendanceReport(params.tenantOrgId, params.classId, dateStr);
    const homeworkList = await this.getAssignments(params.tenantOrgId, params.classId, params.teacherId || 'ALL');
    return {
      success: true,
      tenantOrgId: params.tenantOrgId,
      classId: params.classId,
      date: dateStr,
      totalStudents: report.totalEnrolled,
      presentCount: report.presentCount,
      absentCount: report.absentCount,
      notMarkedCount: report.notMarkedCount,
      homeworkCount: homeworkList.length,
      timestamp: new Date().toISOString(),
    };
  }

  // --- 4C. STUDENT PERIOD-BY-PERIOD AUDIT TIMELINE ---
  static async getStudentAuditTimeline(params: {
    tenantOrgId: string;
    classId: string;
    studentId: string;
    date?: string;
  }): Promise<any> {
    const dateStr = params.date || new Date().toISOString().split('T')[0];
    if (!params.studentId) return { studentId: '', classId: params.classId, date: dateStr, periods: [] };
    const dayName = new Date(dateStr).toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
    const [slots, att] = await Promise.all([
      (TimetableScheduleModel as any).find({ tenantOrgId: params.tenantOrgId, classId: params.classId, dayOfWeek: { $in: [dayName, dayName.slice(0, 3)] } }).sort({ periodNumber: 1 }).lean(),
      (AttendanceRecordModel as any).findOne({ tenantOrgId: params.tenantOrgId, classId: params.classId, date: dateStr, studentId: params.studentId }).lean(),
    ]);
    return {
      studentId: params.studentId,
      studentName: (att as any)?.studentName || '',
      classId: params.classId,
      date: dateStr,
      dayStatus: (att as any)?.status || 'NOT_MARKED',
      periods: (slots as any[]).map((s) => ({ periodNumber: s.periodNumber, timeSlot: s.timeSlot || '', subject: s.subject || '', teacherName: s.teacherName || '', roomNumber: s.roomNumber || '' })),
    };
  }

  // --- 5. 1-CLICK AI EXAM PAPER & ANSWER KEY GENERATOR ---
  static async generateExamPaper(params: {
    tenantOrgId: string;
    classId: string;
    subject: string;
    examTitle: string;
    totalMarks?: number;
    durationMinutes?: number;
    teacherName?: string;
  }): Promise<any> {
    // Before, every paper was the same four quadratic-equation questions whatever the subject.
    throw Object.assign(new Error('Papers are made in the Exam Generator (AI). This quick generator is not connected.'), { status: 501, code: 'NOT_CONFIGURED' });
  }

  static async getTimetable(tenantOrgId: string, classId?: string, teacherId?: string): Promise<any[]> {
    return this.getTimetableSchedule(tenantOrgId, classId, teacherId);
  }

  // --- 6. PERSISTENT LIVE EXAM ROOM ENGINE ---
  static async createLiveRoom(params: {
    roomCode?: string;
    tenantOrgId: string;
    classId: string;
    hostTeacherId?: string;
    hostTeacherName?: string;
    board?: string;
    standard?: string;
    subject?: string;
    chapter?: string;
    topic?: string;
    language?: string;
    durationMinutes?: number;
    totalQuestions?: number;
    questions?: any[];
  }): Promise<any> {
    const code = `EXAM-HALL-${crypto.randomInt(100000, 1000000)}`;
    if (!Array.isArray(params.questions) || !params.questions.length) throw Object.assign(new Error('Add the questions first.'), { status: 400 });

    const room = await (LiveExamRoomModel as any).create({
      roomCode: code,
      tenantOrgId: params.tenantOrgId,
      classId: params.classId || '',
      hostTeacherId: params.hostTeacherId || '',
      hostTeacherName: params.hostTeacherName || '',
      board: params.board || '',
      standard: params.standard || '',
      subject: params.subject || '',
      chapter: params.chapter || '',
      topic: params.topic || '',
      language: params.language || '',
      durationMinutes: Number(params.durationMinutes) || 0,
      totalQuestions: params.questions.length,
      status: 'WAITING',
      questions: params.questions,
      candidates: []
    });
    return room;
  }

  static async getLiveRoom(roomCode: string): Promise<any> {
    let room = await (LiveExamRoomModel as any).findOne({ roomCode: roomCode.toUpperCase().trim() });
    
    return room;
  }

  static async joinLiveRoom(params: {
    roomCode: string;
    studentId: string;
    studentName: string;
    grade?: string;
  }): Promise<any> {
    const room = await (LiveExamRoomModel as any).findOne({ roomCode: params.roomCode.toUpperCase().trim() });
    if (!room) return null;

    const existingIdx = room.candidates.findIndex((c: any) => c.studentId === params.studentId || c.studentName === params.studentName);
    if (existingIdx === -1) {
      room.candidates.push({
        studentId: params.studentId,
        studentName: params.studentName || '',
        grade: params.grade || '',
        joinedAt: new Date(),
        score: `0/${(room.questions || []).reduce((a: number, q: any) => a + (q.marks || 1), 0)}`,
        status: 'ONLINE 🟢',
        answers: []
      });
      await room.save();
    }
    return room;
  }

  static async startLiveRoom(roomCode: string, tenantOrgId: string): Promise<any> {
    const room = await (LiveExamRoomModel as any).findOneAndUpdate(
      { roomCode: roomCode.toUpperCase().trim(), tenantOrgId },
      { $set: { status: 'LIVE' } },
      { new: true }
    );
    return room;
  }

  static async endLiveRoom(roomCode: string, tenantOrgId: string): Promise<any> {
    const room = await (LiveExamRoomModel as any).findOne({ roomCode: roomCode.toUpperCase().trim(), tenantOrgId });
    if (!room) return null;

    room.status = 'COMPLETED';
    
    // Sort candidates by total score descending to determine ranks & winners
    if (Array.isArray(room.candidates) && room.candidates.length > 0) {
      room.candidates.sort((a: any, b: any) => {
        const scoreA = parseInt(String(a.score || '0').split('/')[0], 10) || 0;
        const scoreB = parseInt(String(b.score || '0').split('/')[0], 10) || 0;
        return scoreB - scoreA;
      });

      // Calculate ranks & badges
      room.candidates = room.candidates.map((c: any, index: number) => ({
        ...c,
        rank: index + 1,
        status: 'COMPLETED ✅',
        badge: index === 0 ? '🥇 1st Gold Winner' : index === 1 ? '🥈 2nd Silver Winner' : index === 2 ? '🥉 3rd Bronze Winner' : `Rank #${index + 1}`
      }));
    }

    await room.save();
    return room;
  }

  static async submitLiveAnswer(params: {
    roomCode: string;
    studentId: string;
    answer: { qId: number; type?: string; text: string; isCorrect?: boolean; score?: number };
  }): Promise<any> {
    const room = await (LiveExamRoomModel as any).findOne({ roomCode: params.roomCode.toUpperCase().trim() });
    if (!room) return null;

    const candidate = room.candidates.find((c: any) => c.studentId === params.studentId || c.studentName === params.studentId);
    if (candidate) {
      candidate.answers = candidate.answers || [];
      const q = (room.questions || []).find((x: any) => x.questionId === params.answer?.qId);
      if (!q) return room;
      const isCorrect = String(params.answer.text || '').trim() === String(q.correctAnswer || '').trim();
      params.answer = { qId: q.questionId, type: q.type, text: String(params.answer.text || ''), isCorrect, score: isCorrect ? (q.marks || 1) : 0 };
      const existingQIdx = candidate.answers.findIndex((a: any) => a.qId === params.answer.qId);
      if (existingQIdx >= 0) {
        candidate.answers[existingQIdx] = params.answer;
      } else {
        candidate.answers.push(params.answer);
      }
      
      const totalEarned = candidate.answers.reduce((acc: number, curr: any) => acc + (curr.score || 0), 0);
      const totalPossible = (room.questions || []).reduce((acc: number, q: any) => acc + (q.marks || 1), 0);
      candidate.score = `${totalEarned}/${totalPossible}`;
      candidate.status = candidate.answers.length >= (room.questions?.length || 10) ? 'SUBMITTED ✅' : `ANSWERING Q${candidate.answers.length + 1} ⚡`;
      
      await room.save();
    }
    return room;
  }

  // --- 7. PURGE & WIPE ALL TEACHER PORTAL DATA ---
  static async clearAllData(tenantOrgId?: string, classId?: string): Promise<{ success: boolean; message: string }> {
    if (!tenantOrgId || tenantOrgId === 'ALL' || !classId || classId === 'ALL') throw Object.assign(new Error('Choose the school and class to clear.'), { status: 400 });
    const filter: any = { tenantOrgId, classId };

    await (AttendanceRecordModel as any).deleteMany(filter);
    await (TeacherAssignmentModel as any).deleteMany(filter);
    await (HomeworkSubmissionModel as any).deleteMany(filter);
    await (TimetableScheduleModel as any).deleteMany(filter);
    await (TeacherExamPaperModel as any).deleteMany(filter);
    await (LiveExamRoomModel as any).deleteMany(filter);

    return {
      success: true,
      message: '🧹 All teacher portal DB records (attendance, assignments, submissions, timetables, exams) wiped clean.'
    };
  }

  // --- 8. CLASS ROSTER & CUSTOM ROLL/GR NUMBER MANAGEMENT ---
  static async getClassStudentsRoster(tenantOrgId: string, classId: string, schoolName: string = '') {
    // Only users whose tenantOrgId is exactly this school's. Before, all users of the platform were read
    // and matched by pieces of the school name (any school with "school" in its name leaked in).
    const orgId = String(tenantOrgId || '').trim();
    if (!orgId || orgId === 'independent_teacher') return [];
    const orgIds = [...new Set([orgId, cleanTenantOrgId(orgId)])];
    const notTeacher = { role: { $nin: ['TEACHER', 'teacher', 'FACULTY', 'PRINCIPAL', 'ADMIN', 'admin'] } };
    const classNum = (classId || '').match(/\d+/)?.[0] || '';
    const secMatch = (classId || '').match(/[-_\s]([A-H])$/i);
    const section = secMatch ? secMatch[1].toUpperCase() : '';
    const inClass = (std: any, sec: any) => (!classNum || String(std || '').match(/\d+/)?.[0] === classNum) && (!section || String(sec || '').toUpperCase().endsWith(section));
    const seen = new Set<string>();
    const out: any[] = [];
    const tus: any[] = await TenantUserModel.find({ tenantOrgId: { $in: orgIds }, ...notTeacher }).lean();
    for (const tu of tus) {
      const key = String(tu.email || tu.externalId || tu._id).toLowerCase();
      if (seen.has(key) || !inClass(tu.grade || tu.classId, tu.section || tu.classId)) continue;
      seen.add(key);
      out.push({ _id: tu._id, tenantOrgId: tu.tenantOrgId, externalId: tu.externalId || String(tu._id), name: tu.name || '', email: tu.email || '', role: 'STUDENT', grade: tu.grade || '', section: tu.section || '', stream: tu.stream || '', schoolName: tu.schoolName || schoolName || '', classId, rollNumber: tu.rollNumber || '', enrollmentNo: tu.enrollmentNo || '', isSchoolStudent: true, status: tu.status || 'ACTIVE' });
    }
    const users: any[] = await User.find({ tenantOrgId: { $in: orgIds }, isTeacher: { $ne: true }, ...notTeacher }).lean();
    for (const u of users) {
      const key = String(u.email || u._id).toLowerCase();
      if (seen.has(key) || !inClass(u.standard || u.grade, u.section)) continue;
      seen.add(key);
      out.push({ _id: u._id, tenantOrgId: u.tenantOrgId, externalId: String(u._id), name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || '', email: u.email || '', role: 'STUDENT', grade: u.standard ? String(u.standard) : '', section: u.section || '', stream: u.stream || '', schoolName: u.schoolName || schoolName || '', classId, rollNumber: u.rollNumber || '', enrollmentNo: u.enrollmentNo || '', isSchoolStudent: true, status: 'ACTIVE' });
    }
    return out.sort((a, b) => (parseInt(a.rollNumber || '99999', 10) - parseInt(b.rollNumber || '99999', 10)) || String(a.name).localeCompare(String(b.name)));
  }

  static async getRollNoConfig(tenantOrgId: string, classId: string) {
    return (SchoolRollNoConfigModel as any).findOne({ tenantOrgId, classId });
  }

  static async updateRollNoConfig(data: any) {
    const { tenantOrgId, classId, prefix, yearCode, startingSequence, autoGenerate } = data;
    const config = await (SchoolRollNoConfigModel as any).findOneAndUpdate(
      { tenantOrgId, classId },
      { $set: { prefix, yearCode, startingSequence, autoGenerate } },
      { new: true, upsert: true }
    );
    return config;
  }

  static async updateStudentSchoolProfile(params: {
    externalId: string;
    tenantOrgId: string;
    name: string;
    email?: string;
    isSchoolStudent: boolean;
    schoolName?: string;
    classId?: string;
    rollNumber?: string;
    enrollmentNo?: string;
  }) {
    let finalRollNo = params.rollNumber || '';
    let finalEnrollmentNo = params.enrollmentNo || '';
    const cleanOrg = params.isSchoolStudent && params.schoolName
      ? cleanTenantOrgId(params.schoolName)
      : 'independent_student';

    if (params.isSchoolStudent && params.schoolName && params.classId) {
      const config = await this.getRollNoConfig(cleanOrg, params.classId);
      if (config && config.autoGenerate && !finalEnrollmentNo) {
        config.currentSequence += 1;
        await config.save();
        finalEnrollmentNo = `${config.prefix}${config.yearCode}-${config.currentSequence}`;
      }
    }

    const updatedTenantUser = await TenantUserModel.findOneAndUpdate(
      { externalId: params.externalId },
      {
        $set: {
          tenantOrgId: cleanOrg,
          name: params.name,
          email: params.email || '',
          role: 'STUDENT',
          isSchoolStudent: params.isSchoolStudent,
          schoolName: params.schoolName || '',
          classId: params.classId || '',
          rollNumber: finalRollNo,
          enrollmentNo: finalEnrollmentNo,
          grade: params.classId || '',
          assignedClasses: [params.classId || '']
        }
      },
      { new: true, upsert: true }
    );

    // Sync back to User collection so both collections are always in 100% sync
    try {
      const updateData: any = {
        tenantOrgId: cleanOrg,
        isSchoolStudent: params.isSchoolStudent,
        schoolName: params.schoolName || '',
        rollNumber: finalRollNo,
        enrollmentNo: finalEnrollmentNo
      };
      if (params.classId) {
        const numMatch = params.classId.match(/\d+/);
        if (numMatch) updateData.standard = numMatch[0];
        const secMatch = params.classId.match(/\d+([A-Z])/i);
        if (secMatch) updateData.section = secMatch[1].toUpperCase();
      }

      if (params.externalId && params.externalId.match(/^[0-9a-fA-F]{24}$/)) {
        await User.findByIdAndUpdate(params.externalId, { $set: updateData });
      } else if (params.email) {
        await User.findOneAndUpdate({ email: params.email }, { $set: updateData });
      }
    } catch (err) {
      console.error('[StudentProfileSync] Error updating User collection:', err);
    }

    return updatedTenantUser;
  }

  static async getStudentAssignedTeachers(query: { schoolName?: string; tenantOrgId?: string; udiseCode?: string; standard?: string; section?: string; stream?: string }) {
    const rawSchool = (query.schoolName || '').trim();
    
    // Strict Tier 1: If school is unconfigured or blank, return 0 teachers (do not bleed other schools' data)
    if (!rawSchool || rawSchool.toLowerCase().includes('not configured') || rawSchool.toLowerCase() === 'other') {
      return [];
    }

    const cleanSchoolOrg = cleanTenantOrgId(rawSchool);
    const schoolTokens: string[] = [];
    rawSchool.toLowerCase().split(/\s+/).forEach((tok: string) => {
      const cleanTok = tok.replace(/[^a-z0-9]/gi, '');
      if (cleanTok.length >= 3) schoolTokens.push(cleanTok);
    });

    const schoolOrConditions: any[] = [];
    if (query.udiseCode) schoolOrConditions.push({ udiseCode: query.udiseCode });
    if (query.tenantOrgId && query.tenantOrgId !== 'independent_student') schoolOrConditions.push({ tenantOrgId: query.tenantOrgId });
    if (cleanSchoolOrg) schoolOrConditions.push({ schoolName: { $regex: cleanSchoolOrg, $options: 'i' } });
    schoolTokens.forEach((word: string) => {
      schoolOrConditions.push({ schoolName: { $regex: word, $options: 'i' } });
    });

    if (schoolOrConditions.length === 0) {
      return [];
    }

    const teacherQuery: any = {
      $or: [
        { role: { $in: ['TEACHER', 'teacher', 'Faculty', 'FACULTY'] } },
        { userType: { $in: ['TEACHER', 'teacher', 'Faculty', 'FACULTY'] } },
        { roleInSchool: { $in: ['TEACHER', 'teacher', 'Faculty', 'FACULTY'] } }
      ],
      $and: [{ $or: schoolOrConditions }]
    };

    const teachers = await User.find(teacherQuery).select('firstName lastName email teacherDetails schoolName assignedClasses assignedSubjects assignedClassObjects subject whatsappNumber').lean();
    
    const stdNum = (query.standard || '').toString().match(/\d+/)?.[0] || '';
    const secStr = (query.section || 'A').toString().trim().toUpperCase();
    const streamStr = (query.stream || '').toLowerCase();

    // Filter teachers strictly by School AND Class/Stream match
    const matchedTeachers = teachers.filter((t: any) => {
      const tSchool = (t.teacherDetails?.schoolName || t.schoolName || '').toLowerCase();
      const tCleanOrg = cleanTenantOrgId(tSchool);
      
      let schoolMatches = false;
      if (cleanSchoolOrg && tCleanOrg.includes(cleanSchoolOrg)) {
        schoolMatches = true;
      } else {
        for (const tok of schoolTokens) {
          if (tSchool.includes(tok)) {
            schoolMatches = true;
            break;
          }
        }
      }
      if (!schoolMatches) return false;

      // Class & Stream Match check
      const assignedClasses = t.teacherDetails?.assignedClasses || t.assignedClasses || [];
      if (!Array.isArray(assignedClasses) || assignedClasses.length === 0) return true; // General faculty

      if (!stdNum) return true;

      const hasClassMatch = assignedClasses.some((cls: string) => {
        const clsUpper = cls.toUpperCase();
        const clsStdNum = clsUpper.match(/\d+/)?.[0];
        if (clsStdNum && clsStdNum !== stdNum) return false;

        if (streamStr) {
          if (streamStr.includes('commerce') && !clsUpper.includes('COMMERCE')) return false;
          if (streamStr.includes('arts') && !clsUpper.includes('ARTS')) return false;
          if (streamStr.includes('pcb') && (!clsUpper.includes('PCB') && !clsUpper.includes('B'))) return false;
          if (streamStr.includes('pcm') && (!clsUpper.includes('PCM') && !clsUpper.includes('A') && !clsUpper.includes('SCIENCE'))) return false;
        }
        return true;
      });

      return hasClassMatch;
    });

    return matchedTeachers.map((t: any) => {
      let mappedSubject = '';
      const assignedObjs = t.teacherDetails?.assignedClassObjects || t.assignedClassObjects || [];
      if (Array.isArray(assignedObjs) && assignedObjs.length > 0) {
        const matchObj = assignedObjs.find((obj: any) => {
          const objStd = (obj.standard || obj.classId || '').toString().match(/\d+/)?.[0];
          const objSec = (obj.section || obj.classId || '').toString().match(/[-_\s]+([A-Z])$/i)?.[1]?.toUpperCase();
          return objStd === stdNum && objSec === secStr && Boolean(obj.subject);
        });
        if (matchObj) mappedSubject = matchObj.subject;
      }

      if (!mappedSubject) {
        const assignedClasses = t.teacherDetails?.assignedClasses || t.assignedClasses || [];
        const matchCls = assignedClasses.find((cls: string) => {
          const clsUpper = cls.toUpperCase();
          return clsUpper.includes(`CLASS ${stdNum}`) || clsUpper.includes(`${stdNum}-${secStr}`) || clsUpper.includes(`${stdNum} `);
        });
        if (matchCls) {
          const subMatch = matchCls.match(/\(([^)]+)\)$/);
          if (subMatch) mappedSubject = subMatch[1].trim();
        }
      }

      const finalSubject = mappedSubject || t.teacherDetails?.subject || t.subject || (Array.isArray(t.assignedSubjects) && t.assignedSubjects[0]) || 'Mathematics';

      return {
        _id: t._id,
        name: `${t.firstName || ''} ${t.lastName || ''}`.trim() || t.email || '',
        email: t.email || '',
        schoolName: t.teacherDetails?.schoolName || t.schoolName || query.schoolName || '',
        subject: finalSubject,
        assignedSubjects: t.teacherDetails?.assignedSubjects || t.assignedSubjects || [],
        assignedClasses: t.teacherDetails?.assignedClasses || t.assignedClasses || [],
        whatsappNumber: t.teacherDetails?.whatsappNumber || t.whatsappNumber || '',
        isVerified: true
      };
    });
  }
}
