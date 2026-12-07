// The result of a Minerva exam: an MCQ is marked by its key, a written answer gets the AI's
// suggestion ("AI ka andaaza, teacher jaanchega") or, with no AI, is NOT_GRADED (0, never a made-up
// 70 %). A teacher of the student's own school sets the marks; the totals are worked out again and
// the student sees them. Another school's teacher gets 404, nobody marks their own exam, an MCQ is
// never changed by hand. No provider is called (the AI is off in the test server).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';

const require = createRequire(import.meta.url);
let server, User, MinervaExam, er, Session, Node;

const makeUser = (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false, provider: 'local', onboardingCompleted: true, ...o,
});

const QUESTIONS = [
  { section: 'A', question_number: 1, type: 'mcq', question: 'What do plants make food with?', options: ['Light', 'Sound', 'Heat', 'Wind'], marks: 1, topic: 'Photosynthesis', difficulty: 'easy', expected_answer: 'Light' },
  { section: 'B', question_number: 2, type: 'short', question: 'What is chlorophyll?', marks: 3, topic: 'Leaves', difficulty: 'medium', expected_answer: 'The green pigment that absorbs light.' },
  { section: 'C', question_number: 3, type: 'long', question: 'Explain photosynthesis.', marks: 6, topic: 'Photosynthesis', difficulty: 'hard', expected_answer: 'Carbon dioxide and water become carbohydrate using light; oxygen is given out.' },
];
const makeExam = (userId) => MinervaExam.create({
  session_id: new mongoose.Types.ObjectId(), userId, title: 'Life Processes test', subject: 'Science', total_marks: 10, questions: QUESTIONS,
});

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  MinervaExam = require('../dist/modules/minerva/models/minerva_exam.model.js').default;
  er = require('../dist/modules/minerva/examResult.js');
  Session = require('../dist/modules/minerva/models/minerva_study_session.model.js').default;
  Node = require('../dist/modules/minerva/models/minerva_knowledge_node.model.js').default;
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('totals: penalty, grade bands, pending review; no AI → NOT_GRADED with 0', async () => {
  const a = (n, m, total, src) => ({ question_number: n, student_answer: 'x', obtained_marks: m, total_marks: total, feedback: '', correction: '', marks_source: src });
  const t = er.totalsOf([a(1, 1, 1, 'KEY'), a(2, 3, 3, 'TEACHER'), a(3, 5, 6, 'AI_ESTIMATE')], 10, 0);
  assert.deepEqual([t.final, t.percentage, t.grade, t.pendingReview, t.reviewStatus], [9, 90, 'A+', 1, 'AI_ESTIMATE_PENDING_TEACHER']);
  const t2 = er.totalsOf([a(1, 1, 1, 'KEY'), a(2, 3, 3, 'TEACHER'), a(3, 6, 6, 'TEACHER')], 10, 2);
  assert.deepEqual([t2.raw, t2.penalty, t2.final, t2.reviewStatus], [10, 2, 8, 'FINAL'], '2 tab switches: 15 % off');

  const noAi = async () => { throw new Error('no provider'); };
  const graded = await er.gradeAnswers({ questions: QUESTIONS }, { 1: 'Light', 2: 'A green pigment in leaves', 3: '' }, 'English', noAi);
  assert.deepEqual(graded.map(g => [g.marks_source, g.obtained_marks]), [['KEY', 1], ['NOT_GRADED', 0], ['KEY', 0]]);

  const ai = async () => ({ text: JSON.stringify({ grades: { 2: { obtained_marks: 9, feedback: 'ok', correction: '' } } }) });
  const g2 = await er.gradeAnswers({ questions: QUESTIONS }, { 1: 'b', 2: 'A green pigment' }, 'English', ai);
  assert.equal(g2[0].obtained_marks, 0, 'option b is Sound: wrong');
  assert.deepEqual([g2[1].marks_source, g2[1].obtained_marks], ['AI_ESTIMATE', 3], 'the AI cannot give more than the question carries');
  assert.equal(er.AI_ESTIMATE_LABEL, 'AI ka andaaza, teacher jaanchega');
});

