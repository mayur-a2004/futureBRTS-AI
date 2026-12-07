// The custom (uploaded material) exam papers belong to the person who made them. Found 2026-12-08:
// /api/exam/list, /:id/pdf and PUT /:id answered without a login, and the list gave every user's papers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call, BASE_URL } from './harness.mjs';

const require = createRequire(import.meta.url);
let server, User, ExamPaper, a, b, tokenA, tokenB, paperA, paperGu;

const mk = (o) => User.create({ firstName: o, lastName: 'Qa', email: `${o}-${Date.now()}@example.com`, passwordHash: 'x', role: 'user', status: 'active', provider: 'local', onboardingCompleted: true });
const paper = (creatorId, o = {}) => ExamPaper.create({
  subject: 'Science', board: 'CBSE', standard: '10', examScope: 'Chapter', marks: '20', difficulty: 'Mixed', creatorId,
  generatedPaper: { title: 'Test paper', sections: [{ sectionName: 'Section A', questions: [{ question: 'What is formed when magnesium burns?', options: ['Magnesium oxide', 'Water'], answer: 'Magnesium oxide', marks: 1 }] }] },
  ...o,
});

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  ExamPaper = require('../dist/models/exam_paper.model.js').default;
  a = await mk('owner'); b = await mk('other');
  tokenA = signToken(a); tokenB = signToken(b);
  paperA = await paper(a._id);
  paperGu = await paper(a._id, { generatedPaper: { title: 'વિજ્ઞાન', sections: [{ sectionName: 'વિભાગ A', questions: [{ question: 'મેગ્નેશિયમ બળે ત્યારે શું બને?', answer: 'મેગ્નેશિયમ ઑક્સાઇડ', marks: 1 }] }] } });
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('no login: nothing is answered', async () => {
  for (const [method, path] of [['GET', '/api/exam/list'], ['GET', `/api/exam/${paperA._id}/pdf`], ['PUT', `/api/exam/${paperA._id}`]]) {
    const r = await call(path, null, { method, ...(method === 'PUT' ? { body: { generatedPaper: { title: 'x' } } } : {}) });
    assert.equal(r.status, 401, `${method} ${path}`);
  }
});

test('each person sees, prints and edits only their own papers', async () => {
  const mine = await call('/api/exam/list', tokenA);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.data.exams.length, 2);
  const theirs = await call('/api/exam/list', tokenB);
  assert.equal(theirs.body.data.exams.length, 0, "another person's papers are not listed");

  assert.equal((await call(`/api/exam/${paperA._id}/pdf`, tokenB)).status, 404);
  const edit = await call(`/api/exam/${paperA._id}`, tokenB, { method: 'PUT', body: { generatedPaper: { title: 'changed by B' } } });
  assert.equal(edit.status, 404);
  assert.equal((await ExamPaper.findById(paperA._id).lean()).generatedPaper.title, 'Test paper', 'nothing was changed');
  assert.equal((await call('/api/exam/nothex/pdf', tokenA)).status, 400);

  const pdf = await fetch(`${BASE_URL}/api/exam/${paperA._id}/pdf?mode=question`, { headers: { Authorization: `Bearer ${tokenA}` } });
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get('content-type') || '', /application\/pdf/);
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.ok(!bytes.toString('latin1').includes('3 Hours'), 'no time is written that the paper does not have');
});

test('a paper in another script is not printed with a Latin-only font', async () => {
  const r = await call(`/api/exam/${paperGu._id}/pdf`, tokenA);
  assert.equal(r.status, 422);
  assert.equal(r.body.code, 'USE_BROWSER_PRINT');
});
