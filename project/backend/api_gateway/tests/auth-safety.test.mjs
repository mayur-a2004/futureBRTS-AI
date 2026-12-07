// Sign-in safety: nobody signs in by naming an email, a reset link never comes back in the answer,
// nobody makes themselves admin, operators in a request never reach MongoDB, the school students'
// list is for admins only, and the password rule holds everywhere a password is set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';

const require = createRequire(import.meta.url);
let server;
let User;
let bcrypt;

const makeUser = async (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: await bcrypt.hash('GoodPassword123', 4), role: 'STUDENT', status: 'active', provider: 'local', onboardingCompleted: true, ...o,
});

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  bcrypt = require('bcryptjs');
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('Google one-tap never signs in by an email in the body and makes no guest account', async () => {
  const admin = await makeUser({ role: 'admin' });
  const before = await User.countDocuments();
  const byEmail = await call('/api/auth/google-one-tap', null, { method: 'POST', body: { email: admin.email } });
  assert.notEqual(byEmail.status, 200);
  assert.equal(byEmail.body?.token, undefined);
  const empty = await call('/api/auth/google-one-tap', null, { method: 'POST', body: {} });
  assert.notEqual(empty.status, 200);
  assert.equal(empty.body?.token, undefined);
  // an unsigned credential that names the admin
  const fake = ['eyJhbGciOiJub25lIn0', Buffer.from(JSON.stringify({ email: admin.email })).toString('base64url'), 'x'].join('.');
  const forged = await call('/api/auth/google-one-tap', null, { method: 'POST', body: { credential: fake } });
  assert.notEqual(forged.status, 200);
  assert.equal(forged.body?.token, undefined);
  assert.equal(await User.countDocuments(), before);
});

test('forgot-password never returns the reset link', async () => {
  const u = await makeUser();
  const r = await call('/api/auth/forgot-password', null, { method: 'POST', body: { email: u.email } });
  assert.equal(r.status, 200);
  assert.equal(r.body.resetUrl, undefined);
  assert.doesNotMatch(JSON.stringify(r.body), /token=|reset-password\?/);
  const none = await call('/api/auth/forgot-password', null, { method: 'POST', body: { email: 'nobody@example.com' } });
  assert.deepEqual(none.body, r.body);
});

test('a person cannot make themselves admin from the profile form', async () => {
  const u = await makeUser();
  const r = await call('/api/auth/update-profile', signToken(u), { method: 'PUT', body: { role: 'admin' } });
  assert.equal(r.status, 403);
  assert.equal((await User.findById(u._id)).role, 'STUDENT');
  const ok = await call('/api/auth/update-profile', signToken(u), { method: 'PUT', body: { role: 'teacher' } });
  assert.equal(ok.status, 200);
  assert.equal((await User.findById(u._id)).role, 'TEACHER');
});

test('MongoDB operators in the body never match an account', async () => {
  await makeUser();
  const r = await call('/api/auth/login', null, { method: 'POST', body: { email: { $ne: null }, password: { $ne: null } } });
  assert.notEqual(r.status, 200);
  assert.equal(r.body?.token, undefined);
  const t = await call('/api/auth/teacher/login', null, { method: 'POST', body: { email: { $gt: '' }, password: 'x' } });
  assert.notEqual(t.status, 200);
});

test('the list of school students is for admins only', async () => {
  const anon = await call('/api/auth/erp/students', null);
  assert.equal(anon.status, 401);
  const student = await makeUser();
  const s = await call('/api/auth/erp/students', signToken(student));
  assert.equal(s.status, 403);
  const admin = await makeUser({ role: 'admin' });
  const a = await call('/api/auth/erp/students', signToken(admin));
  assert.equal(a.status, 200);
});

test('the password rule holds on sign-up and change; the current password is checked', async () => {
  const weak = await call('/api/auth/register', null, { method: 'POST', body: { firstName: 'A', lastName: 'B', email: 'weak@example.com', password: 'admin123' } });
  assert.equal(weak.status, 400);
  assert.equal(await User.countDocuments({ email: 'weak@example.com' }), 0);

  const u = await makeUser();
  const wrong = await call('/api/auth/change-password', signToken(u), { method: 'PUT', body: { currentPassword: 'NotMyPassword1', newPassword: 'AnotherGood123' } });
  assert.equal(wrong.status, 400);
  const short = await call('/api/auth/change-password', signToken(u), { method: 'PUT', body: { currentPassword: 'GoodPassword123', newPassword: 'abc123' } });
  assert.equal(short.status, 400);
  const ok = await call('/api/auth/change-password', signToken(u), { method: 'PUT', body: { currentPassword: 'GoodPassword123', newPassword: 'AnotherGood123' } });
  assert.equal(ok.status, 200);
  const login = await call('/api/auth/login', null, { method: 'POST', body: { email: u.email, password: 'AnotherGood123' } });
  assert.equal(login.status, 200);
});

test('a teacher signs in on the teacher login; the answer carries no password hash', async () => {
  const t = await makeUser({ role: 'TEACHER' });
  const r = await call('/api/auth/teacher/login', null, { method: 'POST', body: { email: t.email, password: 'GoodPassword123' } });
  assert.equal(r.status, 200);
  assert.ok(r.body.token);
  assert.equal(r.body.user.passwordHash, undefined);
});
