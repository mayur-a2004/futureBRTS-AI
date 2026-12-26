// ── THE STUDENT PORTAL: the answers of the server for one student ─────────────
// Every route here answers with the data of the student who is signed in. The id of the student
// is never taken from the query: it comes from the token (contract §8 and the tenant rules).
//
// A student of an ERP school reads the ERP (the ERP owns the attendance, the marks, the fees and
// the homework). A student of a BRTS-only school reads what BRTS really stored for that school.
// Fees of a BRTS-only school are not connected anywhere: the route says so instead of showing 0.

import { Request, Response } from 'express';
import { isErpLinked, erpClientFor, erpFailed, noErpLogin } from '../tenant/erp_bridge';
import { cleanTenantOrgId } from '../tenant/teacher_portal.service';
import {
  classIdOf, pendingHomework, handedHomework, attendanceOf, timetableOf, resultsOf,
} from './student_portal.service';

const orgOf = (req: Request): string => {
  const u: any = (req as any).user;
  if (!u || u.isGuest) return '';
  return String(u.tenantOrgId || (u.schoolName ? cleanTenantOrgId(u.schoolName) : '') || '');
};
const userIdOf = (req: Request): string => {
  const u: any = (req as any).user;
  return u && !u.isGuest ? String(u._id || u.id || '') : '';
};
const nameOf = (req: Request): string => {
  const u: any = (req as any).user;
  if (!u) return '';
  return `${u.firstName || ''} ${u.lastName || ''}`.trim() || String(u.name || u.email || '');
};
const noSchool = (res: Response) => res.status(403).json({ success: false, error: 'NO_SCHOOL', message: 'Your login is not linked to a school.' });
const notConnected = (res: Response, what: string) =>
  res.status(501).json({ success: false, error: 'NOT_CONNECTED', message: `${what} are not connected for this account.` });

const sendErr = (res: Response, err: any) => {
  const status = Number(err?.status) || 500;
  res.status(status).json({
    success: false,
    error: err?.code || (status === 500 ? 'SERVER_ERROR' : 'REQUEST_FAILED'),
    message: status === 500 ? 'Something went wrong.' : String(err?.message || ''),
  });
};

export class StudentPortalController {

