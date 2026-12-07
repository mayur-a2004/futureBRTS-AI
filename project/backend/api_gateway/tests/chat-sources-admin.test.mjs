// The admin panel's live web search sources: what the chat really uses, keys never sent back,
// addresses checked, and only an admin may see or change them. No outside service is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';

const require = createRequire(import.meta.url);
let server;
let User;

const makeUser = (o) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false, provider: 'local', onboardingCompleted: true, ...o,
});

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('nothing connected: basic search, nothing invented', async () => {
  const token = signToken(await makeUser({ role: 'admin' }));
  const r = await call('/api/admin/ai/sources', token);
  assert.equal(r.status, 200);
  assert.equal(r.body.webSearch, 'basic');
  for (const s of r.body.sources) { assert.equal(s.connected, false); assert.equal(s.source, 'none'); assert.equal(s.shown, ''); }
});

test('a SearXNG address is checked, saved and used', async () => {
  const token = signToken(await makeUser({ role: 'admin' }));
  for (const bad of ['javascript:alert(1)', 'ftp://x.org', 'https://user:pw@x.org', 'not a url']) {
    const r = await call('/api/admin/settings', token, { method: 'POST', body: { key: 'SEARXNG_URL', value: bad } });
    assert.equal(r.status, 400, bad);
  }
  const ok = await call('/api/admin/settings', token, { method: 'POST', body: { key: 'SEARXNG_URL', value: 'https://search.example.org/' } });
  assert.equal(ok.status, 200);
  const r = await call('/api/admin/ai/sources', token);
  const sx = r.body.sources.find((s) => s.name === 'SEARXNG_URL');
  assert.equal(sx.source, 'admin');
  assert.equal(sx.shown, 'https://search.example.org');
  assert.equal(r.body.webSearch, 'searxng');
  // removed again: back to basic
  await call('/api/admin/settings', token, { method: 'POST', body: { key: 'SEARXNG_URL', value: '' } });
  assert.equal((await call('/api/admin/ai/sources', token)).body.webSearch, 'basic');
});

test('a search key is sealed and only its last 4 characters are shown', async (t) => {
  const token = signToken(await makeUser({ role: 'admin' }));
  const before = await call('/api/admin/ai/sources', token);
  if (!before.body.canSaveKeys) return t.skip('the server has no sealing key in this run');
  const save = await call('/api/admin/settings', token, { method: 'POST', body: { key: 'BRAVE_SEARCH_API_KEY', value: 'qa-not-a-real-key-7Q2Z' } });
  assert.equal(save.status, 200);
  const r = await call('/api/admin/ai/sources', token);
  const b = r.body.sources.find((s) => s.name === 'BRAVE_SEARCH_API_KEY');
  assert.equal(b.source, 'admin');
  assert.equal(b.shown, '…7Q2Z');
  assert.doesNotMatch(JSON.stringify(r.body), /qa-not-a-real-key/);
  const raw = await require('mongoose').connection.collection('systemsettings').findOne({ key: 'BRAVE_SEARCH_API_KEY' });
  assert.doesNotMatch(String(raw.value), /qa-not-a-real-key/, 'the key is sealed in the database');
  await call('/api/admin/settings', token, { method: 'POST', body: { key: 'BRAVE_SEARCH_API_KEY', value: '' } });
});

test('only an admin may see or test the sources; an unknown source is refused', async () => {
  const user = signToken(await makeUser({}));
  assert.equal((await call('/api/admin/ai/sources', user)).status, 403);
  assert.equal((await call('/api/admin/ai/sources/test', user, { method: 'POST', body: { name: 'SEARXNG_URL' } })).status, 403);
  const admin = signToken(await makeUser({ role: 'admin' }));
  assert.equal((await call('/api/admin/ai/sources/test', admin, { method: 'POST', body: { name: 'OTHER' } })).status, 400);
  const none = await call('/api/admin/ai/sources/test', admin, { method: 'POST', body: { name: 'SEARXNG_URL' } });
  assert.equal(none.body.ok, false, 'nothing saved: the test says so instead of calling anything');
});
