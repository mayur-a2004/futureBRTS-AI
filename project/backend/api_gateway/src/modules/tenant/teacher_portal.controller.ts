import { sendError } from '../../shared/utils/sendError';
import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { TeacherPortalService, cleanTenantOrgId } from './teacher_portal.service';
import { TenantUserModel } from './tenant_user.model';
import User from '../auth/user.model';
import { upsertSchoolToUdiseDatabase } from '../auth/school_helper';
import { isErpLinked, erpClientFor, erpFailed, erpManaged, noErpLogin, hwToBrts, subToBrts, slotToBrts, examToBrts } from './erp_bridge';

// The school of a request is ALWAYS the logged-in user's own (tenantOrgId, else their school name).
// A tenantOrgId in the query, body or x-tenant-org-id header is never trusted: it let any caller read
// or wipe another school's records.
const orgOf = (req: Request): string => {
  const u: any = (req as any).user;
  if (!u || u.isGuest) return '';
  return String(u.tenantOrgId || (u.schoolName ? cleanTenantOrgId(u.schoolName) : '') || '');
};
const userIdOf = (req: Request): string => { const u: any = (req as any).user; return u && !u.isGuest ? String(u._id || u.id || '') : ''; };
const userNameOf = (req: Request): string => { const u: any = (req as any).user; return u && !u.isGuest ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || String(u.name || u.email || '') : ''; };
const noSchool = (res: Response) => res.status(403).json({ success: false, error: 'NO_SCHOOL', message: 'Your login is not linked to a school.' });

// A known problem (400 / 404 / 501) keeps its status and message; anything else is a plain 500.
const sendErr = (res: Response, err: any) => {
  const status = Number(err?.status) || 500;
  res.status(status).json({ success: false, error: err?.code || (status === 500 ? 'SERVER_ERROR' : 'REQUEST_FAILED'), message: status === 500 ? 'Something went wrong.' : String(err?.message || '') }); // safe-error: 500 hides the text; 4xx are our own messages
};

export class TeacherPortalController {

  // --- HOMEWORK ASSIGNMENTS ---
  static async createAssignment(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) { erpManaged(res, 'Giving homework'); return; }
      const { tenantOrgId, classId, grade, section, subject, board, chapter, topic, language, mode, rubric, teacherId, teacherName, title, description, attachmentUrl, videoUrl, attachmentType, maxScore, dueDate } = req.body;
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      
      if (!title || !subject) {
        res.status(400).json({ error: 'title and subject are required' });
        return;
      }

      const assignment = await TeacherPortalService.createAssignment({
        tenantOrgId: orgId,
        classId: classId || '',
        grade: grade || '',
        section: section || '',
        subject,
        board: board || '',
        chapter: chapter || '',
        topic: topic || '',
        language: language || 'English',
        mode: mode || 'AI_GEN',
        rubric: rubric || '',
        teacherId: userIdOf(req),
        teacherName: userNameOf(req) || teacherName || '',
        title,
        description: description || '',
        attachmentUrl: attachmentUrl || '',
        videoUrl: videoUrl || '',
        attachmentType: attachmentType || 'NONE',
        maxScore: maxScore ? Number(maxScore) : 100,
        dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      });
      res.json({ success: true, assignment });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // A homework worksheet from the official textbook: short-answer questions written from its pages,
  // each naming its page and checked against it (bookQuestions.ts). No book → NO_TEXTBOOK; no AI →
  // AI_UNAVAILABLE. Nothing is filled in from a template.
  static async aiGenerateHomework(req: Request, res: Response): Promise<void> {
    try {
      const str = (v: any) => String(v ?? '').trim().slice(0, 200);
      const board = str(req.body?.board), standard = str(req.body?.standard), subject = str(req.body?.subject);
      const chapter = str(req.body?.chapter), topic = str(req.body?.topic), language = str(req.body?.language);
      if (!board || !standard || !subject || !(chapter || topic)) {
        res.status(400).json({ success: false, code: 'VALIDATION_FAILED', message: 'Choose the board, class, subject and chapter first.' });
        return;
      }
      const { questionsFromBook, questionErrorBody } = require('../minerva/bookQuestions');
      let set: any;
      try {
        set = await questionsFromBook({ board, standard, subject, topic: topic || chapter, language: language || 'English', count: 5, type: 'SA' });
      } catch (err: any) {
        const known = questionErrorBody(err);
        if (known) { res.status(known.status).json(known.body); return; }
        throw err;
      }
      const qs: any[] = set.questions || [];
      const marks = 2;
      const cite = (q: any) => (q.page ? ` [${q.bookTitle || 'Textbook'}, page ${q.page}]` : '');
      const title = `${subject} worksheet: ${chapter || topic}`;
      const questions = qs.map((q, i) => `Q${i + 1}. ${q.question} (${marks} marks)${cite(q)}`).join(String.fromCharCode(10));
      const rubric = qs.map((q, i) => `Q${i + 1}: ${q.modelAnswer || q.explanation || ''}`).join(String.fromCharCode(10));
      res.json({ success: true, title, questions, rubric, source: set.source, note: set.note, books: set.books, questionCount: qs.length, totalMarks: qs.length * marks });
    } catch (e) {
      sendError(res, e, 'teacher-homework');
    }
  }

