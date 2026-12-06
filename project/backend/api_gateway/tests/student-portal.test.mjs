/**
 * THE STUDENT PORTAL: what one student sees, and what another one must not see.
 *
 * The rule of the product: a student reads their OWN attendance, homework, results and timetable.
 * The id of the student comes from the token, never from the query. These tests check that:
 *   - the answers really come from the server (empty database → empty answers, not invented rows);
 *   - the data of one school never reaches another school;
 *   - the data of one student never reaches another student;
 *   - the fees of a school that does not use the ERP are honestly "not connected" (never a fake 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call, BASE_URL } from './harness.mjs';

const require = createRequire(import.meta.url);

let server;
let User;
let TeacherAssignmentModel;
let HomeworkSubmissionModel;
let AttendanceRecordModel;
let TimetableScheduleModel;

const makeStudent = async (overrides) => User.create({
  firstName: 'Test', lastName: 'Student', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'STUDENT', status: 'active', isTeacher: false,
  provider: 'local', onboardingCompleted: true, ...overrides,
});

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  const tp = require('../dist/modules/tenant/teacher_portal.model.js');
  TeacherAssignmentModel = tp.TeacherAssignmentModel;
  HomeworkSubmissionModel = tp.HomeworkSubmissionModel;
  AttendanceRecordModel = tp.AttendanceRecordModel;
  TimetableScheduleModel = tp.TimetableScheduleModel;

  server = await startServer();
});

test.after(async () => {
  if (server) await server.stop();
  await dropTest();
});

test('an empty database shows empty answers, never invented rows', async () => {
  const student = await makeStudent({ tenantOrgId: 'qa_empty_school', standard: '10', section: 'A' });
  const token = signToken(student);

  const attendance = await call('/api/v1/student-portal/attendance', token);
  assert.equal(attendance.status, 200);
  assert.equal(attendance.body.success, true);
  assert.equal(attendance.body.attendance.records.length, 0);
  assert.equal(attendance.body.attendance.rate, null);

  const homework = await call('/api/v1/student-portal/homework', token);
  assert.equal(homework.status, 200);
  assert.equal(homework.body.pending.length, 0);
  assert.equal(homework.body.submitted.length, 0);

  const results = await call('/api/v1/student-portal/results', token);
  assert.equal(results.status, 200);
  assert.equal(results.body.results.length, 0);

  const timetable = await call('/api/v1/student-portal/timetable', token);
  assert.equal(timetable.status, 200);
  assert.equal(timetable.body.timetable.length, 0);
});

test('the fees of a school without the ERP are honestly not connected (never a fake zero)', async () => {
  const student = await makeStudent({ tenantOrgId: 'qa_no_erp_school' });
  const token = signToken(student);
  const fees = await call('/api/v1/student-portal/fees', token);
  assert.equal(fees.status, 501);
  assert.equal(fees.body.error, 'NOT_CONNECTED');
});

test('a student sees their own attendance, not the one of another student', async () => {
  const a = await makeStudent({ tenantOrgId: 'qa_scope_school', standard: '10', section: 'A' });
  const b = await makeStudent({ tenantOrgId: 'qa_scope_school', standard: '10', section: 'A' });
  const tokenA = signToken(a);

  await AttendanceRecordModel.create([
    { tenantOrgId: 'qa_scope_school', classId: 'CLASS-10A', grade: '10', section: 'A', date: '2026-01-05', studentId: String(a._id), studentName: 'Test Student', status: 'PRESENT', markedByTeacherId: 't1', markedByTeacherName: 'T' },
    { tenantOrgId: 'qa_scope_school', classId: 'CLASS-10A', grade: '10', section: 'A', date: '2026-01-06', studentId: String(b._id), studentName: 'Other Student', status: 'ABSENT', markedByTeacherId: 't1', markedByTeacherName: 'T' },
  ]);

  const mine = await call('/api/v1/student-portal/attendance', tokenA);
  assert.equal(mine.status, 200);
  const rows = mine.body.attendance.records;
  assert.equal(rows.length, 1, 'the student sees only their own day');
  assert.equal(rows[0].status, 'PRESENT');
  assert.equal(mine.body.attendance.presentDays, 1);
  assert.equal(mine.body.attendance.absentDays, 0);
});

test('the homework of another class or another school never reaches a student', async () => {
  const student = await makeStudent({ tenantOrgId: 'qa_hw_school', standard: '10', section: 'A' });
  const token = signToken(student);

  await TeacherAssignmentModel.create([
    { tenantOrgId: 'qa_hw_school', classId: 'CLASS-10A', grade: '10', section: 'A', subject: 'Maths', title: 'My homework', teacherId: 't1', teacherName: 'T', dueDate: new Date('2026-02-01') },
    { tenantOrgId: 'qa_hw_school', classId: 'CLASS-10B', grade: '10', section: 'B', subject: 'Maths', title: 'Other class homework', teacherId: 't1', teacherName: 'T', dueDate: new Date('2026-02-01') },
    { tenantOrgId: 'qa_other_school', classId: 'CLASS-10A', grade: '10', section: 'A', subject: 'Maths', title: 'Other school homework', teacherId: 't1', teacherName: 'T', dueDate: new Date('2026-02-01') },
  ]);

  const hw = await call('/api/v1/student-portal/homework', token);
  assert.equal(hw.status, 200);
  const titles = hw.body.pending.map((h) => h.title);
  assert.ok(titles.includes('My homework'));
  assert.ok(!titles.includes('Other class homework'), 'the homework of another class stays out');
  assert.ok(!titles.includes('Other school homework'), 'the homework of another school stays out');
});

test('the timetable of another class never reaches a student', async () => {
  const student = await makeStudent({ tenantOrgId: 'qa_tt_school', standard: '10', section: 'A' });
  const token = signToken(student);

  await TimetableScheduleModel.create([
    { tenantOrgId: 'qa_tt_school', classId: 'CLASS-10A', grade: '10', section: 'A', dayOfWeek: 'MONDAY', periodNumber: 1, startTime: '09:00', endTime: '09:45', subject: 'My subject', teacherId: 't1', teacherName: 'T' },
    { tenantOrgId: 'qa_tt_school', classId: 'CLASS-10B', grade: '10', section: 'B', dayOfWeek: 'MONDAY', periodNumber: 1, startTime: '10:00', endTime: '10:45', subject: 'Other subject', teacherId: 't1', teacherName: 'T' },
  ]);

  const tt = await call('/api/v1/student-portal/timetable', token);
  assert.equal(tt.status, 200);
  const subjects = tt.body.timetable.map((t) => t.subject);
  assert.ok(subjects.includes('My subject'));
  assert.ok(!subjects.includes('Other subject'));
});

test('a login without a school does not get an answer', async () => {
  const student = await makeStudent({ tenantOrgId: '', standard: '', section: '' });
  const token = signToken(student);
  const attendance = await call('/api/v1/student-portal/attendance', token);
  assert.equal(attendance.status, 403);
  assert.equal(attendance.body.error, 'NO_SCHOOL');
});

test('a request without a token is refused', async () => {
  const res = await fetch(`${BASE_URL}/api/v1/student-portal/attendance`);
  assert.equal(res.status, 401);
});
