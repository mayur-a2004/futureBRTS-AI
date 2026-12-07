// Teacher workspace: a student reaches only their own records, a teacher only their own school's.
// Found in the role-by-role browser QA (item 8): a student could open other students' marks, a whole
// class's attendance and the answer key of a live exam, any login could make itself a teacher of a
// school it named, and a teacher could grade / delete / start another school's records by id.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';

const require = createRequire(import.meta.url);
let server, User, M;
const P = '/api/v1/teacher-workspace';

const mk = async (first, role, org, extra = {}) => User.create({ firstName: first, lastName: 'T', email: `${first.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`, passwordHash: 'x', role, status: 'active', provider: 'local', onboardingCompleted: true, tenantOrgId: org, ...extra });

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  M = require('../dist/modules/tenant/teacher_portal.model.js');
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('a student sees only their own homework marks, never by another id or a similar name', async () => {
  const a = await mk('Asha', 'user', 'school_a', { standard: '7', section: 'A' });
  const b = await mk('Ashan', 'user', 'school_a', { standard: '7', section: 'A' });
  for (const [st, org] of [[a, 'school_a'], [b, 'school_a']]) {
    await M.HomeworkSubmissionModel.create({ assignmentId: 'hw1', tenantOrgId: org, classId: '7-A', studentId: String(st._id), studentName: st.firstName, imageUrl: '/x.png', status: 'SUBMITTED' });
  }
  const r = await call(`${P}/student-homework-grades?studentId=${b._id}&studentName=Ash`, signToken(a));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.submissions.map(s => s.studentId), [String(a._id)], 'only their own row');
});

test("a student cannot read an assignment's submissions, a class's attendance or a classmate's audit", async () => {
  const s = await mk('Ravi', 'user', 'school_a');
  const t = signToken(s);
  assert.equal((await call(`${P}/submissions/hw1`, t)).status, 403);
  assert.equal((await call(`${P}/attendance-report?classId=7-A`, t)).status, 403);
  assert.equal((await call(`${P}/student-audit?studentId=x`, t)).status, 403);
});

test("a teacher sees only their own school's submissions", async () => {
  const tb = await mk('Tara', 'teacher', 'school_b');
  const r = await call(`${P}/submissions/hw1`, signToken(tb));
  assert.equal(r.status, 200);
  assert.equal(r.body.count, 0, 'school A rows are not shown to a school B teacher');
});

test('nobody can make themselves a teacher through the teacher workspace', async () => {
  const s = await mk('Mohan', 'user', '');
  const t = signToken(s);
  for (const p of ['/register', '/teacher/register', '/auth/register', '/auth/login']) {
    const r = await call(`${P}${p}`, t, { method: 'POST', body: { name: 'X', email: `x-${Date.now()}@example.com`, password: 'abcdefgh12', schoolName: 'Some Real School' } });
    assert.ok([404, 405].includes(r.status), `${p} answered ${r.status}`);
  }
  assert.equal((await call('/api/tenant/teacher/register', t, { method: 'POST', body: { schoolName: 'Some Real School' } })).status, 404);
  assert.equal((await call('/api/auth/teacher/register', t, { method: 'POST', body: { schoolName: 'Some Real School' } })).status, 404);
  const me = await User.findById(s._id).lean();
  assert.equal(me.role, 'user');
});