  /** The profile of the student (the name, the class, the roll number of the login). */
  static async profile(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (isErpLinked(u)) {
        const erp = await erpClientFor(u);
        if (!erp) { noErpLogin(res); return; }
        try {
          const r: any = await erp.getProfile();
          res.json({ success: true, source: 'ERP', data: r?.data || null, profile: r?.data || null });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const profileObj = {
          name: nameOf(req),
          email: u.email || '',
          classId: classIdOf(u),
          standard: u.standard || '',
          section: u.section || '',
          board: u.board || '',
          medium: u.medium || '',
          rollNumber: u.rollNumber || '',
          enrollmentNo: u.enrollmentNo || '',
          schoolName: u.schoolName || '',
        };
      res.json({ success: true, source: 'BRTS', data: profileObj, profile: profileObj });
    } catch (err: any) { sendErr(res, err); }
  }

  /** The attendance of the student. */
  static async attendance(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (isErpLinked(u)) {
        const erp = await erpClientFor(u);
        if (!erp) { noErpLogin(res); return; }
        const to = new Date();
        const from = new Date(to.getTime() - 365 * 24 * 3600 * 1000);
        try {
          const r: any = await erp.getAttendance(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10));
          const mine: any = (Array.isArray(r?.data) ? r.data : [])[0] || null;
          const attendance = {
            records: (mine?.days || []).map((d: any) => ({ date: d.date, status: d.present ? 'PRESENT' : 'ABSENT' })),
            workingDays: Number(mine?.workingDays) || 0,
            presentDays: Number(mine?.daysPresent) || 0,
            absentDays: Math.max(0, (Number(mine?.workingDays) || 0) - (Number(mine?.daysPresent) || 0)),
            lateDays: 0,
            leaveDays: 0,
            rate: mine?.overallPercentage ?? null,
          };
          res.json({ success: true, source: 'ERP', data: attendance, attendance });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const attendance = await attendanceOf(orgId, classIdOf(u), userIdOf(req));
      res.json({ success: true, source: 'BRTS', data: attendance, attendance });
    } catch (err: any) { sendErr(res, err); }
  }

  /** The homework of the student: what is open and what was handed in. */
  static async homework(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (isErpLinked(u)) {
        const erp = await erpClientFor(u);
        if (!erp) { noErpLogin(res); return; }
        try {
          const r: any = await erp.getHomework('all');
          const rows: any[] = Array.isArray(r?.data) ? r.data : [];
          const pending = rows.filter((h: any) => !(h.mySubmissions || []).length).map((h: any) => ({
            id: h.id || h.assignmentId, title: h.title || '', subject: h.subjectName || '',
            chapter: h.chapterTitle || '', dueDate: h.dueDate || null,
            maxScore: Number(h.maxMarks) || 0, teacherName: h.uploadedByTeacher || '', status: 'PENDING',
          }));
          const submitted = rows.flatMap((h: any) => (h.mySubmissions || []).map((s: any) => ({
            id: s.submissionId, assignmentId: h.id || h.assignmentId, title: h.title || '', subject: h.subjectName || '',
            submittedAt: s.submittedAt || null, status: s.status || 'SUBMITTED',
            score: s.teacherScore ?? null, maxScore: Number(h.maxMarks) || 0,
            feedback: s.feedback || '', teacherRemarks: '',
          })));
          res.json({ success: true, source: 'ERP', data: { pending, submitted }, pending, submitted });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const studentId = userIdOf(req);
      const pending = await pendingHomework(orgId, classIdOf(u), studentId);
      const submitted = await handedHomework(studentId);
      res.json({ success: true, source: 'BRTS', data: { pending, submitted }, pending, submitted });
    } catch (err: any) { sendErr(res, err); }
  }

  /** The results of the student: the marks that were really given. */
  static async results(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (isErpLinked(u)) {
        const erp = await erpClientFor(u);
        if (!erp) { noErpLogin(res); return; }
        try {
          const r: any = await erp.getResults();
          const rows: any[] = Array.isArray(r?.data) ? r.data : [];
          const mappedResults = rows.map((m: any) => {
            const score = Number(m.marksObtained ?? m.score ?? m.marks ?? 0);
            const max = Number(m.totalMarks ?? m.maxMarks ?? 0);
            return {
              id: m.recordId || m.id || '', kind: 'EXAM', title: m.examTerm || m.examName || '',
              subject: m.subjectName || '', score, maxScore: max,
              percentage: max ? Math.round((score / max) * 1000) / 10 : null,
              publishedAt: m.publishedAt || m.createdAt || null, teacherRemarks: m.remarks || '',
            };
          });
          res.json({ success: true, source: 'ERP', data: mappedResults, results: mappedResults });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const results = await resultsOf(orgId, userIdOf(req));
      res.json({ success: true, source: 'BRTS', data: results, results });
    } catch (err: any) { sendErr(res, err); }
  }

  /** The fees of the student (the ERP keeps them). */
  static async fees(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (!isErpLinked(u)) { notConnected(res, 'Fees'); return; }
      const erp = await erpClientFor(u);
      if (!erp) { noErpLogin(res); return; }
      try {
        const r: any = await erp.getFees();
        const rows: any[] = Array.isArray(r?.data) ? r.data : (r?.data ? [r.data] : []);
        const mappedFees = rows.map((f: any) => ({
          studentId: f.studentId || '',
          total: Number(f.total) || 0, paid: Number(f.paid) || 0, due: Number(f.due) || 0,
          installments: (f.installments || []).map((i: any) => ({
            num: i.num, title: i.title || '', amount: Number(i.amount) || 0,
            dueDate: i.dueDate || null, status: i.status || '', paidAmount: Number(i.paidAmount) || 0,
          })),
        }));
        res.json({ success: true, source: 'ERP', data: mappedFees, fees: mappedFees });
      } catch (e) { erpFailed(res, e); }
    } catch (err: any) { sendErr(res, err); }
  }

  /** The timetable of the student's class. */
  static async timetable(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (isErpLinked(u)) {
        const erp = await erpClientFor(u);
        if (!erp) { noErpLogin(res); return; }
        try {
          const r: any = await erp.getTimetable();
          const rows: any[] = Array.isArray(r?.data) ? r.data : [];
          const mappedTimetable = rows.map((t: any) => {
            const pickPeriod = [t.periodNumber, t.period].find(
              (v) => v !== undefined && v !== null && String(v).trim() !== '' && Number.isFinite(Number(v))
            );
            let startTime = String(t.startTime || t.start || '').trim();
            let endTime = String(t.endTime || t.end || '').trim();
            const timeSlot = String(
              t.timeSlot || (startTime && endTime ? `${startTime} - ${endTime}` : [startTime, endTime].filter(Boolean).join(''))
            ).trim();
            if ((!startTime || !endTime) && timeSlot.includes('-')) {
              const parts = timeSlot.split('-').map((p: string) => p.trim());
              if (!startTime && parts[0]) startTime = parts[0];
              if (!endTime && parts[1]) endTime = parts[1];
            }
            return {
              id: t.slotId || t.id || '',
              day: String(t.dayOfWeek || t.day || '').toUpperCase(),
              period: pickPeriod !== undefined ? Number(pickPeriod) : 1,
              timeSlot,
              startTime: startTime || timeSlot,
              endTime,
              subject: t.subjectName || t.subject || '',
              teacherName: String(t.teacherName || t.facultyName || t.teacher?.name || ''),
              room: String(t.roomNumber || t.room || t.roomNo || ''),
            };
          });
          res.json({ success: true, source: 'ERP', data: mappedTimetable, timetable: mappedTimetable });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      const orgId = orgOf(req);
      if (!orgId) { noSchool(res); return; }
      const timetable = await timetableOf(orgId, classIdOf(u));
      res.json({ success: true, source: 'BRTS', data: timetable, timetable });
    } catch (err: any) { sendErr(res, err); }
  }

  /** The exam hall tickets of the student (the ERP makes them from the exam schedule). */
  static async hallTickets(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (!isErpLinked(u)) { notConnected(res, 'Hall tickets'); return; }
      const erp = await erpClientFor(u);
      if (!erp) { noErpLogin(res); return; }
      try {
        const r: any = await erp.getHallTickets();
        const rows: any[] = Array.isArray(r?.data) ? r.data : [];
        const mappedHallTickets = rows.map((t: any) => ({
          hallTicketNo: t.hallTicketNo || '', examType: t.examType || '', academicYear: t.academicYear || '',
          standardGrade: t.standardGrade || '', section: t.section || '', rollNumber: Number(t.rollNumber) || 0,
          ticketKind: t.ticketKind || 'FINAL', status: t.status || '', issuedDate: t.issuedDate || '',
          subjects: (t.subjects || []).map((s: any) => ({
            subjectName: s.subjectName || '', examDate: s.examDate || '', startTime: s.startTime || '', endTime: s.endTime || '',
            roomNo: s.roomNo || '', seatNo: s.seatNo || '', maxMarks: Number(s.maxMarks) || 0, passMarks: Number(s.passMarks) || 0,
            attendance: s.attendance || 'PENDING',
          })),
        }));
        res.json({ success: true, source: 'ERP', data: mappedHallTickets, hallTickets: mappedHallTickets });
      } catch (e) { erpFailed(res, e); }
    } catch (err: any) { sendErr(res, err); }
  }

  /** The exam-day attendance of the student, paper by paper. */
  static async examAttendance(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (!isErpLinked(u)) { notConnected(res, 'Exam attendance'); return; }
      const erp = await erpClientFor(u);
      if (!erp) { noErpLogin(res); return; }
      try {
        const r: any = await erp.getExamAttendance();
        const rows: any[] = Array.isArray(r?.data) ? r.data : [];
        const mappedExamAttendance = rows.map((a: any) => ({
          hallTicketNo: a.hallTicketNo || '', examType: a.examType || '', academicYear: a.academicYear || '',
          subjectName: a.subjectName || '', examDate: a.examDate || '', startTime: a.startTime || '', endTime: a.endTime || '',
          roomNo: a.roomNo || '', seatNo: a.seatNo || '', attendance: a.attendance || 'PENDING',
        }));
        res.json({ success: true, source: 'ERP', data: mappedExamAttendance, examAttendance: mappedExamAttendance });
      } catch (e) { erpFailed(res, e); }
    } catch (err: any) { sendErr(res, err); }
  }

  /** The school branding of the student's school (the ERP keeps it). */
  static async schoolBranding(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (isErpLinked(u)) {
        const erp = await erpClientFor(u);
        if (!erp) { noErpLogin(res); return; }
        try {
          const r: any = await erp.getSchoolBranding();
          const b: any = r?.data || {};
          const brandingObj = {
              schoolId: String(b.schoolId || ''),
              name: String(b.name || ''),
              address: String(b.address || ''),
              phone: String(b.phone || ''),
              email: String(b.email || ''),
              website: String(b.website || ''),
              principalName: String(b.principalName || ''),
              logoUrl: String(b.logoUrl || ''),
              principalSignatureUrl: String(b.principalSignatureUrl || ''),
              schoolStampUrl: String(b.schoolStampUrl || ''),
            };
          res.json({ success: true, source: 'ERP', data: brandingObj, branding: brandingObj });
        } catch (e) { erpFailed(res, e); }
        return;
      }
      // Not linked to an ERP school: no branding known. Empty (never invented).
      const brandingObj = {
        schoolId: '', name: '', address: '', phone: '', email: '', website: '',
        principalName: '', logoUrl: '', principalSignatureUrl: '', schoolStampUrl: '',
      };
      res.json({ success: true, source: 'BRTS', data: brandingObj, branding: brandingObj });
    } catch (err: any) { sendErr(res, err); }
  }

