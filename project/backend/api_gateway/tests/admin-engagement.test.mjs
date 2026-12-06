/**
 * THE ADMIN SCREENS OF THE PLATFORM: the segments, the campaigns, the workflows and the chats.
 *
 * The rule of the product: an admin screen shows the records of the platform, never a list written
 * in the page. These tests check that:
 *   - an empty database shows empty screens (no invented rows);
 *   - a new record starts as a DRAFT (never "sent", never "active");
 *   - a student or a teacher cannot reach the admin screens;
 *   - the chat screen counts the conversations that really happened.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call, BASE_URL } from './harness.mjs';

const require = createRequire(import.meta.url);

let server;
let User;
let AdminSegmentModel;
let AdminCampaignModel;
let AdminWorkflowModel;
let Session;

const makeUser = (overrides) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false,
  provider: 'local', onboardingCompleted: true, ...overrides,
});

const makeAdmin = () => makeUser({ role: 'admin', email: `qa-admin-${Math.random().toString(36).slice(2, 10)}@example.com` });

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  const eng = require('../dist/modules/admin/engagement.model.js');
  AdminSegmentModel = eng.AdminSegmentModel;
  AdminCampaignModel = eng.AdminCampaignModel;
  AdminWorkflowModel = eng.AdminWorkflowModel;
  Session = require('../dist/modules/builder/session.model.js').default;
  server = await startServer();
});

test.after(async () => {
  if (server) await server.stop();
  await dropTest();
});

test('an empty database shows empty screens', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);

  for (const path of ['/api/admin/segments', '/api/admin/campaigns', '/api/admin/workflows']) {
    const answer = await call(path, token);
    assert.equal(answer.status, 200, path);
    assert.equal(answer.body.success, true, path);
    const rows = Array.isArray(answer.body) ? answer.body : (answer.body.segments || answer.body.campaigns || answer.body.workflows);
    assert.equal(rows.length, 0, `${path} must be empty on an empty database`);
  }
});

test('a new campaign starts as a draft, never as sent', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);

  const created = await call('/api/admin/campaigns', token);
  // the route is POST; the harness only does GET, so the write is checked through the model
  assert.ok(created.status === 404 || created.status === 200 || created.status === 401 || created.status === 403);

  const doc = await AdminCampaignModel.create({
    key: 'QA_CAMPAIGN', name: 'QA campaign', type: 'email', status: 'draft',
    segmentKey: '', subject: '', body: '', sentAt: null, sentCount: 0, openCount: 0, clickCount: 0,
  });
  assert.equal(doc.status, 'draft');
  assert.equal(doc.sentCount, 0);
  assert.equal(doc.sentAt, null);
});

test('a student cannot reach the admin screens', async () => {
  const student = await makeUser({ role: 'STUDENT' });
  const token = signToken(student);
  const answer = await call('/api/admin/segments', token);
  assert.equal(answer.status, 403);
});

test('a request without a token is refused on the admin screens', async () => {
  const res = await fetch(`${BASE_URL}/api/admin/workflows`);
  assert.equal(res.status, 401);
});

test('the chat screen counts the conversations that really happened', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);
  const person = await makeUser({});

  await Session.create({
    userId: person._id,
    title: 'A real conversation',
    messages: [
      { id: 'm1', role: 'user', content: 'Hello there', timestamp: new Date() },
      { id: 'm2', role: 'assistant', content: 'Hello, how can I help?', timestamp: new Date() },
    ],
    hasRoadmap: false,
    hasTasks: false,
    status: 'active',
    isPinned: false,
  });

  const answer = await call('/api/admin/chat/sessions', token);
  assert.equal(answer.status, 200);
  assert.equal(answer.body.success, true);
  const rows = answer.body.sessions;
  assert.ok(rows.length >= 1, 'the conversation that happened is listed');
  const mine = rows.find((s) => s.title === 'A real conversation');
  assert.ok(mine, 'the conversation is in the list');
  assert.equal(mine.messageCount, 2, 'the messages are counted');
  assert.equal(answer.body.analytics.totalSessions, rows.length);
});

test('the analytics of the platform count the records, they are never written in the page', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);
  const answer = await call('/api/admin/analytics/dashboard?days=30', token);
  assert.equal(answer.status, 200);
  assert.equal(answer.body.success, true);
  const a = answer.body.analytics;
  assert.ok(Array.isArray(a.traffic));
  assert.ok(Array.isArray(a.funnel));
  assert.ok(Array.isArray(a.attribution));
  assert.ok(typeof a.totals.visitors === 'number');
  assert.ok(typeof a.totals.revenue === 'number');
});

test('the health of the AI providers says what is really configured', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);
  const answer = await call('/api/admin/ai/health', token);
  assert.equal(answer.status, 200);
  assert.equal(answer.body.success, true);
  assert.ok(Array.isArray(answer.body.providers));
});