test("a teacher cannot grade, delete or start another school's records", async () => {
  const ta = await mk('Tanu', 'teacher', 'school_a');
  const tb = signToken(await mk('Tobi', 'teacher', 'school_b'));
  const sub = await M.HomeworkSubmissionModel.create({ assignmentId: 'hw2', tenantOrgId: 'school_a', classId: '7-A', studentId: 's1', studentName: 'S', imageUrl: '/x.png' });
  assert.equal(sub.status, 'SUBMITTED', 'a new submission is not GRADED');
  const g = await call(`${P}/update-submission-grade`, tb, { method: 'POST', body: { submissionId: String(sub._id), scoreObtained: 10 } });
  assert.equal(g.status, 404);
  const after = await M.HomeworkSubmissionModel.findById(sub._id).lean();
  assert.notEqual(after.scoreObtained, 10, 'not graded');
  assert.equal(after.status, 'SUBMITTED');

  const ev = await M.SchoolCalendarEventModel.create({ tenantOrgId: 'school_a', classId: 'ALL', title: 'Sports day', date: '2026-12-20' });
  assert.equal((await call(`${P}/calendar/event/${ev._id}`, tb, { method: 'DELETE' })).status, 404);
  assert.ok(await M.SchoolCalendarEventModel.findById(ev._id), 'still there');
  assert.equal((await call(`${P}/calendar/event/not-an-id`, tb, { method: 'DELETE' })).status, 400);

  const room = await M.LiveExamRoomModel.create({ roomCode: 'EXAM-HALL-123456', tenantOrgId: 'school_a', classId: '7-A', hostTeacherId: String(ta._id), hostTeacherName: 'Tanu', subject: 'Science', status: 'WAITING', questions: [{ questionId: 1, question: 'Q?', options: ['a', 'b'], correctAnswer: 'a', marks: 1 }], candidates: [] });
  assert.equal((await call(`${P}/live-rooms/start`, tb, { method: 'POST', body: { roomCode: room.roomCode } })).status, 404);
  assert.equal((await M.LiveExamRoomModel.findById(room._id).lean()).status, 'WAITING');

  // the host school's teacher sees the key; a student who joins does not, nor other students' rows
  const own = await call(`${P}/live-rooms/${room.roomCode}`, signToken(ta));
  assert.equal(own.body.room?.questions?.[0]?.correctAnswer, 'a', 'the host school sees its answer key');
  const stu = await mk('Kiran', 'user', 'school_a');
  const j = await call(`${P}/live-rooms/join`, signToken(stu), { method: 'POST', body: { roomCode: room.roomCode } });
  assert.equal(j.status, 200);
  assert.equal(j.body.room.questions[0].correctAnswer, undefined, 'no answer key for a student');
  await M.LiveExamRoomModel.updateOne({ _id: room._id }, { $push: { candidates: { studentId: 'someone-else', studentName: 'Other', answers: [] } } });
  const g2 = await call(`${P}/live-rooms/${room.roomCode}`, signToken(stu));
  assert.ok(g2.body.room.candidates.every(c => c.studentId === String(stu._id)), 'only their own row');
});

test('attendance: unmarked rows are not saved, and nothing is PRESENT by default', async () => {
  const ta = await mk('Tejas', 'teacher', 'school_a');
  const r = await call(`${P}/mark-attendance`, signToken(ta), { method: 'POST', body: { classId: '7-A', grade: '7', date: '2026-12-07', records: [{ studentId: 's1', studentName: 'One', status: 'NOT_MARKED' }, { studentId: 's2', studentName: 'Two', status: 'ABSENT' }, { studentId: 's3', studentName: 'Three' }] } });
  assert.equal(r.status, 200);
  const rows = await M.AttendanceRecordModel.find({ tenantOrgId: 'school_a', date: '2026-12-07' }).lean();
  assert.deepEqual(rows.map(x => [x.studentId, x.status]), [['s2', 'ABSENT']]);
});

test('a teacher live room works end to end: made, joined, a right answer counts', async () => {
  const t = await mk('Uma', 'teacher', 'school_c');
  const s = await mk('Neel', 'user', 'school_c');
  const made = await call(`${P}/live-rooms/create`, signToken(t), { method: 'POST', body: { classId: '8-A', subject: 'Science', questions: [{ questionId: 1, question: 'Water boils at?', options: ['100 °C', '50 °C'], correctAnswer: '100 °C', marks: 2 }] } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const code = made.body.room.roomCode;
  assert.equal((await call(`${P}/live-rooms/join`, signToken(s), { method: 'POST', body: { roomCode: code } })).status, 200);
  const ans = await call(`${P}/live-rooms/submit-answer`, signToken(s), { method: 'POST', body: { roomCode: code, answer: { qId: 1, text: '100 °C' } } });
  assert.equal(ans.status, 200);
  const mine = ans.body.room.candidates[0];
  assert.equal(mine.answers[0].isCorrect, true);
  assert.equal(mine.score, '2/2');
  assert.equal(ans.body.room.questions[0].correctAnswer, undefined, 'the student still gets no key');
});
