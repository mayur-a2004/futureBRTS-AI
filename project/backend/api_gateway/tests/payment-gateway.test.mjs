/**
 * THE PAYMENT GATEWAY OF THE ADMIN PANEL (Razorpay, test mode and live mode).
 *
 * The rules of the product:
 *   - the keys of the gateway are sealed before they are stored and never sent back to the browser;
 *   - the mode (test or live) must match the key that was typed: a live key cannot be saved as a
 *     test key, so a real order is never made with the wrong keys;
 *   - a gateway without a key cannot be switched on;
 *   - only an admin may do this; a normal user gets nothing;
 *   - the check against Razorpay is a real call, so in a test it must answer "not configured"
 *     rather than pretend that a payment worked.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';

const require = createRequire(import.meta.url);

let server;
let User;
let PaymentGateway;

const makeUser = (overrides) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false,
  provider: 'local', onboardingCompleted: true, ...overrides,
});

const makeAdmin = () => makeUser({ role: 'admin', email: `qa-admin-${Math.random().toString(36).slice(2, 10)}@example.com` });

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  PaymentGateway = require('../dist/modules/economy/payment-gateway.model.js').default;
  server = await startServer();
});

test.after(async () => {
  if (server) await server.stop();
  await dropTest();
});

test('an empty gateway list shows no key and the test mode', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);

  const answer = await call('/api/admin/settings/payment-gateway', token);
  assert.equal(answer.status, 200);
  assert.equal(answer.body.success, true);

  const razorpay = answer.body.gateways.find((g) => g.provider === 'razorpay');
  assert.ok(razorpay, 'the razorpay gateway must be listed');
  assert.equal(razorpay.mode, 'test');
  assert.equal(razorpay.keys.apiKey, false, 'no key may be shown on an empty database');
  assert.equal(razorpay.config.apiKey, '', 'the key may never be sent back');
});

test('a normal user cannot reach the gateway settings', async () => {
  const user = await makeUser();
  const token = signToken(user);
  const answer = await call('/api/admin/settings/payment-gateway', token);
  assert.equal(answer.status, 403);
});

test('the keys are sealed and never come back to the browser', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);

  const saved = await call('/api/admin/settings/payment-gateway', token, {
    method: 'PUT',
    body: { provider: 'razorpay', mode: 'test', apiKey: 'rzp_test_1234', apiSecret: 'secretvalue' },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.success, true);
  assert.equal(saved.body.gateway.keys.apiKey, true, 'the key must be reported as saved');
  assert.equal(saved.body.gateway.config.apiKey, '••••1234', 'only the last four characters may be shown');

  // the database holds the sealed key, not the plain one
  const row = await PaymentGateway.findOne({ provider: 'razorpay' });
  assert.ok(String(row.config.apiKey).startsWith('p1:'), 'the key must be sealed in the database');
  assert.ok(!String(row.config.apiKey).includes('rzp_test_1234'), 'the plain key must not be in the database');
});

test('a live key cannot be saved while the mode says test', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);

  const answer = await call('/api/admin/settings/payment-gateway', token, {
    method: 'PUT',
    body: { provider: 'razorpay', mode: 'test', apiKey: 'rzp_live_ABCD', apiSecret: 'secretvalue' },
  });
  assert.equal(answer.status, 400);
  assert.equal(answer.body.code, 'MODE_MISMATCH');
});

test('a gateway without a key cannot be switched on', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);
  await PaymentGateway.findOneAndUpdate({ provider: 'razorpay' }, { $set: { config: { mode: 'test', apiKey: '', apiSecret: '' } } });

  const answer = await call('/api/admin/settings/payment-gateway', token, {
    method: 'PUT',
    body: { provider: 'razorpay', mode: 'test', isActive: true },
  });
  assert.equal(answer.status, 400);
  assert.equal(answer.body.code, 'NOT_CONFIGURED');
});

test('the connection check says "not configured" when there is no key', async () => {
  const admin = await makeAdmin();
  const token = signToken(admin);
  await PaymentGateway.findOneAndUpdate({ provider: 'razorpay' }, { $set: { config: { mode: 'test', apiKey: '', apiSecret: '' } } });

  const answer = await call('/api/admin/settings/payment-gateway/razorpay/test', token, { method: 'POST' });
  assert.equal(answer.status, 501);
  assert.equal(answer.body.code, 'NOT_CONFIGURED');
  assert.equal(answer.body.success, false);
});
