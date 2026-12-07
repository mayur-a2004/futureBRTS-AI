// Files in the chat: what a person attaches is read here (Word, Excel, CSV, slides, PDF, text); an
// answer is downloaded as PDF / Word / Excel (only the person's own); a pasted link to this server or
// the local network is never opened; the old routes that ran uploaded files as programs are gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call, BASE_URL } from './harness.mjs';
import { makePdf } from './pdf-fixture.mjs';

const require = createRequire(import.meta.url);
let server;
let User;
let Session;
let rf;

const makeUser = (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false, provider: 'local', onboardingCompleted: true, ...o,
});

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  Session = require('../dist/modules/builder/session.model.js').default;
  rf = require('../dist/shared/services/files/readFile.js');
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('Word, Excel, CSV, slides, PDF and text files are read', async () => {
  const d = require('docx');
  const docx = await d.Packer.toBuffer(new d.Document({ sections: [{ children: [new d.Paragraph('Chlorophyll absorbs light.')] }] }));
  const w = await rf.readAttachment(docx, 'notes.docx');
  assert.equal(w.kind, 'word');
  assert.match(w.text, /Chlorophyll absorbs light/);

  const XLSX = require('xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Item', 'Price'], ['Pen', 10]]), 'Prices');
  const x = await rf.readAttachment(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), 'prices.xlsx');
  assert.equal(x.kind, 'excel');
  assert.match(x.text, /Sheet "Prices"/);
  assert.match(x.text, /Pen \| 10/);

  const c = await rf.readAttachment(Buffer.from('a,b\n1,2\n'), 'data.csv', 'text/csv');
  assert.equal(c.kind, 'csv');
  assert.match(c.text, /1 \| 2/);

  const PptxGenJS = require('pptxgenjs');
  const pres = new PptxGenJS();
  pres.addSlide().addText('Water cycle', { x: 1, y: 1, w: 5, h: 1 });
  const s = await rf.readAttachment(await pres.write({ outputType: 'nodebuffer' }), 'deck.pptx');
  assert.equal(s.kind, 'slides');
  assert.match(s.text, /Slide 1: Water cycle/);

  const p = await rf.readAttachment(makePdf(['Plants make food by photosynthesis.']), 'chapter.pdf', 'application/pdf');
  assert.equal(p.kind, 'pdf');
  assert.match(p.text, /photosynthesis/);

  const t = await rf.readAttachment(Buffer.from('print("hi")'), 'main.py');
  assert.equal(t.kind, 'text');
  assert.equal(t.text, 'print("hi")');
});

test('a file that cannot be read is said plainly, never "analysed"', async () => {
  const u = await rf.readAttachment(Buffer.from([1, 2, 3]), 'thing.bin');
  assert.equal(u.ok, false);
  const block = rf.attachmentBlock('thing.bin', u);
  assert.match(block, /cannot be read/);
  assert.match(block, /Do not guess its content/);
  const broken = await rf.readAttachment(Buffer.from('not really a word file'), 'x.docx');
  assert.equal(broken.ok, false);
  assert.match(broken.note, /could not be read/);
});

test('an answer is downloaded as PDF, Word and Excel — only by its owner', async () => {
  const owner = await makeUser();
  const chat = await Session.create({
    userId: owner._id, title: 'Price list', messages: [
      { id: 'u1', role: 'user', content: 'make a table' },
      { id: 'a1', role: 'assistant', content: '# Prices\n\n| Item | Price |\n|---|---|\n| Pen | 10 |\n\n||SUGGESTIONS_JSON|| ["x"]' },
    ],
  });
  const token = signToken(owner);
  const get = (id, format, tk = token) => fetch(`${BASE_URL}/api/builder/message/${id}/export?sessionId=${chat._id}&format=${format}`, { headers: tk ? { Authorization: `Bearer ${tk}` } : {} });

  for (const [format, magic, type] of [['pdf', '%PDF', 'application/pdf'], ['docx', 'PK', 'wordprocessingml'], ['xlsx', 'PK', 'spreadsheetml']]) {
    const r = await get('a1', format);
    assert.equal(r.status, 200, format);
    assert.match(r.headers.get('content-type'), new RegExp(type));
    assert.match(r.headers.get('content-disposition'), /attachment; filename="Price_list\./);
    const buf = Buffer.from(await r.arrayBuffer());
    assert.equal(buf.subarray(0, magic.length).toString('latin1'), magic);
    if (format === 'xlsx') {
      const XLSX = require('xlsx');
      const rows = XLSX.utils.sheet_to_json(XLSX.read(buf).Sheets['Table 1'], { header: 1 });
      assert.deepEqual(rows, [['Item', 'Price'], ['Pen', 10]]);
    }
  }
  assert.equal((await get('a1', 'exe')).status, 400);
  assert.equal((await get('u1', 'pdf')).status, 404, 'a question is not an answer');
  assert.equal((await get('a1', 'pdf', signToken(await makeUser()))).status, 404, 'someone else cannot download it');
  assert.equal((await get('a1', 'pdf', null)).status, 401);
});

test('a link to this server or the local network is never opened', async () => {
  const sf = require('../dist/shared/services/files/safeFetch.js');
  for (const url of ['http://127.0.0.1:7001/api/admin', 'http://localhost/', 'http://10.0.0.5/', 'http://192.168.1.1/', 'http://169.254.169.254/latest/meta-data', 'http://[::1]/', 'file:///etc/passwd', 'http://user:pw@example.com/']) {
    await assert.rejects(sf.fetchPublicPage(url), sf.UnsafeUrlError, url);
  }
  assert.equal(sf.isPublicAddress('8.8.8.8'), true);
  assert.equal(sf.isPublicAddress('172.20.1.1'), false);
});

test('the routes that ran uploaded files as programs are gone; prediction says it is not connected', async () => {
  const form = new FormData();
  form.append('file', new Blob(['print(1)']), 'x.py');
  form.append('command', 'run');
  const up = await fetch(`${BASE_URL}/api/upload`, { method: 'POST', body: form });
  assert.equal(up.status, 404);
  assert.equal((await fetch(`${BASE_URL}/api/jobs/x`)).status, 404);
  const p = await call('/api/prediction/generate', signToken(await makeUser()), { method: 'POST', body: { topic: 'x' } });
  assert.ok([501, 404].includes(p.status), `prediction answered ${p.status}`);
  if (p.status === 501) assert.equal(p.body.code, 'NOT_CONFIGURED');
});