test('exam → result → teacher of the same school checks → the student sees the new result', async () => {
  const school = `school_${Date.now()}`;
  const student = await makeUser({ tenantOrgId: school });
  const teacher = await makeUser({ tenantOrgId: school, role: 'teacher' });
  const otherTeacher = await makeUser({ tenantOrgId: `${school}_other`, role: 'teacher' });
  const plainUser = await makeUser({ tenantOrgId: school });
  const exam = await makeExam(student._id);
  const st = signToken(student), tt = signToken(teacher), ot = signToken(otherTeacher), pt = signToken(plainUser);

  const sub = await call(`/api/future-education/exam/${exam._id}/submit`, st, { method: 'POST', body: { answers: { 1: 'Light', 2: 'The green colour of leaves that takes in light', 3: 'Plants use light to make food from carbon dioxide and water.' } } });
  assert.equal(sub.status, 200, JSON.stringify(sub.body));
  let saved = await MinervaExam.findById(exam._id).lean();
  assert.deepEqual(saved.student_answers.map(a => a.marks_source), ['KEY', 'NOT_GRADED', 'NOT_GRADED'], 'no AI in the test: nothing made up');
  assert.deepEqual([saved.total_obtained, saved.review_status, saved.status], [1, 'AI_ESTIMATE_PENDING_TEACHER', 'submitted']);

  // who may check
  assert.equal((await call('/api/future-education/exam-review', pt)).status, 403, 'not a teacher');
  const otherList = await call('/api/future-education/exam-review', ot);
  assert.equal(otherList.status, 200);
  assert.equal(otherList.body.data.length, 0, "another school's teacher sees none of these exams");
  assert.equal((await call(`/api/future-education/exam-review/${exam._id}`, ot)).status, 404);
  assert.equal((await call(`/api/future-education/exam-review/${exam._id}/marks`, ot, { method: 'POST', body: { question_number: 2, marks: 3 } })).status, 404);
  assert.equal((await call('/api/future-education/exam-review/not-an-id', tt)).status, 400);

  const list = await call('/api/future-education/exam-review', tt);
  assert.equal(list.status, 200);
  const row = list.body.data.find(r => r.id === String(exam._id));
  assert.ok(row, 'the teacher sees the exam of a student of the same school');
  assert.equal(row.pending, 2);

  // checks: MCQ, range, unknown question
  assert.equal((await call(`/api/future-education/exam-review/${exam._id}/marks`, tt, { method: 'POST', body: { question_number: 1, marks: 0 } })).status, 400, 'an MCQ keeps its key');
  assert.equal((await call(`/api/future-education/exam-review/${exam._id}/marks`, tt, { method: 'POST', body: { question_number: 2, marks: 4 } })).status, 400, 'more than the question carries');
  assert.equal((await call(`/api/future-education/exam-review/${exam._id}/marks`, tt, { method: 'POST', body: { question_number: 9, marks: 1 } })).status, 400);

  const m2 = await call(`/api/future-education/exam-review/${exam._id}/marks`, tt, { method: 'POST', body: { question_number: 2, marks: 2, note: 'Say where it is found.' } });
  assert.equal(m2.status, 200, JSON.stringify(m2.body));
  assert.equal(m2.body.data.totals.reviewStatus, 'AI_ESTIMATE_PENDING_TEACHER', 'one answer still waits');
  const m3 = await call(`/api/future-education/exam-review/${exam._id}/marks`, tt, { method: 'POST', body: { question_number: 3, marks: 5 } });
  assert.equal(m3.status, 200);

  // the student's own view of the exam
  saved = await MinervaExam.findById(exam._id).lean();
  assert.deepEqual([saved.total_obtained, saved.percentage, saved.grade, saved.review_status, saved.status], [8, 80, 'A', 'FINAL', 'submitted']);
  assert.equal(saved.student_answers[1].marks_source, 'TEACHER');
  assert.equal(saved.student_answers[1].teacher_note, 'Say where it is found.');
  assert.match(saved.ai_report, /checked by the teacher/);

  // an appeal sends the answer back to the teacher; the marks do not change by themselves
  const appeal = await call(`/api/future-education/exam/${exam._id}/appeal`, st, { method: 'POST', body: { question_number: 3, student_reason: 'I wrote about oxygen too.' } });
  assert.equal(appeal.status, 200, JSON.stringify(appeal.body));
  assert.equal(appeal.body.appeal.status, 'PENDING_TEACHER');
  saved = await MinervaExam.findById(exam._id).lean();
  assert.deepEqual([saved.total_obtained, saved.review_status], [8, 'AI_ESTIMATE_PENDING_TEACHER']);
  assert.equal((await call(`/api/future-education/exam/${exam._id}/appeal`, st, { method: 'POST', body: { question_number: 1, student_reason: 'x' } })).status, 400, 'an MCQ has no appeal');
  const m4 = await call(`/api/future-education/exam-review/${exam._id}/marks`, tt, { method: 'POST', body: { question_number: 3, marks: 6 } });
  assert.equal(m4.status, 200);
  saved = await MinervaExam.findById(exam._id).lean();
  assert.deepEqual([saved.total_obtained, saved.review_status, saved.appeals[0].status], [9, 'FINAL', 'REVIEWED']);

  // a second submit does not grade it again
  const again = await call(`/api/future-education/exam/${exam._id}/submit`, st, { method: 'POST', body: { answers: {} } });
  assert.equal(again.status, 200);
  assert.equal((await MinervaExam.findById(exam._id).lean()).total_obtained, 9);
});

