// Official textbooks for Minerva: only an admin uploads them, only with the official address, the
// text of each page is kept with its book page number, and the search finds the right page.
// The PDFs are made by tests/pdf-fixture.mjs (short pages written for this test only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, BASE_URL } from './harness.mjs';
import { makePdf } from './pdf-fixture.mjs';

const require = createRequire(import.meta.url);
let server;
let User;
let TextbookPage;
let tb;
const makeUser = (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false, provider: 'local', onboardingCompleted: true, ...o,
});


const PAGE_A = 'Test page one. Plants make their food by photosynthesis. Chlorophyll in the leaves absorbs light energy, and carbon dioxide and water are turned into carbohydrates. Oxygen is given out as a by-product.';
const PAGE_B = 'Test page two. In humans, the heart pumps blood through the arteries and the veins. The blood carries oxygen from the lungs to every part of the body.';

const upload = async (token, fields, pdf) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  if (pdf) form.append('file', new Blob([pdf], { type: 'application/pdf' }), 'chapter.pdf');
  const res = await fetch(`${BASE_URL}/api/admin/ai/textbooks`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
  return { status: res.status, body: await res.json().catch(() => null) };
};

const META = { title: 'Science', board: 'NCERT', classLevel: '10', subject: 'Science', language: 'English', chapterNumber: 6, chapterName: 'Life Processes', firstPage: 95, sourceUrl: 'https://ncert.nic.in/textbook.php?jesc1=6-13' };

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  TextbookPage = require('../dist/modules/minerva/models/textbook.model.js').TextbookPage;
  tb = require('../dist/modules/minerva/textbooks.js');
  await TextbookPage.init();
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('only an admin uploads a textbook, and only from an official https address', async () => {
  const pdf = makePdf([PAGE_A]);
  assert.equal((await upload(null, META, pdf)).status, 401);
  assert.equal((await upload(signToken(await makeUser()), META, pdf)).status, 403);
  const admin = signToken(await makeUser({ role: 'admin' }));
  assert.equal((await upload(admin, { ...META, sourceUrl: 'https://some-notes-site.com/ch6.pdf' }, pdf)).status, 400);
  assert.equal((await upload(admin, { ...META, sourceUrl: 'http://ncert.nic.in/x.pdf' }, pdf)).status, 400, 'https only');
  assert.equal((await upload(admin, { ...META, title: '' }, pdf)).status, 400);
  assert.equal((await upload(admin, META, Buffer.from('not a pdf'))).status, 400);
  assert.equal((await upload(admin, META, null)).status, 400);
});

test('the pages are kept with the book page numbers and the search finds the right page', async () => {
  const admin = signToken(await makeUser({ role: 'admin' }));
  const r = await upload(admin, META, makePdf([PAGE_A, PAGE_B]));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.book.pageCount, 2);
  const pages = await TextbookPage.find({ bookId: r.body.book.id }).sort({ page: 1 }).lean();
  assert.deepEqual(pages.map((p) => p.page), [95, 96]);
  assert.match(pages[0].text, /photosynthesis/);

  const hit = await tb.bookTool('photosynthesis chlorophyll leaves', 'Class 10');
  assert.equal(hit.ok, true);
  assert.match(hit.items[0].title, /Chapter 6 \(Life Processes\), page 95/);
  assert.equal(hit.items[0].url, META.sourceUrl);
  assert.match((await tb.bookTool('heart blood arteries', '10th')).items[0].title, /page 96/);

  const none = await tb.bookTool('French revolution Napoleon', 'Class 10');
  assert.equal(none.ok, false, 'no page about it: nothing is given');

  const list = await fetch(`${BASE_URL}/api/admin/ai/textbooks`, { headers: { Authorization: `Bearer ${admin}` } }).then((x) => x.json());
  assert.ok(list.books.some((b) => b.id === r.body.book.id));
  const del = await fetch(`${BASE_URL}/api/admin/ai/textbooks/${r.body.book.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${admin}` } });
  assert.equal(del.status, 200);
  assert.equal(await TextbookPage.countDocuments({ bookId: r.body.book.id }), 0);
  const again = await fetch(`${BASE_URL}/api/admin/ai/textbooks/${r.body.book.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${admin}` } });
  assert.equal(again.status, 404);
});

test('a PDF with no readable text (a drawing or scan only) is refused honestly', async () => {
  const admin = signToken(await makeUser({ role: 'admin' }));
  const r = await upload(admin, META, makePdf([null]));
  assert.equal(r.status, 422);
  assert.equal(r.body.code, 'NO_TEXT');
});

test('class names are read the usual ways', () => {
  assert.equal(tb.classOf('Class 10'), '10');
  assert.equal(tb.classOf('10th'), '10');
  assert.equal(tb.classOf('class_8'), '8');
  assert.equal(tb.classOf('XII'), '12');
  assert.equal(tb.classOf(''), '');
});
