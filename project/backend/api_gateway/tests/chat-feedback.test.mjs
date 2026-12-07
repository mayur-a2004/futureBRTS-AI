// Ratings of chat answers: the server copies the question and the answer from the person's own
// stored chat (never from the browser), one rating per answer, and only an admin sees the 👎 list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';

const require = createRequire(import.meta.url);
let server;
let User;
let Session;
let MinervaChatMessage;
let Feedback;

const makeUser = (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false, provider: 'local', onboardingCompleted: true, ...o,
});

const builderChat = (userId) => Session.create({
  userId, title: 'qa chat', messages: [
    { id: 'u1', role: 'user', content: 'What is 17 x 23?' },
    { id: 'a1', role: 'assistant', content: '17 × 23 = 381\n\n||SUGGESTIONS_JSON|| ["x"]' },
  ],
});

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  Session = require('../dist/modules/builder/session.model.js').default;
  MinervaChatMessage = require('../dist/modules/minerva/models/minerva_chat_message.model.js').default;
  Feedback = require('../dist/modules/analytics/feedback.model.js').default;
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('a 👎 on a builder answer stores the real question and answer from the chat', async () => {
  const user = await makeUser();
  const chat = await builderChat(user._id);
  const token = signToken(user);
  const r = await call(`/api/builder/message/a1/feedback`, token, { method: 'POST', body: { type: 'down', sessionId: String(chat._id), reason: 'wrong maths' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const row = await Feedback.findById(r.body.feedback.id).lean();
  assert.equal(row.question, 'What is 17 x 23?');
  assert.equal(row.answer, '17 × 23 = 381', 'the suggestions line is not part of the answer');
  assert.equal(row.status, 'NEW');
  assert.equal(row.reason, 'wrong maths');
  // a second click replaces the first: one rating per answer
  await call(`/api/builder/message/a1/feedback`, token, { method: 'POST', body: { type: 'up', sessionId: String(chat._id) } });
  assert.equal(await Feedback.countDocuments({ userId: user._id, messageId: 'a1' }), 1);
});

test('nobody rates an answer that is not theirs; bad input is refused', async () => {
  const owner = await makeUser();
  const chat = await builderChat(owner._id);
  const other = signToken(await makeUser());
  assert.equal((await call(`/api/builder/message/a1/feedback`, other, { method: 'POST', body: { type: 'down', sessionId: String(chat._id) } })).status, 404);
  const mine = signToken(owner);
  assert.equal((await call(`/api/builder/message/a1/feedback`, mine, { method: 'POST', body: { type: 'meh', sessionId: String(chat._id) } })).status, 400);
  assert.equal((await call(`/api/builder/message/u1/feedback`, mine, { method: 'POST', body: { type: 'down', sessionId: String(chat._id) } })).status, 404, 'a user message is not an answer');
  assert.equal((await call(`/api/builder/message/zz/feedback`, mine, { method: 'POST', body: { type: 'down', sessionId: String(chat._id) } })).status, 404);
  assert.equal((await call(`/api/builder/message/a1/feedback`, null, { method: 'POST', body: { type: 'down', sessionId: String(chat._id) } })).status, 401);
});

test('a 👎 on a Minerva answer stores the question before it', async () => {
  const user = await makeUser();
  const chatId = new (require('mongoose').Types.ObjectId)();
  await MinervaChatMessage.create({ userId: user._id, role: 'student', content: 'Bharat ka rashtriya pashu kaun sa hai?', chat_session_id: chatId });
  await new Promise((r) => setTimeout(r, 15));
  const ans = await MinervaChatMessage.create({ userId: user._id, role: 'minerva', content: 'हाथी', chat_session_id: chatId });
  const r = await call(`/api/future-education/chat/message/${ans._id}/feedback`, signToken(user), { method: 'POST', body: { type: 'down' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const row = await Feedback.findById(r.body.feedback.id).lean();
  assert.equal(row.surface, 'minerva');
  assert.equal(row.question, 'Bharat ka rashtriya pashu kaun sa hai?');
  assert.equal(row.answer, 'हाथी');
});

test('only an admin sees the 👎 list and reviews it', async () => {
  const user = await makeUser();
  const chat = await builderChat(user._id);
  await call(`/api/builder/message/a1/feedback`, signToken(user), { method: 'POST', body: { type: 'down', sessionId: String(chat._id) } });
  assert.equal((await call('/api/admin/ai/feedback', signToken(user))).status, 403);

  const admin = signToken(await makeUser({ role: 'admin' }));
  const list = await call('/api/admin/ai/feedback?type=down&status=NEW', admin);
  assert.equal(list.status, 200);
  const row = list.body.items.find((i) => i.question === 'What is 17 x 23?');
  assert.ok(row, 'the 👎 is in the list');
  assert.ok(list.body.summary.downNew >= 1);

  assert.equal((await call(`/api/admin/ai/feedback/${row.id}`, admin, { method: 'POST', body: { status: 'DONE' } })).status, 400);
  assert.equal((await call('/api/admin/ai/feedback/0123456789abcdef01234567', admin, { method: 'POST', body: { status: 'REVIEWED' } })).status, 404);
  const ok = await call(`/api/admin/ai/feedback/${row.id}`, admin, { method: 'POST', body: { status: 'ADDED_TO_EVAL', note: '17 x 23 = 391' } });
  assert.equal(ok.status, 200);
  const ev = await call('/api/admin/ai/feedback-eval', admin);
  assert.ok(ev.body.questions.some((q) => q.q === 'What is 17 x 23?' && q.note === '17 x 23 = 391'));
});