test('a teacher never changes the marks of their own exam; a student with no school gets NO_TEACHER_LINKED', async () => {
  const school = `school_own_${Date.now()}`;
  const teacher = await makeUser({ tenantOrgId: school, role: 'teacher' });
  const own = await makeExam(teacher._id);
  await call(`/api/future-education/exam/${own._id}/submit`, signToken(teacher), { method: 'POST', body: { answers: { 2: 'something' } } });
  assert.equal((await call(`/api/future-education/exam-review/${own._id}/marks`, signToken(teacher), { method: 'POST', body: { question_number: 2, marks: 3 } })).status, 403);

  const loner = await makeUser();
  const ex = await makeExam(loner._id);
  await call(`/api/future-education/exam/${ex._id}/submit`, signToken(loner), { method: 'POST', body: { answers: { 2: 'something' } } });
  const ap = await call(`/api/future-education/exam/${ex._id}/appeal`, signToken(loner), { method: 'POST', body: { question_number: 2, student_reason: 'please check' } });
  assert.equal(ap.status, 200);
  assert.equal(ap.body.appeal.status, 'NO_TEACHER_LINKED');
});

test('a practice exam is written from the book: no book → NO_TEXTBOOK; no answer key before submit', async () => {
  const student = await makeUser();
  const st = signToken(student);
  const session = await Session.create({ userId: student._id, title: 'Light', subject: 'Science', board: 'gseb', grade_level: 'class_8' });
  await Node.create({ session_id: session._id, userId: student._id, title: 'Reflection', status: 'DONE' });
  const gen = await call('/api/future-education/exam/generate', st, { method: 'POST', body: { session_id: String(session._id) } });
  assert.equal(gen.status, 422, JSON.stringify(gen.body));
  assert.equal(gen.body.code, 'NO_TEXTBOOK');
  assert.equal(await MinervaExam.countDocuments({ userId: student._id }), 0, 'no exam is saved');

  const exam = await makeExam(student._id);
  const open = await call(`/api/future-education/exam/${exam._id}`, st);
  assert.equal(open.status, 200);
  assert.ok(open.body.exam.questions.every(q => q.expected_answer === undefined), 'no answer key before submit');
  await call(`/api/future-education/exam/${exam._id}/submit`, st, { method: 'POST', body: { answers: { 1: 'Light' } } });
  const after = await call(`/api/future-education/exam/${exam._id}`, st);
  assert.equal(after.body.exam.questions[0].expected_answer, 'Light', 'the key is shown with the result');
  assert.equal((await call(`/api/future-education/exam/${exam._id}`, signToken(await makeUser()))).status, 404, "another student's exam");
});

test('the live group exam history answers (it was never mounted: 404)', async () => {
  const r = await call('/api/future-education/live-exam/history', signToken(await makeUser()));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.rooms, []);
  assert.equal((await call('/api/future-education/live-exam/history', '')).status, 401);
});