  static async getAssignments(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) {
        const erp = await erpClientFor(erpUser);
        if (!erp) { noErpLogin(res); return; }
        try {
          const r: any = await erp.getHomework('all');
          const assignments = (r?.data || []).map(hwToBrts);
          res.json({ success: true, source: 'ERP', count: assignments.length, assignments });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = req.query.classId as string;
      const teacherId = req.query.teacherId as string;
      const assignments = await TeacherPortalService.getAssignments(orgId, classId, teacherId);
      res.json({ success: true, count: assignments.length, assignments });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // --- HOMEWORK SUBMISSION & VISION AI AUTO-CHECKING ---
  static async submitHomework(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) {
        const erp = await erpClientFor(erpUser);
        if (!erp) { noErpLogin(res); return; }
        const { assignmentId, imageUrl, answerText, fileUrls } = req.body || {};
        if (!assignmentId) { res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'assignmentId is required' }); return; }
        const files = Array.isArray(fileUrls) ? fileUrls : imageUrl ? [imageUrl] : [];
        try {
          const r: any = await erp.submitHomeworkAnswer(String(assignmentId), { ...(answerText ? { answerText: String(answerText) } : {}), ...(files.length ? { fileUrls: files } : {}) });
          res.json({ success: true, source: 'ERP', submission: r?.data });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const { assignmentId, tenantOrgId, classId, studentId, studentName, imageUrl, subject } = req.body;
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }

      if (!assignmentId || !imageUrl) {
        res.status(400).json({ error: 'assignmentId and imageUrl are required' });
        return;
      }

      const submission = await TeacherPortalService.submitHomework({
        assignmentId,
        tenantOrgId: orgId,
        classId: classId || '',
        studentId: userIdOf(req) || studentId || '',
        studentName: userNameOf(req) || studentName || '',
        imageUrl,
        subject
      });
      res.json({ success: true, submission });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getSubmissions(req: Request, res: Response): Promise<void> {
    try {
      const { assignmentId } = req.params;
      const submissions = await TeacherPortalService.getSubmissions(assignmentId);
      res.json({ success: true, assignmentId, count: submissions.length, submissions });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getStudentSubmissions(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) {
        const erp = await erpClientFor(erpUser);
        if (!erp) { noErpLogin(res); return; }
        try {
          const r: any = await erp.getHomework('all');
          const submissions = (r?.data || []).flatMap((h: any) => (h.mySubmissions || []).map((s: any) => subToBrts(h, s)));
          res.json({ success: true, source: 'ERP', count: submissions.length, submissions });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const user = (req as any).user;
      const studentId = (req.query.studentId as string) || user?.id || user?._id;
      const studentName = (req.query.studentName as string) || user?.name;

      const submissions = await TeacherPortalService.getStudentSubmissions(studentId, studentName);
      res.json({ success: true, count: submissions.length, submissions });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async updateSubmissionGrade(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) { erpManaged(res, 'Marking homework'); return; }
      const { submissionId, scoreObtained, feedback, teacherRemarks, teacherAttachmentUrl, status, gradingMode } = req.body;
      if (!submissionId) {
        res.status(400).json({ error: 'submissionId is required' });
        return;
      }
      const submission = await TeacherPortalService.updateSubmissionGrade({
        submissionId,
        scoreObtained: scoreObtained !== undefined ? Number(scoreObtained) : undefined,
        feedback,
        teacherRemarks,
        teacherAttachmentUrl,
        status,
        gradingMode
      });
      res.json({ success: true, submission });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // --- ATTENDANCE SYSTEM ---
  static async markAttendance(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) { erpManaged(res, 'Taking attendance'); return; }
      const { tenantOrgId, classId, grade, section, date, records, markedByTeacherId, markedByTeacherName } = req.body;
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const todayStr = date || new Date().toISOString().split('T')[0];

      if (!records || !Array.isArray(records)) {
        res.status(400).json({ error: 'records array is required' });
        return;
      }

      const result = await TeacherPortalService.markAttendance({
        tenantOrgId: orgId,
        classId: classId || '',
        grade: grade || '',
        section: section || '',
        date: todayStr,
        records,
        markedByTeacherId: userIdOf(req),
        markedByTeacherName: userNameOf(req)
      });
      res.json({ success: true, date: todayStr, updatedCount: result.updatedCount });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getAttendanceReport(req: Request, res: Response): Promise<void> {
    try {
      const user = (req as any).user;
      const userClassId = user?.standard ? `CLASS-${user.standard.toString().replace(/^class_/i, '').toUpperCase()}${user.section || 'A'}` : null;

      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = (req.query.classId as string) || userClassId || '';
      const date = req.query.date as string;

      const report = await TeacherPortalService.getAttendanceReport(orgId, classId, date);
      res.json({ success: true, report });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getStudentAttendanceSummary(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) {
        const erp = await erpClientFor(erpUser);
        if (!erp) { noErpLogin(res); return; }
        const to = new Date();
        const from = new Date(to.getTime() - 365 * 24 * 3600 * 1000);
        try {
          const r: any = await erp.getAttendance(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10));
          const mine: any = (Array.isArray(r?.data) ? r.data : [])[0] || null;
          const todayStr = to.toISOString().slice(0, 10);
          const today = mine?.days?.find((d: any) => d.date === todayStr);
          const summary = mine ? {
            totalWorkingDays: mine.workingDays, presentCount: mine.daysPresent, absentCount: mine.workingDays - mine.daysPresent, lateCount: 0, leaveCount: 0,
            attendanceRate: mine.overallPercentage, todayStatus: today ? (today.present ? 'PRESENT' : 'ABSENT') : 'NOT_MARKED', markedByTeacherName: '',
            records: (mine.days || []).map((d: any) => ({ date: d.date, status: d.present ? 'PRESENT' : 'ABSENT' })),
          } : null;
          res.json({ success: true, source: 'ERP', summary, ...(summary || {}) });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const user = (req as any).user;
      const userClassId = user?.standard ? `CLASS-${user.standard.toString().replace(/^class_/i, '').toUpperCase()}${user.section || 'A'}` : null;

      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = (req.query.classId as string) || userClassId || '';
      // a student sees only their own summary; teachers may ask for a student of their school
      const role = String(user?.role || '').toUpperCase();
      const studentId = role === 'TEACHER' ? String(req.query.studentId || '') : userIdOf(req);

      const summary = await TeacherPortalService.getStudentAttendanceSummary(orgId, studentId, classId);
      res.json({ success: true, summary });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async syncDailySchoolData(req: Request, res: Response): Promise<void> {
    try {
      const { tenantOrgId, classId, date, teacherId, teacherName } = req.body;
      const user = (req as any).user;
      const userClassId = user?.standard ? `CLASS-${user.standard.toString().replace(/^class_/i, '').toUpperCase()}${user.section || 'A'}` : null;

      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }

      const result = await TeacherPortalService.syncDailySchoolData({
        tenantOrgId: orgId,
        classId: classId || userClassId || '',
        date,
        teacherId,
        teacherName
      });
      res.json(result);
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getStudentAuditTimeline(req: Request, res: Response): Promise<void> {
    try {
      const user = (req as any).user;
      const userClassId = user?.standard ? `CLASS-${user.standard.toString().replace(/^class_/i, '').toUpperCase()}${user.section || 'A'}` : null;

      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = (req.query.classId as string) || userClassId || '';
      const studentId = (req.query.studentId as string) || user?.id || '';
      const date = req.query.date as string;

      const audit = await TeacherPortalService.getStudentAuditTimeline({
        tenantOrgId: orgId,
        classId,
        studentId,
        date
      });
      res.json({ success: true, audit });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // --- TIMETABLE SCHEDULER ---
  static async getTimetable(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) {
        const erp = await erpClientFor(erpUser);
        if (!erp) { noErpLogin(res); return; }
        try {
          const r: any = await erp.getTimetable();
          res.json({ success: true, source: 'ERP', schedule: (r?.data || []).map(slotToBrts) });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const user = (req as any).user;
      const userClassId = user?.standard ? `CLASS-${user.standard.toString().replace(/^class_/i, '').toUpperCase()}${user.section || 'A'}` : null;

      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = (req.query.classId as string) || userClassId || 'ALL';
      const teacherId = (req.query.teacherId as string) || 'ALL';

      const schedule = await TeacherPortalService.getTimetable(orgId, classId, teacherId);
      res.json({ success: true, schedule });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async saveTimetable(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) { erpManaged(res, 'Making the timetable'); return; }
      const user = (req as any).user;
      const { tenantOrgId, classId, schedules, ...singleItem } = req.body;
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }

      if (Array.isArray(schedules) && schedules.length > 0) {
        const result = await TeacherPortalService.batchSaveTimetable({
          tenantOrgId: orgId,
          classId: classId || '',
          schedules
        });
        res.json({ success: true, ...result });
      } else {
        const schedule = await TeacherPortalService.saveTimetableSchedule({
          ...singleItem,
          tenantOrgId: orgId,
          classId: classId || ''
        });
        res.json({ success: true, schedule });
      }
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // --- CALENDAR & EVENTS ---
  static async addCalendarEvent(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) { erpManaged(res, 'Adding school events'); return; }
      const event = await TeacherPortalService.addCalendarEvent(req.body);
      res.json({ success: true, event });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getCalendarEvents(req: Request, res: Response): Promise<void> {
    try {
      const user = (req as any).user;
      const userClassId = user?.standard ? `CLASS-${user.standard.toString().replace(/^class_/i, '').toUpperCase()}${user.section || 'A'}` : null;

      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = (req.query.classId as string) || userClassId || 'ALL';

      const events = await TeacherPortalService.getCalendarEvents(orgId, classId);
      res.json({ success: true, events });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async deleteCalendarEvent(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) { erpManaged(res, 'Removing school events'); return; }
      await TeacherPortalService.deleteCalendarEvent(req.params.id);
      res.json({ success: true, id: req.params.id });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // --- EXAM SCHEDULES ---
  static async addExamSchedule(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) { erpManaged(res, 'Planning exams'); return; }
      const schedule = await TeacherPortalService.addExamSchedule(req.body);
      res.json({ success: true, schedule });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getExamSchedules(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) {
        const erp = await erpClientFor(erpUser);
        if (!erp) { noErpLogin(res); return; }
        try {
          const r: any = await erp.getExams();
          res.json({ success: true, source: 'ERP', schedules: (r?.data || []).map(examToBrts) });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const user = (req as any).user;
      const userClassId = user?.standard ? `CLASS-${user.standard.toString().replace(/^class_/i, '').toUpperCase()}${user.section || 'A'}` : null;

      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = (req.query.classId as string) || userClassId || 'ALL';

      const schedules = await TeacherPortalService.getExamSchedules(orgId, classId);
      res.json({ success: true, schedules });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async deleteExamSchedule(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) { erpManaged(res, 'Removing exams'); return; }
      await TeacherPortalService.deleteExamSchedule(req.params.id);
      res.json({ success: true, id: req.params.id });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // --- AI EXAM PAPER GENERATOR ---
  static async generateExamPaper(req: Request, res: Response): Promise<void> {
    try {
      const { tenantOrgId, classId, subject, examTitle, totalMarks, durationMinutes, teacherName } = req.body;
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }

      if (!subject || !examTitle) {
        res.status(400).json({ error: 'subject and examTitle are required' });
        return;
      }

      const examPaper = await TeacherPortalService.generateExamPaper({
        tenantOrgId: orgId,
        classId: classId || '',
        subject,
        examTitle,
        totalMarks: Number(totalMarks) || 0,
        durationMinutes: Number(durationMinutes) || 0,
        teacherName: userNameOf(req) || teacherName || ''
      });
      res.json({ success: true, examPaper });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // --- AUTHENTICATION HANDLERS ---
  static async registerTeacher(req: Request, res: Response): Promise<void> {
    try {
      // Legacy endpoint kept for backward compat — requires auth. School users must use ERP SSO.
      const me: any = (req as any).user;
      if (!me || me.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (isErpLinked(me)) { res.status(403).json({ success: false, error: 'ERP_MANAGED', message: 'School users must register via ERP SSO.' }); return; }

      const { name, email, schoolName, teacherId, schoolAddress, subject, board, medium, whatsappNumber, assignedClasses, assignedSubjects, assignedMediums, assignedBoards, assignedSchools } = req.body;
      const orgId = schoolName ? cleanTenantOrgId(schoolName) : 'independent_teacher';
      
      const rawClasses = (Array.isArray(assignedClasses) && assignedClasses.length > 0) 
        ? assignedClasses 
        : [];

      const classListSet = new Set<string>();
      rawClasses.forEach((cls: string) => {
        if (!cls) return;
        let clean = cls
          .replace(/^CLASS[_-]/i, '')
          .replace(/^Class\s+/i, '')
          .replace(/_/g, ' ')
          .trim();

        const matchSec = clean.match(/^(.*?)(?:\s*[-_]\s*|\s+Sec\s+|\s+Section\s+|\s+)([a-zA-Z])$/i);
        if (matchSec) {
          const stdPart = matchSec[1].trim();
          const secPart = matchSec[2].toUpperCase();
          if (stdPart) {
            clean = `${stdPart}-${secPart}`;
          }
        }
        if (clean) classListSet.add(clean);
      });
      const classList = Array.from(classListSet);

      const subjectList = (Array.isArray(assignedSubjects) && assignedSubjects.length > 0)
        ? assignedSubjects
        : (subject ? [subject] : []);

      const finalTeacherId = String(teacherId || '') || `TCH-${String(me._id).slice(-6).toUpperCase()}`;

      let user: any = null;
      if (email && email.trim() !== '') {
        user = await (TenantUserModel as any).findOne({ email: email.toLowerCase() });
      }
      if (!user && finalTeacherId) {
        user = await (TenantUserModel as any).findOne({ externalId: finalTeacherId, tenantOrgId: orgId });
      }

      if (!user) {
        user = await (TenantUserModel as any).create({
          tenantOrgId: orgId,
          externalId: finalTeacherId,
          name: name || `${me.firstName || ''} ${me.lastName || ''}`.trim() || email,
          email: (email && email.trim() !== '') ? email.toLowerCase() : `${finalTeacherId.toLowerCase()}@${orgId}.edu.in`,
          role: 'TEACHER',
          schoolName: schoolName || '',
          subject: subjectList[0] || subject || '',
          assignedClasses: classList,
          assignedSubjects: subjectList,
          status: 'ACTIVE'
        });
      } else {
        user.role = 'TEACHER';
        user.tenantOrgId = orgId;
        user.schoolName = schoolName || user.schoolName || '';
        user.assignedClasses = Array.from(new Set([...(user.assignedClasses || []), ...classList]));
        user.assignedSubjects = Array.from(new Set([...(user.assignedSubjects || []), ...subjectList]));
        if (subjectList[0]) user.subject = subjectList[0];
        await user.save();
      }

      if (email) {
        await User.updateOne(
          { email: email.toLowerCase() },
          {
            $set: {
              role: 'TEACHER',
              isTeacher: true,
              schoolName: schoolName || '',
              tenantOrgId: orgId,
              onboardingCompleted: true,
              onboarding_status: 'DONE',
              teacherDetails: {
                schoolName: schoolName || '',
                teacherId: finalTeacherId,
                schoolAddress: schoolAddress || '',
                subject: subjectList.join(', '),
                whatsappNumber: whatsappNumber || '',
                assignedClasses: classList,
                assignedSubjects: subjectList,
                assignedBoards: Array.isArray(assignedBoards) ? assignedBoards : (board ? [board] : []),
                assignedMediums: Array.isArray(assignedMediums) ? assignedMediums : (medium ? [medium] : []),
                assignedSchools: Array.isArray(assignedSchools) ? assignedSchools : (schoolName ? [schoolName] : [])
              }
            }
          }
        ).catch(e => console.error('[TeacherRegister] Main User update notice:', e));
      }

      if (schoolName) {
        await upsertSchoolToUdiseDatabase({
          schoolName,
          fullAddress: schoolAddress,
          isTeacher: true
        }).catch(e => console.error('[TeacherRegister] Udise auto-save error:', e));
      }

      const secret = process.env.JWT_SECRET;
      if (!secret) { res.status(500).json({ success: false, error: 'Server configuration error' }); return; }
      const token = jwt.sign(
        { id: me._id, email: user.email, sessionVersion: me.sessionVersion || 0, role: 'TEACHER', tenantOrgId: user.tenantOrgId || orgId },
        secret,
        { expiresIn: '7d' }
      );

      const userPayload = {
        _id: user._id,
        firstName: String(name || me.firstName || '').split(' ')[0],
        lastName: String(name || '').split(' ').slice(1).join(' ') || me.lastName || '',
        email: user.email,
        role: 'TEACHER',
        tenantOrgId: user.tenantOrgId || orgId,
        schoolName: schoolName || user.schoolName || '',
        assignedClasses: user.assignedClasses || classList,
        assignedSubjects: user.assignedSubjects || subjectList,
        teacherDetails: {
          schoolName: schoolName || user.schoolName || '',
          teacherId: teacherId || user.externalId,
          subject: subjectList.join(', '),
          schoolAddress: schoolAddress || '',
          whatsappNumber: whatsappNumber || ''
        }
      };

      res.json({ success: true, token, user: userPayload });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async loginTeacher(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;
      if (!email || !password) { res.status(400).json({ success: false, error: 'Email and password are required' }); return; }

      const lowerEmail = String(email).toLowerCase();
      // School users MUST use ERP SSO (OAuth flow). This endpoint is for direct BRTS users only (external tutors).
      const mainUser: any = await User.findOne({ email: lowerEmail }).select('+passwordHash');
      if (!mainUser) { res.status(401).json({ success: false, error: 'Wrong e-mail or password.' }); return; }

      // A school person (a login that is linked to the ERP) MUST use ERP SSO.
      // The memberships live in the ERP, so the link of the login is the sign here.
      if (isErpLinked(mainUser) || mainUser.tenantOrgId) { res.status(403).json({ success: false, error: 'ERP_MANAGED', message: 'School users must login via ERP SSO. Use "Login with FutureBuilder" on the BRTS portal.' }); return; }

      // Direct BRTS user (external tutor) — check password
      const passwordOk = !!(mainUser && mainUser.passwordHash && await bcrypt.compare(String(password), mainUser.passwordHash));
      if (!passwordOk) { res.status(401).json({ success: false, error: 'Wrong e-mail or password.' }); return; }

      let user: any = null;
      if (!user) {
        {
          const details = mainUser.teacherDetails || {};
          const resolvedSchoolName = mainUser.schoolName || details.schoolName || '';
          const orgId = mainUser.tenantOrgId || (resolvedSchoolName ? cleanTenantOrgId(resolvedSchoolName) : 'independent_teacher');

          const nameFromEmail = lowerEmail.split('@')[0].replace(/[._]/g, ' ');
          const formattedName = `${mainUser.firstName || ''} ${mainUser.lastName || ''}`.trim() || nameFromEmail;

          user = await (TenantUserModel as any).create({
            tenantOrgId: orgId,
            externalId: details.teacherId || `TCH-${mainUser._id.toString().slice(-4)}`,
            name: formattedName,
            email: lowerEmail,
            role: 'TEACHER',
            schoolName: resolvedSchoolName,
            subject: details.subject || '',
            assignedClasses: details.assignedClasses || mainUser.assignedClasses || [],
            assignedSubjects: details.assignedSubjects || (details.subject ? details.subject.split(',').map((s: string) => s.trim()) : []),
            status: 'ACTIVE'
          });
        }
      }

      const secret = process.env.JWT_SECRET;
      if (!secret) { res.status(500).json({ success: false, error: 'Server configuration error' }); return; }
      const token = jwt.sign(
        { id: mainUser._id, email: mainUser.email, sessionVersion: mainUser.sessionVersion || 0, role: 'TEACHER', tenantOrgId: user.tenantOrgId },
        secret,
        { expiresIn: '7d' }
      );

      const resolvedSchoolName = user.schoolName
        || (user.tenantOrgId ? user.tenantOrgId.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : '');

      const userPayload = {
        _id: user._id,
        firstName: user.name ? user.name.split(' ')[0] : 'Teacher',
        lastName: user.name ? user.name.split(' ').slice(1).join(' ') : '',
        email: user.email,
        role: 'TEACHER',
        tenantOrgId: user.tenantOrgId || '',
        schoolName: resolvedSchoolName,
        assignedClasses: user.assignedClasses || [],
        assignedSubjects: user.assignedSubjects || [],
        teacherDetails: {
          schoolName: resolvedSchoolName,
          teacherId: user.externalId || '',
          subject: (user.assignedSubjects || []).join(', ') || user.subject || ''
        }
      };

      res.json({ success: true, token, user: userPayload });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // POST /auth/register — Direct BRTS user registration (external tutors, content creators)
  // School users MUST use ERP SSO; this endpoint is for direct BRTS users only (external tutors, content creators)
  static async registerDirectUser(req: Request, res: Response): Promise<void> {
    try {
      const me: any = (req as any).user;
      if (!me || me.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      // Only direct BRTS users (external tutors) can register here. School users must use ERP SSO.
      if (isErpLinked(me)) { res.status(403).json({ success: false, error: 'ERP_MANAGED', message: 'School users must register via ERP SSO.' }); return; }

      const { name, email, password, schoolName, teacherId, schoolAddress, subject, board, medium, whatsappNumber, assignedClasses, assignedSubjects, assignedMediums, assignedBoards, assignedSchools } = req.body;
      const orgId = schoolName ? cleanTenantOrgId(schoolName) : 'independent_teacher';
      if (!email || !password) { res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'Email and password are required' }); return; }
      if (!name || !name.trim()) { res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'Name is required' }); return; }

      const lowerEmail = String(email).toLowerCase();
      const existing = await (TenantUserModel as any).findOne({ email: lowerEmail });
      if (existing) { res.status(409).json({ success: false, error: 'EMAIL_EXISTS', message: 'This email is already registered.' }); return; }

      const finalTeacherId = `TCH-${String(me._id).slice(-6).toUpperCase()}`;
      const passHash = await bcrypt.hash(password, 12);

      const user = await TenantUserModel.create({
        tenantOrgId: orgId,
        externalId: finalTeacherId,
        name: String(name).trim(),
        email: lowerEmail,
        passwordHash: passHash,
        role: 'TEACHER',
        schoolName: schoolName || '',
        subject: '',
        assignedClasses: [],
        assignedSubjects: [],
        status: 'ACTIVE'
      });

      await User.create({
        userId: user._id,
        email: lowerEmail,
        passwordHash: await bcrypt.hash(password, 12),
        fullName: user.name,
        role: 'TEACHER',
        schoolName: schoolName || '',
        tenantOrgId: orgId,
        isActive: true
      });

      const token = jwt.sign(
        { id: user._id, email: user.email, sessionVersion: 0, role: 'TEACHER', tenantOrgId: orgId },
        process.env.JWT_SECRET!,
        { expiresIn: '7d' }
      );

      res.status(201).json({ success: true, message: 'Direct BRTS account created.', token, user: { _id: user._id, email: user.email, name: user.name, role: 'TEACHER', tenantOrgId: orgId } });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // POST /auth/login — Direct BRTS user login (external tutors only)
  // School users MUST use ERP SSO; this endpoint is for direct BRTS users only (external tutors, content creators)
  static async loginDirectUser(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;
      if (!email || !password) { res.status(400).json({ success: false, error: 'Email and password are required' }); return; }

      const lowerEmail = String(email).toLowerCase();
      const mainUser: any = await User.findOne({ email: lowerEmail }).select('+passwordHash');
      if (!mainUser || !mainUser.passwordHash) { res.status(401).json({ success: false, error: 'Wrong e-mail or password.' }); return; }

      const passwordOk = await bcrypt.compare(String(password), mainUser.passwordHash);
      const isDirectUser = !!(mainUser && (String(mainUser.role || '').toUpperCase() !== 'TEACHER' && !mainUser.isTeacher && !mainUser.teacherDetails));
      if (!isDirectUser) { res.status(403).json({ success: false, error: 'ERP_MANAGED', message: 'School users must login via ERP SSO.' }); return; }
      if (!passwordOk) { res.status(401).json({ success: false, error: 'Wrong e-mail or password.' }); return; }

      let user = await (TenantUserModel as any).findOne({ email: lowerEmail });
      if (!user) {
        const details = mainUser.teacherDetails || {};
        const resolvedSchoolName = mainUser.schoolName || '';
        const orgId = mainUser.tenantOrgId || 'independent_teacher';
        user = await (TenantUserModel as any).create({
          tenantOrgId: orgId,
          externalId: mainUser.userId || `USR-${mainUser._id.toString().slice(-6)}`,
          name: mainUser.fullName || mainUser.name || '',
          email: lowerEmail,
          role: 'TEACHER',
          schoolName: resolvedSchoolName,
          status: 'ACTIVE'
        });
      }

      const secret = process.env.JWT_SECRET;
      if (!secret) { res.status(500).json({ success: false, error: 'Server configuration error' }); return; }
      const token = jwt.sign(
        { id: user._id, email: user.email, sessionVersion: 0, role: 'TEACHER', tenantOrgId: user.tenantOrgId },
        secret,
        { expiresIn: '7d' }
      );

      res.json({ success: true, token, user: { _id: user._id, email: user.email, name: user.name, role: 'TEACHER', tenantOrgId: user.tenantOrgId } });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // --- LIVE EXAM ROOMS CONTROLLERS ---
  static async createLiveRoom(req: Request, res: Response): Promise<void> {
    try {
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const room = await TeacherPortalService.createLiveRoom({ ...req.body, tenantOrgId: orgId, hostTeacherId: userIdOf(req), hostTeacherName: userNameOf(req) });
      res.json({ success: true, room });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getLiveRoom(req: Request, res: Response): Promise<void> {
    try {
      const { roomCode } = req.params;
      const room = await TeacherPortalService.getLiveRoom(roomCode);
      if (!room) {
        res.status(404).json({ success: false, error: 'Live Exam Room not found' });
        return;
      }
      res.json({ success: true, room });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async joinLiveRoom(req: Request, res: Response): Promise<void> {
    try {
      const room = await TeacherPortalService.joinLiveRoom({ roomCode: String(req.body?.roomCode || ''), studentId: userIdOf(req), studentName: userNameOf(req), grade: String(req.body?.grade || '') });
      if (!room) {
        res.status(404).json({ success: false, error: 'Live Exam Room not found' });
        return;
      }
      res.json({ success: true, room });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async startLiveRoom(req: Request, res: Response): Promise<void> {
    try {
      const { roomCode } = req.body;
      const room = await TeacherPortalService.startLiveRoom(roomCode);
      res.json({ success: true, room });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async endLiveRoom(req: Request, res: Response): Promise<void> {
    try {
      const { roomCode } = req.body;
      const room = await TeacherPortalService.endLiveRoom(roomCode);
      res.json({ success: true, room });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async submitLiveAnswer(req: Request, res: Response): Promise<void> {
    try {
      const room = await TeacherPortalService.submitLiveAnswer({ roomCode: String(req.body?.roomCode || ''), studentId: userIdOf(req), answer: req.body?.answer });
      res.json({ success: true, room });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async clearAllData(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) { erpManaged(res, 'Clearing school records'); return; }
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = String((req.query.classId as string) || (req.body?.classId as string) || '');
      if (!classId || classId === 'ALL') { res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'Choose the class to clear.' }); return; }
      const result = await TeacherPortalService.clearAllData(orgId, classId);
      res.json(result);
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  // --- CLASS ROSTER & CUSTOM ROLL/GR NO CONTROLLERS ---
  static async getClassStudentsRoster(req: Request, res: Response): Promise<void> {
    try {
      const erpUser: any = (req as any).user;
      if (isErpLinked(erpUser)) {
        const erp = await erpClientFor(erpUser);
        if (!erp) { noErpLogin(res); return; }
        try {
          const secs: any = await erp.getTeacherSections();
          const wanted = String(req.query.classId || '');
          const list = (secs?.data || []).filter((s: any) => !wanted || s.sectionId === wanted);
          const students: any[] = [];
          for (const s of list) {
            const r: any = await erp.getSectionStudents(s.sectionId);
            for (const st of r?.data || []) students.push({ _id: st.permanentBrtsId || st.studentId, externalId: st.studentId, permanentBrtsId: st.permanentBrtsId, name: st.fullName || '', role: 'STUDENT', classId: s.sectionId, grade: s.label || '', rollNumber: st.rollNumber ?? '', isSchoolStudent: true, status: 'ACTIVE', source: 'ERP' });
          }
          res.json({ success: true, source: 'ERP', students, count: students.length, sections: secs?.data || [] });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      const user = (req as any).user;
      const schoolName = String(user?.schoolName || '');
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = (req.query.classId as string) || (user?.assignedClasses?.[0]) || '';

      const students = await TeacherPortalService.getClassStudentsRoster(orgId, classId, schoolName);
      res.json({ success: true, students, count: students.length });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getRollNoConfig(req: Request, res: Response): Promise<void> {
    try {
      const user = (req as any).user;
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const classId = (req.query.classId as string) || (user?.assignedClasses?.[0]) || '';
      const config = await TeacherPortalService.getRollNoConfig(orgId, classId);
      res.json({ success: true, config });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async updateRollNoConfig(req: Request, res: Response): Promise<void> {
    try {
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const config = await TeacherPortalService.updateRollNoConfig({ ...req.body, tenantOrgId: orgId });
      res.json({ success: true, config });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async updateStudentSchoolProfile(req: Request, res: Response): Promise<void> {
    try {
      // a student changes only their own school profile
      const me = userIdOf(req);
      if (!me) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      const user = await TeacherPortalService.updateStudentSchoolProfile({ ...req.body, externalId: me, email: String((req as any).user?.email || '') });
      res.json({ success: true, user });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async getStudentAssignedTeachers(req: Request, res: Response): Promise<void> {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      const { udiseCode, standard, section } = req.query;
      const me: any = (req as any).user;
      const teachers = await TeacherPortalService.getStudentAssignedTeachers({
        schoolName: String(me?.schoolName || ''),
        tenantOrgId: orgOf(req),
        udiseCode: (udiseCode as string) || '',
        standard: (standard as string) || '',
        section: (section as string) || ''
      });
      res.json({ success: true, teachers, count: teachers.length });
    } catch (err: any) {
      sendErr(res, err);
    }
  }
}
