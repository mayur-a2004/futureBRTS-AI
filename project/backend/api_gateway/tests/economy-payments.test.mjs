// Payments and free tokens: only a payment the provider has really confirmed gives a plan.
// Found in the role-by-role QA (item 8): a UPI "payment" was accepted for any "fb_txn_…" text the
// browser sent, the plan came from the request body (pay for a day, ask for a year), one payment
// id could be used again and again, and every call of reward-ad added 50 tokens.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call, TEST_PAYMENT_KEY } from './harness.mjs';

const require = createRequire(import.meta.url);
let server, User, Order, Gateway, Plan;
const E = '/api/economy';
const RZP_SECRET = crypto.randomBytes(16).toString('hex');

const mk = async (first) => User.create({ firstName: first, lastName: 'P', email: `${first.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`, passwordHash: 'x', role: 'user', status: 'active', provider: 'local', onboardingCompleted: true, tokenBalance: 100 });
const sign = (orderId, paymentId) => crypto.createHmac('sha256', RZP_SECRET).update(`${orderId}|${paymentId}`).digest('hex');

test.before(async () => {
  process.env.PAYMENT_ENC_KEY = TEST_PAYMENT_KEY;
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  Order = require('../dist/modules/economy/payment-order.model.js').default;
  Gateway = require('../dist/modules/economy/payment-gateway.model.js').default;
  Plan = require('../dist/modules/economy/pricing-plan.model.js').default;
  const { sealSecret } = require('../dist/modules/economy/paymentSecrets.js');
  await Gateway.create({ provider: 'razorpay', name: 'Razorpay', isActive: true, metadata: { label: 'Razorpay' }, config: { apiKey: sealSecret('rzp_test_key'), apiSecret: sealSecret(RZP_SECRET) } });
  await Gateway.create({ provider: 'phonepe', name: 'PhonePe', isActive: true, metadata: { label: 'UPI' }, config: { upiId: '' } });
  await Plan.create({ tier: 'day', name: 'Day', duration: '1 Day', price: 49, tokens: 2000, features: [], order: 1 });
  await Plan.create({ tier: 'yearly', name: 'Year', duration: '1 Year', price: 8999, tokens: 1500000, features: [], order: 2 });
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('a UPI payment cannot be confirmed by the payer: 501, no plan, no tokens', async () => {
  const u = await mk('Upi');
  const t = signToken(u);
  const c = await call(`${E}/checkout`, t, { method: 'POST', body: { tier: 'yearly', gatewayProvider: 'phonepe' } });
  assert.equal(c.status, 501);
  const v = await call(`${E}/verify`, t, { method: 'POST', body: { provider: 'phonepe', paymentId: 'fb_txn_123456', tier: 'yearly' } });
  assert.equal(v.status, 501);
  const me = await User.findById(u._id).lean();
  assert.equal(me.isPremium, false);
  assert.equal(me.tokenBalance, 100);
});

test('watching a "sponsor video" gives nothing (no ad network is connected)', async () => {
  const u = await mk('Ad');
  for (let i = 0; i < 3; i++) assert.equal((await call(`${E}/reward-ad`, signToken(u), { method: 'POST' })).status, 501);
  assert.equal((await User.findById(u._id).lean()).tokenBalance, 100);
});

test('a payment without a checkout of the same person is refused', async () => {
  const a = await mk('Ann');
  const b = await mk('Ben');
  await Order.create({ userId: a._id, provider: 'razorpay', orderRef: 'order_A1', tier: 'day', amount: 49 });
  const r = await call(`${E}/verify`, signToken(b), { method: 'POST', body: { provider: 'razorpay', orderId: 'order_A1', paymentId: 'pay_1', signature: sign('order_A1', 'pay_1') } });
  assert.equal(r.status, 404, "B cannot use A's order");
  const none = await call(`${E}/verify`, signToken(b), { method: 'POST', body: { provider: 'razorpay', orderId: 'order_nobody', paymentId: 'pay_2', signature: sign('order_nobody', 'pay_2') } });
  assert.equal(none.status, 404);
  assert.equal((await User.findById(b._id).lean()).isPremium, false);
});

test('the plan comes from the checkout, a wrong signature is refused, and a payment counts once', async () => {
  const u = await mk('Cara');
  const t = signToken(u);
  await Order.create({ userId: u._id, provider: 'razorpay', orderRef: 'order_C1', tier: 'day', amount: 49 });

  const forged = await call(`${E}/verify`, t, { method: 'POST', body: { provider: 'razorpay', orderId: 'order_C1', paymentId: 'pay_C1', signature: 'f'.repeat(64), tier: 'yearly' } });
  assert.equal(forged.status, 400);
  assert.equal((await User.findById(u._id).lean()).isPremium, false);

  const ok = await call(`${E}/verify`, t, { method: 'POST', body: { provider: 'razorpay', orderId: 'order_C1', paymentId: 'pay_C1', signature: sign('order_C1', 'pay_C1'), tier: 'yearly' } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const me = await User.findById(u._id).lean();
  assert.equal(me.subscriptionTier, 'day', 'the day plan that was paid for, not the year in the request');
  assert.equal(me.tokenBalance, 100 + 2000);
  assert.equal((await Order.findOne({ orderRef: 'order_C1' }).lean()).status, 'PAID');

  const again = await call(`${E}/verify`, t, { method: 'POST', body: { provider: 'razorpay', orderId: 'order_C1', paymentId: 'pay_C1', signature: sign('order_C1', 'pay_C1') } });
  assert.equal(again.status, 409);
  assert.equal((await User.findById(u._id).lean()).tokenBalance, 2100, 'not given twice');
});

test('a visitor sees the plans without logging in, and no wallet', async () => {
  const r = await call(`${E}/plans`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.activePlans.map(p => p.tier), ['day', 'yearly']);
  assert.equal(r.body.wallet, undefined);
  assert.ok(r.body.activeGateways.every(g => !g.config), 'no gateway settings to a visitor');
});
