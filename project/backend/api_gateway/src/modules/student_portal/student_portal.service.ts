// ── THE STUDENT PORTAL: what one student really has ───────────────────────────
// The dashboard of a student shows the attendance, the marks, the fees, the homework and the
// results of THAT student only. Nothing is made up and nothing is counted from a list in a file.
//
// Two sources, never mixed:
//   1. the school ERP (the person signed in with "Login with FutureBuilder") — the ERP owns the
//      attendance, the marks, the fees and the homework; BRTS asks it through /me/* and shows
//      the answer as it is (contract §8);
//   2. BRTS itself (a school that does not use the ERP) — the homework, the attendance, the
//      timetable and the arena scores that BRTS really stored for that school.

import {
  TeacherAssignmentModel,
  HomeworkSubmissionModel,
  AttendanceRecordModel,
  TimetableScheduleModel,
  LiveExamRoomModel,
} from '../tenant/teacher_portal.model';

/** The class of a student: CLASS-10A (the same way the pages build it). */
export const classIdOf = (u: any): string => {
  const standard = String(u?.standard || u?.grade || '').replace(/^class_/i, '').trim();
  if (!standard) return '';
  const section = String(u?.section || '').trim().toUpperCase();
  return `CLASS-${standard.toUpperCase()}${section}`;
};

const orgFilter = (orgId: string) => {
  if (!orgId) return {};
  return { tenantOrgId: { $regex: new RegExp(orgId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') } };
};

/** The homework of the student's class that the student has not handed in yet. */
export const pendingHomework = async (orgId: string, classId: string, studentId: string): Promise<any[]> => {
  if (!classId || !studentId) return [];
  const assignments: any[] = await (TeacherAssignmentModel as any).find({ ...orgFilter(orgId), classId });
  const mine: any[] = await (HomeworkSubmissionModel as any).find({ studentId });
  const done = new Set(mine.map((s) => String(s.assignmentId)));
  return assignments
    .filter((a) => !done.has(String(a._id)))
    .map((a) => ({
      id: String(a._id), title: a.title || '', subject: a.subject || '', chapter: a.chapter || '',
      dueDate: a.dueDate || null, maxScore: Number(a.maxScore) || 0, teacherName: a.teacherName || '',
      status: 'PENDING',
    }));
};

/** The homework the student handed in, with the mark the teacher gave. */
export const handedHomework = async (studentId: string): Promise<any[]> => {
  if (!studentId) return [];
  const subs: any[] = await (HomeworkSubmissionModel as any).find({ studentId }).sort({ createdAt: -1 });
  const ids = subs.map((s) => String(s.assignmentId));
  const assignments: any[] = ids.length ? await (TeacherAssignmentModel as any).find({ _id: { $in: ids } }) : [];
  const byId = new Map(assignments.map((a) => [String(a._id), a]));
  return subs.map((s) => {
    const a: any = byId.get(String(s.assignmentId)) || {};
    return {
      id: String(s._id), assignmentId: String(s.assignmentId), title: a.title || '', subject: a.subject || '',
      submittedAt: s.createdAt || null, status: s.status || 'SUBMITTED',
      score: s.status === 'GRADED' || s.status === 'REVIEWED' ? (Number(s.scoreObtained) || 0) : null,
      maxScore: Number(s.maxScore) || Number(a.maxScore) || 0,
      feedback: s.feedback || '', teacherRemarks: s.teacherRemarks || '',
    };
  });
};

/** The days of the student, with the count of the days present. */
export const attendanceOf = async (orgId: string, classId: string, studentId: string): Promise<any> => {
  if (!studentId) return { records: [], workingDays: 0, presentDays: 0, absentDays: 0, lateDays: 0, leaveDays: 0, rate: null };
  const filter: any = { studentId, ...orgFilter(orgId) };
  if (classId) filter.classId = classId;
  const rows: any[] = await (AttendanceRecordModel as any).find(filter).sort({ date: -1 });
  const seen = new Set<string>();
  const records: any[] = [];
  for (const r of rows) {
    const d = String(r.date || '');
    if (!d || seen.has(d)) continue;
    seen.add(d);
    records.push({ date: d, status: r.status || 'NOT_MARKED', markedBy: r.markedByTeacherName || '' });
  }
  const workingDays = records.length;
  const presentDays = records.filter((r) => r.status === 'PRESENT').length;
  const absentDays = records.filter((r) => r.status === 'ABSENT').length;
  const lateDays = records.filter((r) => r.status === 'LATE').length;
  const leaveDays = records.filter((r) => r.status === 'LEAVE').length;
  const rate = workingDays ? Math.round(((presentDays + lateDays * 0.8) / workingDays) * 1000) / 10 : null;
  return { records, workingDays, presentDays, absentDays, lateDays, leaveDays, rate };
};

/** The timetable of the student's class. */
export const timetableOf = async (orgId: string, classId: string): Promise<any[]> => {
  if (!classId) return [];
  const rows: any[] = await (TimetableScheduleModel as any).find({ ...orgFilter(orgId), classId }).sort({ periodNumber: 1 });
  return rows.map((r) => ({
    id: String(r._id), day: r.dayOfWeek || '', period: Number(r.periodNumber) || 0,
    startTime: r.startTime || '', endTime: r.endTime || '', subject: r.subject || '',
    teacherName: r.teacherName || '', room: r.roomNumber || '',
  }));
};

/** The results of the student: the marks of the homework and the scores of the arena. */
export const resultsOf = async (orgId: string, studentId: string): Promise<any[]> => {
  if (!studentId) return [];
  const out: any[] = [];

  // the graded homework
  const graded: any[] = await (HomeworkSubmissionModel as any).find({
    studentId, status: { $in: ['GRADED', 'REVIEWED'] },
  }).sort({ gradedAt: -1 });
  const ids = graded.map((s) => String(s.assignmentId));
  const assignments: any[] = ids.length ? await (TeacherAssignmentModel as any).find({ _id: { $in: ids } }) : [];
  const byId = new Map(assignments.map((a) => [String(a._id), a]));
  for (const s of graded) {
    const a: any = byId.get(String(s.assignmentId)) || {};
    const score = Number(s.scoreObtained) || 0;
    const max = Number(s.maxScore) || Number(a.maxScore) || 0;
    out.push({
      id: String(s._id), kind: 'HOMEWORK', title: a.title || '', subject: a.subject || '',
      score, maxScore: max, percentage: max ? Math.round((score / max) * 1000) / 10 : null,
      publishedAt: s.gradedAt || s.createdAt || null, teacherRemarks: s.teacherRemarks || '',
    });
  }

  // the arena rooms the student took part in
  const rooms: any[] = await (LiveExamRoomModel as any).find({ ...orgFilter(orgId), 'candidates.studentId': studentId });
  for (const room of rooms) {
    const me: any = (room.candidates || []).find((c: any) => String(c.studentId) === String(studentId));
    if (!me) continue;
    const score = Number(me.score) || 0;
    const max = Number(room.totalQuestions) || 0;
    out.push({
      id: `${room.roomCode}-${studentId}`, kind: 'ARENA', title: room.subject ? `${room.subject} — arena` : 'Arena',
      subject: room.subject || '', score, maxScore: max,
      percentage: max ? Math.round((score / max) * 1000) / 10 : null,
      publishedAt: room.updatedAt || room.createdAt || null, teacherRemarks: '',
    });
  }
  return out;
};
