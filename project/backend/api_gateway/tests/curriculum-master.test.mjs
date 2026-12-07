// The curriculum master: chapters come only from the board's textbook on DIKSHA (here a local stand-in
// of the DIKSHA API, so no test touches the internet). Nothing is seeded or written by an AI; a board
// without textbooks is "not available"; a textbook changed by the board becomes a new version.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';
import { startServer, connectTest, dropTest, BASE_URL } from './harness.mjs';

const require = createRequire(import.meta.url);
let server;
let stub;
let svc;
let CurriculumSync;
const hits = [];

// the stand-in DIKSHA: three Gujarat class-10 maths books (the class textbook, a teacher guide, a
// many-subject book) and a change feed
const books = {
  do_text: { name: 'ગણિત ધોરણ ૧૦', se_subjects: ['Mathematics'], se_gradeLevels: ['Class 10'] },
  do_guide: { name: 'shikshak sathi sem 2', se_subjects: ['Mathematics'], se_gradeLevels: ['Class 10'] },
  do_many: { name: 'Allround book', se_subjects: ['Mathematics', 'Science'], se_gradeLevels: ['Class 9', 'Class 10'] },
};
let units = {
  do_text: [['પ્રકરણ 1. વાસ્તવિક સંખ્યાઓ', ['1.1 પ્રાસ્તાવિક', '1.2 યુક્લીડ']], ['પ્રકરણ ૩. દ્વિચલ સુરેખ સમીકરણયુગ્મ', ['૩.1 પ્રાસ્તાવિક']]],
  do_guide: [['Teacher notes', []]],
  do_many: [['Unit 1', []]],
};
let changed = [];
const content = (id) => ({ identifier: id, ...books[id], se_boards: ['State (Gujarat)'], se_mediums: ['Gujarati'], lastPublishedOn: '2026-01-01T00:00:00.000+0000' });
const ok = (res, result) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ responseCode: 'OK', result })); };

test.before(async () => {
  stub = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      hits.push(req.url);
      if (req.method === 'POST' && req.url === '/api/content/v1/search') {
        const f = JSON.parse(body).request.filters;
        if (f.lastPublishedOn) return ok(res, { count: changed.length, content: changed.map(content) });
        if (!(f.se_boards || []).includes('State (Gujarat)')) return ok(res, { count: 0, content: [] });
        return ok(res, { count: 3, content: Object.keys(books).map(content) });
      }
      const m = req.url.match(/^\/api\/course\/v1\/hierarchy\/(\w+)$/);
      if (m && units[m[1]]) {
        return ok(res, { content: { name: books[m[1]].name, lastPublishedOn: '2026-01-01T00:00:00.000+0000', children: units[m[1]].map(([name, kids], i) => ({ index: i + 1, contentType: 'TextBookUnit', mimeType: 'application/vnd.ekstep.content-collection', identifier: `${m[1]}_u${i + 1}`, name, children: kids.map((k) => ({ name: k, mimeType: 'application/vnd.ekstep.content-collection' })) })) } });
      }
      res.writeHead(404); res.end('{}');
    });
  });
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  process.env.DIKSHA_BASE_URL = `http://127.0.0.1:${stub.address().port}`;
  await connectTest();
  svc = require('../dist/modules/minerva/services/curriculum_sync.service.js').curriculumSyncService;
  CurriculumSync = require('../dist/modules/minerva/models/curriculum_sync.model.js').default;
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); stub?.close(); });

test('the chapters are the board textbook\'s, read from DIKSHA and kept', async () => {
  const r = await svc.getCurriculum('Gujarat (GSEB)', 'Gujarati (ગુજરાતી)', 'class_10', 'Mathematics');
  assert.equal(r.status, 'OFFICIAL');
  assert.equal(r.textbookName, 'ગણિત ધોરણ ૧૦', 'the class textbook, not the teacher guide');
  assert.deepEqual(r.chapters.map((c) => [c.chapterNumber, c.title]), [[1, 'વાસ્તવિક સંખ્યાઓ'], [3, 'દ્વિચલ સુરેખ સમીકરણયુગ્મ']]);
  assert.deepEqual(r.chapters[0].topics.map((t) => t.title), ['1.1 પ્રાસ્તાવિક', '1.2 યુક્લીડ']);
  assert.match(r.sourceUrl, /\/play\/collection\/do_text$/);
  assert.ok(!r.books.some((b) => b.id === 'do_many'), 'a book for many subjects and classes is not a class textbook');

  const before = hits.length;
  const again = await svc.getCurriculum('GSEB', 'gujarati', '10', 'mathematics');
  assert.equal(again.textbookName, 'ગણિત ધોરણ ૧૦');
  assert.equal(hits.length, before, 'the second ask is answered from the master');
});

test('a board without textbooks on DIKSHA is "not available", and nothing is made up', async () => {
  const before = hits.length;
  const r = await svc.getCurriculum('CISCE (ICSE / ISC Board)', 'english', '10', 'Mathematics');
  assert.equal(r.status, 'NOT_AVAILABLE');
  assert.deepEqual(r.chapters, []);
  assert.equal(hits.length, before);
  const none = await svc.getCurriculum('Maharashtra (MSBSHSE)', 'marathi', '8', 'Science');
  assert.equal(none.status, 'NOT_AVAILABLE');
  assert.equal(await CurriculumSync.countDocuments({ board: 'State (Maharashtra)' }), 0);
});

test('a textbook the board changed becomes a new version; the old one is kept; the admin is told', async () => {
  units = { ...units, do_text: [...units.do_text, ['પ્રકરણ 4. દ્વિઘાત સમીકરણ', []]] };
  changed = ['do_text', 'do_other'];
  const w = await svc.watchChanges();
  assert.equal(w.checked, 2);
  assert.equal(w.kept, 1, 'only the books the master keeps are read again');
  assert.equal(w.updated, 1);
  const versions = await CurriculumSync.find({ sourceIdentifier: 'do_text' }).sort({ version: 1 }).lean();
  assert.deepEqual(versions.map((v) => [v.version, v.isActive, v.totalChapters]), [[1, false, 2], [2, true, 3]]);
  const queue = await mongoose.connection.db.collection('systemsettings').findOne({ key: 'CURRICULUM_REVIEW_QUEUE' });
  assert.deepEqual(queue.value.at(-1).added, ['દ્વિઘાત સમીકરણ']);

  const same = await svc.watchChanges();
  assert.equal(same.updated, 0, 'an unchanged book makes no new version');
});

test('nothing curricular is seeded at start; the routes answer from the master only', async () => {
  for (const c of ['minervaofficialcurriculums', 'nepblueprintpresets']) {
    assert.equal(await mongoose.connection.db.collection(c).countDocuments(), 0, c);
  }
  const r = await fetch(`${BASE_URL}/api/future-education/curriculum/CISCE/english/10/mathematics`);
  assert.equal(r.status, 404);
  assert.equal((await r.json()).curriculum.status, 'NOT_AVAILABLE');
  assert.equal((await fetch(`${BASE_URL}/api/future-education/chapter-pdf/details`)).status, 400);
  assert.equal((await fetch(`${BASE_URL}/api/future-education/official-chapters?board=GSEB`)).status, 400);
});
