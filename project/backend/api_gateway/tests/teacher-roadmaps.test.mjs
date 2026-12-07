// A teacher's roadmaps are kept in the database of the teacher's school. Only the teacher who made a
// roadmap changes it; the students of the same school see it once it is published; another school
// sees nothing. Fields are checked and only the allowed ones are kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';

const require = createRequire(import.meta.url);
let server, User;

const makeUser = (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false, provider: 'local', onboardingCompleted: true, ...o,
});

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('a roadmap: made by a teacher, saved, published to the students of the same school only', async () => {
  const school = `school_rm_${Date.now()}`;
  const t1 = signToken(await makeUser({ role: 'teacher', tenantOrgId: school, firstName: 'Asha' }));
  const t2 = signToken(await makeUser({ role: 'teacher', tenantOrgId: school }));
  const st = signToken(await makeUser({ tenantOrgId: school }));
  const other = signToken(await makeUser({ tenantOrgId: `${school}_x` }));
  const noSchool = signToken(await makeUser());
  const B = '/api/v1/teacher-workspace';

  assert.equal((await call(`${B}/roadmaps`, st, { method: 'POST', body: { title: 'x' } })).status, 403, 'a student cannot make one');
  assert.equal((await call(`${B}/roadmaps`, t1, { method: 'POST', body: { title: '' } })).status, 400);
  assert.equal((await call(`${B}/roadmaps`, t1, { method: 'POST', body: { title: 'x', chapters: [{ title: '' }] } })).status, 400);

  const made = await call(`${B}/roadmaps`, t1, { method: 'POST', body: {
    title: 'Class 10 Science', standard: 'Class 10', board: 'NCERT', subject: 'Science', status: 'PUBLISHED', tenantOrgId: 'someone_else',
    chapters: [{ title: '6. Control and Coordination', subtopics: ['Reflex action'], pdfUrl: 'javascript:alert(1)', status: 'DONE', extra: 'x' }],
  } });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const rm = made.body.roadmap;
  assert.equal(rm.status, 'DRAFT', 'a new roadmap starts as a draft');
  assert.equal(rm.tenantOrgId, school, 'the school comes from the login, not the body');
  assert.deepEqual([rm.chapters[0].pdfUrl, rm.chapters[0].status, rm.chapters[0].extra], ['', 'PENDING', undefined]);

  assert.equal((await call(`${B}/roadmaps/published`, st)).body.roadmaps.length, 0, 'a draft is not shown to students');
  assert.equal((await call(`${B}/roadmaps/${rm._id}`, t2, { method: 'PUT', body: { status: 'PUBLISHED' } })).status, 404, "another teacher's roadmap");
  assert.equal((await call(`${B}/roadmaps/${rm._id}`, t1, { method: 'PUT', body: { status: 'LIVE' } })).status, 400);
  assert.equal((await call(`${B}/roadmaps/bad-id`, t1, { method: 'PUT', body: { status: 'DRAFT' } })).status, 400);

  const edited = await call(`${B}/roadmaps/${rm._id}`, t1, { method: 'PUT', body: { chapters: [{ title: '6. Control and Coordination', status: 'IN_PROGRESS' }, { title: '7. How do Organisms Reproduce?' }] } });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.roadmap.chapters.length, 2);
  assert.equal((await call(`${B}/roadmaps/${rm._id}`, t1, { method: 'PUT', body: { status: 'PUBLISHED' } })).status, 200);

  const seen = await call(`${B}/roadmaps/published`, st);
  assert.equal(seen.status, 200);
  assert.equal(seen.body.roadmaps.length, 1);
  assert.deepEqual(seen.body.roadmaps[0].chapters.map(c => c.status), ['IN_PROGRESS', 'PENDING']);
  assert.equal((await call(`${B}/roadmaps/published`, other)).body.roadmaps.length, 0, 'another school sees nothing');
  const none = await call(`${B}/roadmaps/published`, noSchool);
  assert.equal(none.body.roadmaps.length, 0);
  assert.match(none.body.message, /not linked to a school/);
  assert.equal((await call(`${B}/roadmaps`, t2)).body.roadmaps.length, 0, "a teacher's own list holds only their roadmaps");

  assert.equal((await call(`${B}/roadmaps/${rm._id}`, t2, { method: 'DELETE' })).status, 404);
  assert.equal((await call(`${B}/roadmaps/${rm._id}`, t1, { method: 'DELETE' })).status, 200);
  assert.equal((await call(`${B}/roadmaps/${rm._id}`, t1, { method: 'DELETE' })).status, 404, 'deleting again finds nothing');
  assert.equal((await call(`${B}/roadmaps/published`, st)).body.roadmaps.length, 0);
});

test('the student digest counts the published roadmap; nothing invented when there is none', async () => {
  const school = `school_dg_${Date.now()}`;
  const t = signToken(await makeUser({ role: 'teacher', tenantOrgId: school }));
  const st = signToken(await makeUser({ tenantOrgId: school }));
  const empty = await call('/api/future-education/student-digest', st);
  assert.equal(empty.status, 200);
  assert.equal(empty.body.digest.activeRoadmap, null);
  assert.deepEqual(empty.body.digest.upcomingExams, []);

  const made = await call('/api/v1/teacher-workspace/roadmaps', t, { method: 'POST', body: { title: 'Science', chapters: [
    { title: 'A', status: 'COMPLETED' }, { title: 'B', status: 'IN_PROGRESS' }, { title: 'C' }, { title: 'D' },
  ] } });
  await call(`/api/v1/teacher-workspace/roadmaps/${made.body.roadmap._id}`, t, { method: 'PUT', body: { status: 'PUBLISHED' } });
  const d = await call('/api/future-education/student-digest', st);
  assert.deepEqual(d.body.digest.activeRoadmap, { title: 'Science', progressPercent: 25, nextTopic: 'B' });
});
