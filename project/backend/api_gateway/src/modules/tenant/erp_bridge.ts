import { Response } from 'express';
import { createERPMeClient } from '../erp_integration/erp_me_api.service';

// ── ERP BRIDGE FOR THE TEACHER / STUDENT WORKSPACE (contract §3.2, §8) ────────
// A person who came through "Login with FutureBuilder" belongs to an ERP school. For them the ERP is
// the one place where homework, attendance, timetable, exams and the class list live: the workspace
// reads them from the ERP (/me/*, with the person's own ERP login) instead of BRTS's own collections,
// and does not create a second copy here. People without an ERP school keep the BRTS-only workspace.

export const isErpLinked = (user: any): boolean => !!(user && !user.isGuest && user.erpTokens?.refreshTokenEnc && user.tenantOrgId);

export const erpClientFor = async (user: any) => (isErpLinked(user) ? createERPMeClient(String(user._id)) : null);

/** The ERP could not be reached or refused: say so, never fall back to other data. */
export const erpFailed = (res: Response, err: any) => {
  const msg = String(err?.message || '');
  if (Number(err?.status) >= 400 && Number(err?.status) < 500) {
    res.status(Number(err.status)).json({ success: false, error: String(err.code || 'ERP_REFUSED'), message: msg });
    return;
  }
  const status = msg.startsWith('ERP_FORBIDDEN') ? 403 : msg === 'ERP_NOT_FOUND' ? 404 : msg === 'ERP_TOKEN_EXPIRED' ? 401 : 502;
  res.status(status).json({ success: false, error: status === 502 ? 'ERP_UNAVAILABLE' : msg.split(':')[0], message: status === 401 ? 'Please connect your school account again.' : status === 502 ? 'The school ERP did not answer. Try again in a moment.' : msg });
};
export const noErpLogin = (res: Response) => res.status(401).json({ success: false, error: 'ERP_LOGIN_NEEDED', message: 'Please connect your school account again.' });

/** A school record is kept in the ERP: BRTS does not make its own copy. */
export const erpManaged = (res: Response, what: string) =>
  res.status(409).json({ success: false, error: 'ERP_MANAGED', message: `${what} is done in your school ERP; it shows here automatically.` });

// ERP /me/homework row -> the workspace's assignment shape
export const hwToBrts = (h: any) => {
  const mine = Array.isArray(h.mySubmissions) ? h.mySubmissions : [];
  return {
    _id: h.id, id: h.id, source: 'ERP',
    title: h.title || '', description: h.description || '',
    subject: h.subjectName || '', subjectId: h.subjectId || '', chapter: h.chapterTitle || '', topic: '',
    classId: h.sectionId || '', grade: h.className || '', section: h.sectionName || '', trackName: h.trackName || '',
    teacherName: h.uploadedByTeacher || '', teacherInstructions: h.teacherInstructions || '',
    dueDate: h.dueDate || null, maxScore: Number(h.maxMarks) || 0,
    attachmentUrl: (h.attachmentUrls || [])[0] || '', attachmentUrls: h.attachmentUrls || [], videoUrl: h.externalVideoUrl || '',
    allowLateSubmission: h.allowLateSubmission !== false,
    submissionsCount: mine.length,
    mySubmission: mine[0] ? subToBrts(h, mine[0]) : null,
  };
};
export const subToBrts = (h: any, s: any) => ({
  _id: s.submissionId, submissionId: s.submissionId, assignmentId: h.id, source: 'ERP',
  studentId: s.studentId, status: s.status || 'SUBMITTED', submittedAt: s.submittedAt || null,
  scoreObtained: s.score ?? null, maxScore: Number(h.maxMarks) || 0, feedback: s.feedback || '', publishedAt: s.publishedAt || null,
  imageUrl: (s.files || [])[0] || '', files: s.files || [],
  title: h.title || '', subject: h.subjectName || '',
});

// ERP timetable row (class_timetables) -> the workspace's period shape
export const slotToBrts = (s: any) => {
  const pickPeriod = [s.periodNumber, s.period].find(
    (v) => v !== undefined && v !== null && String(v).trim() !== '' && Number.isFinite(Number(v))
  );
  const periodNumber = pickPeriod !== undefined ? Number(pickPeriod) : 1;
  let startTime = String(s.startTime || s.start || '').trim();
  let endTime = String(s.endTime || s.end || '').trim();
  const timeSlot = String(
    s.timeSlot || (startTime && endTime ? `${startTime} - ${endTime}` : [startTime, endTime].filter(Boolean).join(''))
  ).trim();
  if ((!startTime || !endTime) && timeSlot.includes('-')) {
    const parts = timeSlot.split('-').map((p: string) => p.trim());
    if (!startTime && parts[0]) startTime = parts[0];
    if (!endTime && parts[1]) endTime = parts[1];
  }
  return {
    _id: s.slotId || s.id || '',
    source: 'ERP',
    classId: s.sectionId || s.className || '',
    dayOfWeek: String(s.dayOfWeek || s.day || '').toUpperCase(),
    periodNumber,
    timeSlot,
    startTime,
    endTime,
    subject: s.subjectName || s.subject || '',
    teacherName: String(s.teacherName || s.facultyName || s.teacher?.name || ''),
    teacherId: String(s.teacherId || s.facultyId || s.teacher?.id || ''),
    roomNumber: String(s.roomNumber || s.room || s.roomNo || ''),
  };
};

// ERP exam schedule row -> the workspace's exam shape
export const examToBrts = (e: any) => ({
  _id: e.scheduleId || e.id || '', source: 'ERP',
  examTitle: e.examName || e.title || e.examTerm || '', subject: e.subjectName || e.subject || '',
  classId: e.sectionId || e.classId || '', examDate: e.examDate || e.date || null, startTime: e.startTime || '', endTime: e.endTime || '', roomNumber: e.roomNumber || e.room || '',
});
