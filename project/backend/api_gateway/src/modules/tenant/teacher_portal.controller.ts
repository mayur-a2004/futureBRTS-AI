import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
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
const isTeacherReq = (req: Request): boolean => { const u: any = (req as any).user; return !!u && !u.isGuest && String(u.role || '').toUpperCase() === 'TEACHER'; };
// A live exam room as a student may see it: no answer key, and only their own row.
const roomFor = (req: Request, room: any) => {
  if (!room) return room;
  const r: any = typeof room.toObject === 'function' ? room.toObject() : { ...room };
  const u: any = (req as any).user;
  if (isTeacherReq(req) && String(r.tenantOrgId) === String(u?.tenantOrgId || (u?.schoolName ? cleanTenantOrgId(u.schoolName) : ''))) return r;
  const me = String(u?._id || u?.id || '');
  r.questions = (r.questions || []).map(({ correctAnswer, answer, explanation, modelAnswer, rubric, ...q }: any) => q);
  r.candidates = (r.candidates || []).filter((c: any) => String(c.studentId) === me);
  return r;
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
        const rawFiles: string[] = (Array.isArray(fileUrls) ? fileUrls : imageUrl ? [imageUrl] : [])
          .map((u: any) => String(u || '').trim())
          .filter(Boolean)
          .slice(0, 5);
        const safeSchool = String(erpUser.erpTokens?.schoolId || erpUser.tenantOrgId || 'school').replace(/[^a-zA-Z0-9_-]/g, '_');
        const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
        const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:7001').split(',')[0].trim();
        const publicBase = String(process.env.PUBLIC_API_URL || `${proto}://${host}`).replace(/\/+$/, '');
        const MIME_EXT: Record<string, string> = {
          'image/png': 'png',
          'image/jpeg': 'jpg',
          'image/jpg': 'jpg',
          'image/webp': 'webp',
          'image/gif': 'gif',
          'application/pdf': 'pdf',
        };
        const files: string[] = [];
        try {
          for (const entry of rawFiles) {
            if (/^https?:\/\/\S{4,2000}$/i.test(entry)) {
              files.push(entry);
            } else if (/^data:([a-zA-Z0-9.+/-]+);base64,([\s\S]+)$/i.test(entry)) {
              const m = entry.match(/^data:([a-zA-Z0-9.+/-]+);base64,([\s\S]+)$/i);
              const mime = String(m?.[1] || '').toLowerCase();
              const ext = MIME_EXT[mime];
              if (!ext) {
                res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'Only PNG, JPG, WEBP, GIF, or PDF homework files are supported.' });
                return;
              }
              const buf = Buffer.from(m![2].replace(/\s+/g, ''), 'base64');
              if (buf.length === 0 || buf.length > 10 * 1024 * 1024) {
                res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'Homework file must be between 1 byte and 10 MB.' });
                return;
              }
              const dir = path.join(__dirname, '../../../../uploads/homework', safeSchool);
              fs.mkdirSync(dir, { recursive: true });
              const fname = `hw-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
              fs.writeFileSync(path.join(dir, fname), buf);
              files.push(`${publicBase}/uploads/homework/${safeSchool}/${fname}`);
            } else if (entry.startsWith('/uploads/')) {
              files.push(`${publicBase}${entry}`);
            }
          }
          const payload: any = {};
          if (answerText && String(answerText).trim()) payload.answerText = String(answerText).trim();
          if (files.length) payload.fileUrls = files;
          if (!payload.answerText && !payload.fileUrls) {
            res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'Please attach a notebook photo/PDF or type your answer.' });
            return;
          }
          const r: any = await erp.submitHomeworkAnswer(String(assignmentId), payload);
          res.json({ success: true, source: 'ERP', submission: r?.data, fileUrls: files });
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
      // only a teacher, and only the submissions of their own school
      if (!isTeacherReq(req)) { res.status(403).json({ success: false, error: 'ACCESS_DENIED', message: 'Only a teacher can see the submissions of an assignment.' }); return; }
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const { assignmentId } = req.params;
      const submissions = await TeacherPortalService.getSubmissions(String(assignmentId), orgId);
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
      // a student sees only their own marks (the id they submitted with); a teacher a student of their school
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const studentId = isTeacherReq(req) ? String(req.query.studentId || '') : userIdOf(req);
      if (!studentId) { res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message: 'studentId is required' }); return; }

      const submissions = await TeacherPortalService.getStudentSubmissions(studentId, orgId);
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
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const submission = await TeacherPortalService.updateSubmissionGrade({
        tenantOrgId: orgId,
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
          const localToday = `${to.getFullYear()}-${String(to.getMonth() + 1).padStart(2, '0')}-${String(to.getDate()).padStart(2, '0')}`;
          const utcToday = to.toISOString().slice(0, 10);
          const dayStatus = (d: any) => String(d?.status || (Number(d?.present) > 0 ? 'PRESENT' : 'ABSENT')).toUpperCase();
          const today = mine?.days?.find((d: any) => d.date === localToday || d.date === utcToday);
          const daysList = Array.isArray(mine?.days) ? mine.days : [];
          const lateCount = daysList.filter((d: any) => dayStatus(d) === 'LATE').length;
          const summary = mine ? {
            totalWorkingDays: mine.workingDays, presentCount: mine.daysPresent, absentCount: Math.max(0, mine.workingDays - mine.daysPresent), lateCount, leaveCount: 0,
            attendanceRate: mine.overallPercentage, todayStatus: today ? dayStatus(today) : 'NOT_MARKED', markedByTeacherName: '',
            records: daysList.map((d: any) => ({ date: d.date, status: dayStatus(d), periods: d.periods ?? 0, present: d.present ?? 0 })),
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
      const user: any = (req as any).user;
      if (isErpLinked(user)) {
        const erp = await erpClientFor(user);
        if (!erp) { noErpLogin(res); return; }
        try {
          const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : undefined;
          const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : undefined;
          const type = typeof req.query.type === 'string' && req.query.type ? req.query.type : undefined;
          const r: any = await erp.getCalendar(from, to, type);
          const rows: any[] = Array.isArray(r?.data) ? r.data : [];
          const events = rows.map((ev: any) => ({
            _id: ev.id || ev._id || '',
            id: ev.id || ev._id || '',
            source: 'ERP',
            title: ev.title || 'School Event',
            description: ev.description || '',
            eventType: String(ev.type || 'event').toUpperCase(),
            type: ev.type || 'event',
            date: ev.start || null,
            start: ev.start || null,
            end: ev.end || ev.start || null,
            allDay: ev.allDay ?? true,
            metadata: ev.metadata || {},
          }));
          res.json({ success: true, source: 'ERP', events, count: events.length });
        } catch (e) { erpFailed(res, e); }
        return;
      }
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
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      if (!/^[0-9a-f]{24}$/i.test(String(req.params.id))) { res.status(400).json({ success: false, error: 'BAD_ID', message: 'Not a valid id.' }); return; }
      const gone = await TeacherPortalService.deleteCalendarEvent(req.params.id, orgId);
      if (!gone) { res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Not found in your school.' }); return; }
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
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      if (!/^[0-9a-f]{24}$/i.test(String(req.params.id))) { res.status(400).json({ success: false, error: 'BAD_ID', message: 'Not a valid id.' }); return; }
      const gone = await TeacherPortalService.deleteExamSchedule(req.params.id, orgId);
      if (!gone) { res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Not found in your school.' }); return; }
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
      res.json({ success: true, room: roomFor(req, room) });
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
      res.json({ success: true, room: roomFor(req, room) });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async startLiveRoom(req: Request, res: Response): Promise<void> {
    try {
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const room = await TeacherPortalService.startLiveRoom(String(req.body?.roomCode || ''), orgId);
      if (!room) { res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Live Exam Room not found in your school.' }); return; }
      res.json({ success: true, room });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async endLiveRoom(req: Request, res: Response): Promise<void> {
    try {
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const room = await TeacherPortalService.endLiveRoom(String(req.body?.roomCode || ''), orgId);
      if (!room) { res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Live Exam Room not found in your school.' }); return; }
      res.json({ success: true, room });
    } catch (err: any) {
      sendErr(res, err);
    }
  }

  static async submitLiveAnswer(req: Request, res: Response): Promise<void> {
    try {
      const room = await TeacherPortalService.submitLiveAnswer({ roomCode: String(req.body?.roomCode || ''), studentId: userIdOf(req), answer: req.body?.answer });
      if (!room) { res.status(404).json({ success: false, error: 'NOT_FOUND', message: 'Live Exam Room not found' }); return; }
      res.json({ success: true, room: roomFor(req, room) });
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
          const role = String(erpUser.role || '').toUpperCase();
          if (role === 'STUDENT') {
            const r: any = await erp.getClassmates();
            const rows: any[] = Array.isArray(r?.data) ? r.data : [];
            const students = rows.map((st: any) => ({
              _id: st.permanentBrtsId || '',
              permanentBrtsId: st.permanentBrtsId || '',
              name: st.fullName || st.displayName || '',
              role: 'STUDENT',
              classId: erpUser.sectionId || erpUser.standard || '',
              grade: erpUser.standard || '',
              rollNumber: st.rollNumber ?? '',
              isSchoolStudent: true,
              status: 'ACTIVE',
              source: 'ERP',
            }));
            res.json({ success: true, source: 'ERP', students, count: students.length });
            return;
          }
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
      const teacher = isTeacherReq(req);
      const ownClass = user?.standard ? `${String(user.standard).replace(/^class_/i, '')}${user.section ? `-${user.section}` : ''}` : '';
      const classId = teacher ? ((req.query.classId as string) || (user?.assignedClasses?.[0]) || '') : ownClass;
      if (!teacher && !classId) { res.json({ success: true, students: [], count: 0 }); return; }

      const found = await TeacherPortalService.getClassStudentsRoster(orgId, classId, schoolName);
      // classmates see names and roll numbers only
      const students = teacher ? found : found.map((s: any) => ({ _id: s._id, name: s.name, rollNumber: s.rollNumber, grade: s.grade, section: s.section, classId: s.classId, role: s.role }));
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
