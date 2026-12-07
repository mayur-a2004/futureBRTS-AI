// The data-cleaning tool: a person's own Excel list is read, each phone is checked by rules that can
// really be checked (format, repeats, kind), nothing is claimed that was not checked (switched on, DND,
// owner), the list belongs only to its owner, the plan limit is kept, and delete really deletes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call, BASE_URL } from './harness.mjs';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');
let server;
let User;

const makeUser = (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', provider: 'local', onboardingCompleted: true, ...o,
});

const book = (aoa) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'List');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

const LIST = [
  ['Name', 'Mobile No', 'Email'],
  ['A', '98250 12345', 'a@shop.invalid'],
  ['B', 9825012345, 'A@shop.invalid'],
  ['C', '+91-98250-12345', 'not-an-email'],
  ['D', '0281-2456789', ''],
  ['E', 2812456789, ''],
  ['F', '12345', ''],
  ['G', '', ''],
  ['H', '9999999999', ''],
  ['I', '9.82501E+09', ''],
  ['J', '+1 415 555 0100', ''],
  ['K', '98250 11111 / 0281 2456790', ''],
];

const send = async (path, token, buf, fields = {}, name = 'list.xlsx') => {
  const fd = new FormData();
  if (buf) fd.append('file', new Blob([buf]), name);
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const r = await fetch(`${BASE_URL}${path}`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd });
  return { status: r.status, body: await r.json().catch(() => null) };
};

const waitDone = async (token, id) => {
  for (let i = 0; i < 80; i++) {
    const r = await call(`/api/data-tool/jobs/${id}`, token);
    if (['DONE', 'FAILED'].includes(r.body?.data?.status)) return r.body.data;
    await new Promise(res => setTimeout(res, 250));
  }
  throw new Error('the check did not finish');
};

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('each phone cell is judged by its written form, with the reason when it is wrong', async () => {
  const { checkPhone } = require('../dist/modules/datatool/datatool.service.js');
  assert.deepEqual([checkPhone('98250 12345').phone, checkPhone('98250 12345').type], ['+919825012345', 'MOBILE']);
  assert.equal(checkPhone(9825012345).phone, '+919825012345');
  assert.deepEqual([checkPhone('0281-2456789').phone, checkPhone('0281-2456789').type], ['02812456789', 'LANDLINE']);
  assert.equal(checkPhone('+91 281 2456789').phone, '02812456789', 'a landline written with +91 is shown with its 0');
  assert.match(checkPhone(2812456789).note, /not a mobile/);
  assert.match(checkPhone('9.82501E+09').note, /scientific/);
  assert.match(checkPhone('9999999999').note, /same digit/);
  assert.match(checkPhone('0281245678').note, /11 digits/);
  assert.equal(checkPhone('+1 415 555 0100').type, 'INTERNATIONAL');
  const two = checkPhone('98250 11111 / 0281 2456790');
  assert.deepEqual([two.phone, two.others], ['+919825011111', ['02812456790']]);
});

test('preview finds the phone and e-mail columns and saves nothing', async () => {
  const u = await makeUser();
  const r = await send('/api/data-tool/preview', signToken(u), book(LIST));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.guess, { phone: 'Mobile No', email: 'Email' });
  assert.equal(r.body.data.rowsInFile, 11);
  assert.equal((await call('/api/data-tool/jobs', signToken(u))).body.data.length, 0);
});

test('an upload needs a login, a sheet file and the agreement', async () => {
  const u = await makeUser();
  const t = signToken(u);
  assert.equal((await send('/api/data-tool/jobs', null, book(LIST), { agree: 'true' })).status, 401);
  assert.equal((await send('/api/data-tool/jobs', t, book(LIST))).body.fields[0], 'agree');
  assert.equal((await send('/api/data-tool/jobs', t, Buffer.from('hello'), { agree: 'true' }, 'notes.txt')).status, 400);
  assert.equal((await send('/api/data-tool/jobs', t, book(LIST), { agree: 'true', phoneColumn: 'Nope' })).body.fields[0], 'phoneColumn');
  const none = await send('/api/data-tool/jobs', t, book([['City'], ['Rajkot'], ['Surat']]), { agree: 'true' });
  assert.equal(none.body.code, 'NO_COLUMN');
});