  /** The receipts of the fees that were really paid (the ERP keeps them). */
  static async feeReceipts(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (!isErpLinked(u)) { notConnected(res, 'Fee receipts'); return; }
      const erp = await erpClientFor(u);
      if (!erp) { noErpLogin(res); return; }
      try {
        const r: any = await erp.getFeeReceipts();
        const rows: any[] = Array.isArray(r?.data) ? r.data : [];
        const mappedReceipts = rows.map((x: any) => ({
          receiptNo: x.receiptNo || '', studentName: x.studentName || '', title: x.title || '',
          amount: Number(x.amount) || 0, paidDate: x.paidDate || '', mode: x.mode || '', status: x.status || '',
        }));
        res.json({ success: true, source: 'ERP', data: mappedReceipts, feeReceipts: mappedReceipts });
      } catch (e) { erpFailed(res, e); }
    } catch (err: any) { sendErr(res, err); }
  }

  /** The school syllabus roadmap milestones for the student's class (the ERP owns it). */
  static async schoolRoadmap(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (!isErpLinked(u)) { notConnected(res, 'School roadmap'); return; }
      const erp = await erpClientFor(u);
      if (!erp) { noErpLogin(res); return; }
      try {
        const subjectId = typeof req.query.subjectId === 'string' && req.query.subjectId ? req.query.subjectId : undefined;
        const r: any = await erp.getSchoolRoadmap(subjectId);
        const rows: any[] = Array.isArray(r?.data) ? r.data : [];
        res.json({ success: true, source: 'ERP', data: rows });
      } catch (e) { erpFailed(res, e); }
    } catch (err: any) { sendErr(res, err); }
  }

  /** The AI-visible learning materials for the student's class (the ERP owns them). */
  static async materials(req: Request, res: Response): Promise<void> {
    try {
      const u: any = (req as any).user;
      if (!u || u.isGuest) { res.status(401).json({ success: false, error: 'Unauthorized' }); return; }
      if (!isErpLinked(u)) { notConnected(res, 'Study materials'); return; }
      const erp = await erpClientFor(u);
      if (!erp) { noErpLogin(res); return; }
      try {
        const subjectId = typeof req.query.subjectId === 'string' && req.query.subjectId ? req.query.subjectId : undefined;
        const chapter = typeof req.query.chapter === 'string' && req.query.chapter ? req.query.chapter : undefined;
        const r: any = await erp.getMaterials(subjectId, chapter);
        const rows: any[] = Array.isArray(r?.data) ? r.data : [];
        res.json({ success: true, source: 'ERP', data: rows });
      } catch (e) { erpFailed(res, e); }
    } catch (err: any) { sendErr(res, err); }
  }
}
