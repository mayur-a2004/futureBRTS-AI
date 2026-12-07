// The B2B tenant API is never open: the school screens need a BRTS admin login, the integration
// calls need the school's own keys (and the school comes from the keys, not the body). The list
// never carries the secret key hash, an unknown school is refused, and the features that are not
// built answer 501 instead of a made-up answer. Also: a project's details are changed only by its
// owner, and only the title and (before the build) the requirements.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call, BASE_URL } from './harness.mjs';

const require = createRequire(import.meta.url);
let server, User;

const makeUser = (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false, provider: 'local', onboardingCompleted: true, ...o,
});
const B = '/api/v1/tenant';

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('no tenant route answers without a login or the school keys', async () => {
  const open = [
    ['POST', '/register'], ['POST', '/test-webhook'], ['GET', '/all'], ['GET', '/list'], ['POST', '/update-wallet'],
    ['POST', '/update-features'], ['POST', '/update-profile'], ['GET', '/analytics'], ['GET', '/x/users'], ['DELETE', '/x'],
    ['POST', '/verify-token'], ['POST', '/grade-homework'], ['POST', '/ai-tutor-chat'], ['POST', '/generate-roadmap'],
    ['POST', '/push-assignment'], ['POST', '/quiz-battle'], ['GET', '/principal-dossier?studentId=1'], ['POST', '/sync-users'],
  ];
  for (const [method, path] of open) {
    const r = await call(`${B}${path}`, null, { method, body: method === 'GET' || method === 'DELETE' ? undefined : { tenantId: 'x', orgId: 'x' } });
    assert.equal(r.status, 401, `${method} ${path} without anything → ${r.status}`);
  }
  const user = signToken(await makeUser());
  for (const [method, path] of open.slice(0, 10)) {
    const r = await call(`${B}${path}`, user, { method, body: method === 'GET' || method === 'DELETE' ? undefined : { orgId: 'x' } });
    assert.equal(r.status, 403, `${method} ${path} as a plain user → ${r.status}`);
  }
});

test('admin registers a school; the keys work, a wrong key does not; the body cannot pick the school', async () => {
  const admin = signToken(await makeUser({ role: 'admin' }));
  const orgId = `sch_sec_${Date.now()}`;
  assert.equal((await call(`${B}/register`, admin, { method: 'POST', body: { orgId, orgName: '' } })).status, 400);
  const reg = await call(`${B}/register`, admin, { method: 'POST', body: { orgId, orgName: 'Test School', secretKey: 'chosen-by-caller', webhookUrl: 'https://example.invalid/hook' } });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  const { apiKey, secretKey } = reg.body.tenant;
  assert.notEqual(secretKey, 'chosen-by-caller', 'the server makes the secret key');
  assert.equal(reg.body.tenant.billing.walletBalanceINR, 0, 'no free credit is invented');
  assert.equal((await call(`${B}/register`, admin, { method: 'POST', body: { orgId, orgName: 'Again' } })).status, 409);

  const list = await call(`${B}/all`, admin);
  assert.equal(list.status, 200);
  const mine = list.body.tenants.find(t => t.orgId === orgId);
  assert.ok(mine);
  assert.equal(mine.secretKeyHash, undefined, 'the list never carries the secret key hash');
  assert.equal(mine.city, '', 'no city is filled in');

  const keyed = (extra = {}) => ({ 'X-Tenant-Org-ID': orgId, 'X-API-Key': apiKey, 'X-Secret-Key': secretKey, ...extra });
  const raw = (path, headers, body) => fetch(`${BASE_URL}${B}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body || {}) });

  assert.equal((await raw('/ai-tutor-chat', keyed({ 'X-Secret-Key': 'wrong' }))).status, 401);
  assert.equal((await raw('/ai-tutor-chat', keyed({ 'X-API-Key': 'wrong' }))).status, 401);
  const tutor = await raw('/ai-tutor-chat', keyed());
  assert.equal(tutor.status, 501, 'not built → 501, not a made-up answer');

  const sync = await raw('/sync-users', keyed(), { tenantId: 'another_school', users: [{ externalId: 'S1', name: 'A Student', role: 'STUDENT' }] });
  assert.equal(sync.status, 200);
  assert.equal((await sync.json()).tenantId, orgId, 'the school comes from the keys, not the body');
  const users = await call(`${B}/another_school/users`, admin);
  assert.equal(users.body.count, 0);
  assert.equal((await call(`${B}/${orgId}/users`, admin)).body.count, 1);

  // feature switched off → 403
  assert.equal((await call(`${B}/update-features`, admin, { method: 'POST', body: { orgId, featureFlags: { aiTutor: false } } })).status, 200);
  assert.equal((await raw('/ai-tutor-chat', keyed())).status, 403);
  assert.equal((await call(`${B}/update-features`, admin, { method: 'POST', body: { orgId: 'no_such_school', featureFlags: { aiTutor: true } } })).status, 404, 'an unknown school is not created');

  const an = await call(`${B}/analytics?orgId=no_such_school`, admin);
  assert.equal(an.body.analytics.totalHits, 0, 'no invented hits');
  assert.deepEqual(an.body.analytics.featureBreakdown, []);

  assert.equal((await call(`${B}/${orgId}`, admin, { method: 'DELETE' })).status, 200);
  assert.equal((await call(`${B}/${orgId}`, admin, { method: 'DELETE' })).status, 404, 'deleting again finds nothing');
});

test('a project: only its owner changes the title; the requirements only before the build', async () => {
  const CollageProject = require('../dist/modules/collage_project/collage_project.model.js').default;
  const owner = await makeUser();
  const other = signToken(await makeUser());
  const tok = signToken(owner);
  const p = await CollageProject.create({ userId: owner._id, title: 'My app', category: 'GRADUATION', field: 'CS', requirements: 'A todo app', status: 'DRAFT' });
  const P = `/api/collage-project/${p._id}/details`;

  assert.equal((await call(P, other, { method: 'PATCH', body: { title: 'x' } })).status, 404);
  assert.equal((await call('/api/collage-project/bad/details', tok, { method: 'PATCH', body: { title: 'x' } })).status, 400);
  assert.equal((await call(P, tok, { method: 'PATCH', body: { status: 'COMPLETED' } })).status, 400, 'status is not changeable');
  const ok = await call(P, tok, { method: 'PATCH', body: { title: 'Renamed', requirements: 'A todo app with login', status: 'COMPLETED' } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const saved = await CollageProject.findById(p._id).lean();
  assert.deepEqual([saved.title, saved.requirements, saved.status], ['Renamed', 'A todo app with login', 'DRAFT']);

  await CollageProject.updateOne({ _id: p._id }, { $set: { status: 'BUILDING_CODE' } });
  assert.equal((await call(P, tok, { method: 'PATCH', body: { requirements: 'changed' } })).status, 409);
  assert.equal((await call(P, tok, { method: 'PATCH', body: { title: 'Still ok' } })).status, 200);
  assert.equal((await call('/api/collage-project/' + p._id + '/update-status', tok, { method: 'PATCH', body: { status: 'COMPLETED' } })).status, 404, 'the old open status route is gone');
});