test('the list is checked: usable, repeated, wrong, kinds, e-mails, own leads; nothing claims "switched on"', async () => {
  const u = await makeUser();
  const t = signToken(u);
  const { Lead, LeadSearch } = require('../dist/modules/leads/leads.model.js');
  const s = await LeadSearch.create({ userId: u._id, place: 'Rajkot', status: 'DONE', expiresAt: new Date(Date.now() + 86400000) });
  await Lead.create({ searchId: s._id, userId: u._id, name: 'Asha School', phones: [{ value: '+919825012345', source: 'https://www.openstreetmap.org/node/11' }], expiresAt: new Date(Date.now() + 86400000) });

  const r = await send('/api/data-tool/jobs', t, book(LIST), { agree: 'true' });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.status, 'QUEUED');
  const job = await waitDone(t, r.body.data._id);
  assert.equal(job.status, 'DONE', job.error);
  assert.deepEqual(job.counts, {
    rows: 11, phoneValid: 4, mobile: 2, landline: 1, international: 1, phoneInvalid: 4, phoneMissing: 1, phoneDuplicate: 2,
    emailOk: 0, emailNoMail: 1, emailInvalid: 1, emailDuplicate: 1, inLeads: 3,
  });

  const dup = await call(`/api/data-tool/jobs/${job._id}/rows?filter=duplicate`, t);
  assert.deepEqual(dup.body.data.map(x => [x.n, x.duplicateOf]), [[3, 2], [4, 2]]);
  const mobiles = await call(`/api/data-tool/jobs/${job._id}/rows?filter=mobile`, t);
  assert.deepEqual(mobiles.body.data.map(x => x.values[0]), ['A', 'K']);
  assert.equal((await call(`/api/data-tool/jobs/${job._id}/rows?filter=nonsense`, t)).status, 400);

  const x = await fetch(`${BASE_URL}/api/data-tool/jobs/${job._id}/export.xlsx?filter=invalid`, { headers: { Authorization: `Bearer ${t}` } });
  assert.equal(x.status, 200);
  const wb = XLSX.read(Buffer.from(await x.arrayBuffer()));
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Checked);
  assert.deepEqual(rows.map(row => row.Name), ['E', 'F', 'H', 'I']);
  assert.ok(rows.every(row => /not checked/.test(row['Switched on?'])));
  const all = XLSX.utils.sheet_to_json(XLSX.read(Buffer.from(await (await fetch(`${BASE_URL}/api/data-tool/jobs/${job._id}/export.xlsx`, { headers: { Authorization: `Bearer ${t}` } })).arrayBuffer())).Sheets.Checked);
  assert.equal(all.find(row => row.Name === 'D')['Phone (clean)'], '02812456789', 'the leading 0 stays');
  assert.equal(all.find(row => row.Name === 'A')['In my Lead Finder results'], 'Asha School');
});

test('a list belongs only to its owner; the free plan checks the first rows only; delete really deletes', async () => {
  const SystemSettings = require('../dist/modules/admin/settings.model.js').default;
  await SystemSettings.updateOne({ key: 'DATA_TOOL_FREE_ROWS' }, { $set: { value: '3' } }, { upsert: true });
  const a = await makeUser();
  const b = await makeUser();
  const r = await send('/api/data-tool/jobs', signToken(a), book(LIST), { agree: 'true' });
  const job = await waitDone(signToken(a), r.body.data._id);
  assert.equal(job.rowsInFile, 11);
  assert.equal(job.counts.rows, 3);
  assert.equal((await call(`/api/data-tool/jobs/${job._id}`, signToken(b))).status, 404);
  assert.equal((await call(`/api/data-tool/jobs/${job._id}/rows`, signToken(b))).status, 404);
  assert.equal((await call(`/api/data-tool/jobs/${job._id}`, signToken(b), { method: 'DELETE' })).status, 404);
  assert.equal((await call('/api/data-tool/jobs', signToken(b))).body.data.length, 0);
  assert.equal((await call(`/api/data-tool/jobs/${job._id}`, signToken(a), { method: 'DELETE' })).status, 200);
  assert.equal((await call(`/api/data-tool/jobs/${job._id}`, signToken(a))).status, 404);
  const { DataRow } = require('../dist/modules/datatool/datatool.model.js');
  assert.equal(await DataRow.countDocuments({ jobId: job._id }), 0);
  assert.equal((await call('/api/data-tool/jobs/not-an-id', signToken(a))).status, 400);
  await SystemSettings.deleteOne({ key: 'DATA_TOOL_FREE_ROWS' });
});

