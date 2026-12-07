// The lead finder API: a search needs a place, a category or words and the person's agreement; it runs
// on open data (a local stub of OpenStreetMap here), keeps each value's source, belongs only to its
// owner, has a daily limit, downloads as Excel and is deleted for real.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call, BASE_URL } from './harness.mjs';

const require = createRequire(import.meta.url);
let server;
let stub;
let User;

const makeUser = (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', provider: 'local', onboardingCompleted: true, ...o,
});

const waitDone = async (token, id) => {
  for (let i = 0; i < 60; i++) {
    const r = await call(`/api/leads/searches/${id}`, token);
    if (['DONE', 'FAILED'].includes(r.body?.data?.search?.status)) return r.body.data;
    await new Promise(res => setTimeout(res, 250));
  }
  throw new Error('the search did not finish');
};

test.before(async () => {
  stub = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (u.pathname === '/search') return res.end(JSON.stringify(u.searchParams.get('q') === 'Nowhere' ? [] : [{ display_name: 'Rajkot, Gujarat, India', boundingbox: ['22.2', '22.4', '70.7', '70.9'] }]));
    if (u.pathname === '/api/interpreter') return res.end(JSON.stringify({ elements: [
      { type: 'node', id: 11, lat: 22.30, lon: 70.80, tags: { name: 'Asha School', amenity: 'school', phone: '+91 98250 12345', 'addr:city': 'Rajkot', website: 'https://maps.google.com/maps/place/x' } },
      { type: 'way', id: 12, center: { lat: 22.31, lon: 70.81 }, tags: { name: 'Bright Kids', amenity: 'school', 'contact:phone': '0281 2456789' } },
      { type: 'node', id: 13, lat: 22.30, lon: 70.80, tags: { name: 'Asha School', amenity: 'school', phone: '9825012345' } },
      { type: 'node', id: 14, lat: 22.32, lon: 70.82, tags: { amenity: 'school' } },
    ] }));
    res.end('{}');
  });
  await new Promise(r => stub.listen(0, '127.0.0.1', r));
  const b = `http://127.0.0.1:${stub.address().port}`;
  process.env.NOMINATIM_BASE_URL = b;
  process.env.OVERPASS_BASE_URL = b;
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); stub?.close(); await dropTest(); });

test('a search needs a place, a category or words, and the agreement', async () => {
  const u = await makeUser();
  const r = await call('/api/leads/searches', signToken(u), { method: 'POST', body: { category: 'school' } });
  assert.equal(r.status, 400);
  assert.deepEqual(r.body.fields.sort(), ['agree', 'place']);
  const bad = await call('/api/leads/searches', signToken(u), { method: 'POST', body: { category: 'spaceships', place: 'Rajkot', agree: true } });
  assert.equal(bad.status, 400);
  assert.equal((await call('/api/leads/searches', null, { method: 'POST', body: {} })).status, 401);
});

test('open data becomes one merged list; each phone keeps its source; nothing is invented', async () => {
  const u = await makeUser();
  const t = signToken(u);
  const r = await call('/api/leads/searches', t, { method: 'POST', body: { category: 'school', place: 'Rajkot', agree: true } });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.status, 'QUEUED');
  const d = await waitDone(t, r.body.data._id);
  assert.equal(d.search.status, 'DONE');
  assert.equal(d.leads.length, 2, 'the same school twice is one lead; a place without a name is left out');
  const asha = d.leads.find(l => l.name === 'Asha School');
  assert.deepEqual(asha.phones.map(p => p.value), ['+919825012345']);
  assert.equal(asha.phones[0].source, 'https://www.openstreetmap.org/node/11');
  assert.equal(asha.website.value, '', 'a Google Maps link is not the school website');
  assert.equal(asha.emails.length, 0);
  const bright = d.leads.find(l => l.name === 'Bright Kids');
  assert.deepEqual(bright.phones.map(p => p.value), ['02812456789']);
  assert.equal(d.search.counts.found, 2);

  const x = await fetch(`${BASE_URL}/api/leads/searches/${r.body.data._id}/export.xlsx`, { headers: { Authorization: `Bearer ${t}` } });
  assert.equal(x.status, 200);
  const XLSX = require('xlsx');
  const rows = XLSX.utils.sheet_to_json(XLSX.read(Buffer.from(await x.arrayBuffer())).Sheets.Leads);
  assert.equal(rows.length, 2);
  assert.ok(rows.some(row => row.Name === 'Bright Kids' && row['Phones found on'] === 'https://www.openstreetmap.org/way/12'));
});

test('a place that is not on the map fails plainly', async () => {
  const u = await makeUser();
  const t = signToken(u);
  const r = await call('/api/leads/searches', t, { method: 'POST', body: { words: 'tuition', place: 'Nowhere', agree: true } });
  const d = await waitDone(t, r.body.data._id);
  assert.equal(d.search.status, 'FAILED');
  assert.match(d.search.error, /not found/);
  assert.equal(d.leads.length, 0);
});

test('a search belongs only to its owner, and delete really deletes', async () => {
  const a = await makeUser();
  const b = await makeUser();
  const r = await call('/api/leads/searches', signToken(a), { method: 'POST', body: { category: 'school', place: 'Rajkot', agree: true } });
  await waitDone(signToken(a), r.body.data._id);
  assert.equal((await call(`/api/leads/searches/${r.body.data._id}`, signToken(b))).status, 404);
  assert.equal((await call(`/api/leads/searches/${r.body.data._id}`, signToken(b), { method: 'DELETE' })).status, 404);
  assert.equal((await call('/api/leads/searches', signToken(b))).body.data.length, 0);
  assert.equal((await call(`/api/leads/searches/${r.body.data._id}`, signToken(a), { method: 'DELETE' })).status, 200);
  assert.equal((await call(`/api/leads/searches/${r.body.data._id}`, signToken(a))).status, 404);
  assert.equal((await call('/api/leads/searches/not-an-id', signToken(a))).status, 400);
});

test('a person has a daily limit of searches', async () => {
  const SystemSettings = require('../dist/modules/admin/settings.model.js').default;
  await SystemSettings.updateOne({ key: 'LEADS_DAILY_LIMIT' }, { $set: { value: '1' } }, { upsert: true });
  const u = await makeUser();
  const t = signToken(u);
  assert.equal((await call('/api/leads/searches', t, { method: 'POST', body: { category: 'school', place: 'Rajkot', agree: true } })).status, 201);
  const second = await call('/api/leads/searches', t, { method: 'POST', body: { category: 'school', place: 'Rajkot', agree: true } });
  assert.equal(second.status, 429);
  assert.equal(second.body.code, 'LIMIT_REACHED');
});