test('limits follow the plan; "switched on?" is a paid add-on and says not connected instead of guessing', async () => {
  const free = await makeUser();
  const paid = await makeUser({ subscriptionTier: 'monthly', subscriptionExpiresAt: new Date(Date.now() + 86400000) });
  const ranOut = await makeUser({ subscriptionTier: 'monthly', subscriptionExpiresAt: new Date(Date.now() - 86400000) });
  const fi = (await call('/api/data-tool/info', signToken(free))).body;
  assert.equal(fi.plan, 'free');
  assert.equal(fi.rowLimit, 5000);
  assert.equal(fi.numberCheck.connected, false);
  const pi = (await call('/api/data-tool/info', signToken(paid))).body;
  assert.equal(pi.plan, 'paid');
  assert.equal(pi.rowLimit, 100000);
  assert.equal((await call('/api/data-tool/info', signToken(ranOut))).body.plan, 'free', 'a plan that ran out is free again');
  assert.equal((await call('/api/leads/categories', signToken(free))).body.limits.leadsPerSearch, 100);
  assert.equal((await call('/api/leads/categories', signToken(paid))).body.limits.leadsPerSearch, 500);

  const fj = await send('/api/data-tool/jobs', signToken(free), book(LIST), { agree: 'true' });
  await waitDone(signToken(free), fj.body.data._id);
  const fc = await call(`/api/data-tool/jobs/${fj.body.data._id}/number-check`, signToken(free), { method: 'POST' });
  assert.equal(fc.status, 403);
  assert.equal(fc.body.code, 'PLAN_REQUIRED');
  const pj = await send('/api/data-tool/jobs', signToken(paid), book(LIST), { agree: 'true' });
  await waitDone(signToken(paid), pj.body.data._id);
  const pc = await call(`/api/data-tool/jobs/${pj.body.data._id}/number-check`, signToken(paid), { method: 'POST' });
  assert.equal(pc.status, 501);
  assert.equal(pc.body.code, 'NOT_CONFIGURED');
  assert.equal((await call(`/api/data-tool/jobs/${fj.body.data._id}/number-check`, signToken(paid), { method: 'POST' })).status, 404);
});

test('an Excel attached in chat carries exact facts over every row, not only the rows the AI can see', async () => {
  const { readAttachment } = require('../dist/shared/services/files/readFile.js');
  const aoa = [['Name', 'Mobile', 'Fees', 'City']];
  for (let i = 0; i < 1000; i++) aoa.push([`P${i}`, i < 990 ? String(9000000000 + i) : (i < 995 ? '12345' : String(9000000000)), 100, i % 2 ? 'Rajkot' : 'Surat']);
  const r = await readAttachment(book(aoa), 'list.xlsx');
  assert.ok(r.ok);
  assert.match(r.text, /SHEET FACTS \(worked out exactly over all 1000 rows/);
  assert.match(r.text, /"Fees": 1000 filled, 0 empty, 1 different; numbers: sum 100000/);
  assert.match(r.text, /"City": .*values: (Rajkot 500, Surat 500|Surat 500, Rajkot 500)/);
  assert.match(r.text, /Phone column "Mobile" by its written form: 990 usable different numbers \(990 mobile, 0 landline, 0 other country\), 5 repeats, 5 wrongly written, 0 empty/);
  assert.match(r.text, /NOT known from the file/);
  assert.ok(r.text.indexOf('SHEET FACTS') < r.text.indexOf('P0 |'), 'the facts come before the rows');
});
