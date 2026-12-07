// Quiz and exam from one official chapter: board → medium → class → subject → textbook → chapter,
// checked on the server against DIKSHA, and the chapter's official PDF read once and kept like an
// uploaded book. A chapter without a PDF on DIKSHA says so; nothing is made up.
// DIKSHA is a local stand-in here (no test touches the internet); the PDF is made for this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';
import { makePdf } from './pdf-fixture.mjs';

const require = createRequire(import.meta.url);
let server, stub, base, User, Textbook, TextbookPage, bq, token;
const hits = [];

const PAGE_1 = 'Chemical reactions and equations. When magnesium ribbon burns in air it combines with oxygen to form magnesium oxide, a white powder. A chemical equation shows the reactants and the products of a reaction.';
const PAGE_2 = 'A balanced chemical equation has an equal number of atoms of each element on both sides. The law of conservation of mass says that mass can neither be created nor destroyed in a chemical reaction.';
const PDF = makePdf([PAGE_1, PAGE_2]);

const book = { identifier: 'do_sci10', name: 'Science Class 10', se_boards: ['CBSE'], se_mediums: ['English'], se_gradeLevels: ['Class 10'], se_subjects: ['Science'], lastPublishedOn: '2026-01-01T00:00:00.000+0000' };
const hierarchy = () => ({
  content: {
    name: book.name, lastPublishedOn: book.lastPublishedOn,
    children: [
      { index: 1, identifier: 'do_unit1', name: '1. Chemical Reactions and Equations', mimeType: 'application/vnd.ekstep.content-collection', contentType: 'TextBookUnit',
        children: [
          { identifier: 'do_video1', name: 'A video', mimeType: 'video/mp4', primaryCategory: 'Explanation Content', artifactUrl: `${base}/files/v.mp4` },
          { identifier: 'do_pdf1', name: 'Chapter 1 PDF', mimeType: 'application/pdf', primaryCategory: 'eTextbook', artifactUrl: `${base}/files/ch1.pdf` },
        ] },
      { index: 2, identifier: 'do_unit2', name: '2. Acids, Bases and Salts', mimeType: 'application/vnd.ekstep.content-collection', contentType: 'TextBookUnit',
        children: [{ identifier: 'do_video2', name: 'Only a video', mimeType: 'video/mp4', primaryCategory: 'Explanation Content', artifactUrl: `${base}/files/v2.mp4` }] },
      { index: 3, identifier: 'do_unit3', name: '3. Metals and Non-metals', mimeType: 'application/vnd.ekstep.content-collection', contentType: 'TextBookUnit',
        children: [{ identifier: 'do_pdf3', name: 'A PDF somewhere else', mimeType: 'application/pdf', primaryCategory: 'eTextbook', artifactUrl: 'https://example.com/ch3.pdf' }] },
    ],
  },
});
const ok = (res, result) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ responseCode: 'OK', result })); };

test.before(async () => {
  stub = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      hits.push(req.url);
      if (req.method === 'POST' && req.url === '/api/content/v1/search') {
        const f = JSON.parse(raw).request.filters;
        const boards = (f.se_boards || []).map((b) => String(b).toLowerCase());
        if (boards.length && !boards.includes('cbse')) return ok(res, { count: 0, content: [] });
        return ok(res, { count: 1, content: [book] });
      }
      if (req.url === '/api/course/v1/hierarchy/do_sci10') return ok(res, hierarchy());
      if (req.url === '/files/ch1.pdf') { res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': PDF.length }); return res.end(PDF); }
      res.writeHead(404); res.end('{}');
    });
  });
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${stub.address().port}`;
  process.env.DIKSHA_BASE_URL = base;
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  ({ Textbook, TextbookPage } = require('../dist/modules/minerva/models/textbook.model.js'));
  bq = require('../dist/modules/minerva/bookQuestions.js');
  await TextbookPage.init();
  const u = await User.create({ firstName: 'Test', lastName: 'Student', email: `qa-${Date.now()}@example.com`, passwordHash: 'x', role: 'user', status: 'active', provider: 'local', onboardingCompleted: true });
  token = signToken(u);
  server = await startServer({ DIKSHA_BASE_URL: base });
});
test.after(async () => { if (server) await server.stop(); await dropTest(); stub?.close(); });

const choice = (o = {}) => ({ board: 'CBSE', medium: 'English', class: '10', subject: 'Science', bookId: 'do_sci10', unitId: 'do_unit1', ...o });

test('a chapter with an official PDF: read once, kept with its pages, the second ask reuses it', async () => {
  const r = await call('/api/future-education/curriculum/chapter-pdf', token, { method: 'POST', body: choice() });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.status, 'READY');
  assert.equal(r.body.chapterNumber, 1);
  assert.equal(r.body.chapterTitle, 'Chemical Reactions and Equations');
  assert.equal(r.body.textbook.pageCount, 2);
  assert.equal(r.body.textbook.sourceUrl, `${base}/files/ch1.pdf`);
  assert.equal(r.body.textbook.reused, false);

  const kept = await Textbook.findOne({ source: 'DIKSHA', dikshaBookId: 'do_sci10', dikshaUnitId: 'do_unit1' }).lean();
  assert.ok(kept, 'the chapter book is kept');
  assert.equal(kept.classLevel, '10');
  assert.equal(kept.chapterName, 'Chemical Reactions and Equations');
  assert.equal(kept.language, 'English');
  assert.equal(await TextbookPage.countDocuments({ bookId: kept._id }), 2);

  const pdfReads = hits.filter((h) => h === '/files/ch1.pdf').length;
  const again = await call('/api/future-education/curriculum/chapter-pdf', token, { method: 'POST', body: choice() });
  assert.equal(again.status, 200);
  assert.equal(again.body.textbook.reused, true);
  assert.equal(hits.filter((h) => h === '/files/ch1.pdf').length, pdfReads, 'the PDF is not fetched again');
  assert.equal(await Textbook.countDocuments({ source: 'DIKSHA' }), 1);
});

test('the quiz / exam pages of that chapter are its own PDF pages, in order', async () => {
  const pages = await bq.findBookPages({ board: 'CBSE', standard: '10', subject: 'Science', topic: 'Chemical Reactions and Equations', language: 'English' });
  assert.deepEqual(pages.map((p) => p.page), [1, 2]);
  assert.match(pages[0].text, /magnesium ribbon/);
  // a question the stub writes from page 1 is kept only with its quote from that page
  const written = [{ question: 'What does magnesium form when it burns in air?', options: ['Magnesium oxide', 'Magnesium chloride', 'Water', 'Carbon'], correctAnswer: 0, page: 1, quote: 'it combines with oxygen to form magnesium oxide' }];
  const ask = async (messages) => {
    const second = /answer multiple-choice questions carefully/.test(messages[0].content);
    return { text: JSON.stringify(second ? { answers: [{ n: 1, answer: 'A' }] } : { questions: written }), model: 'stub', provider: 'stub', continued: 0, finish: 'stop' };
  };
  const set = await bq.questionsFromBook({ board: 'CBSE', standard: '10', subject: 'Science', topic: 'Chemical Reactions and Equations', language: 'English', count: 1, type: 'MCQ', ask });
  assert.equal(set.questions.length, 1, JSON.stringify(set.dropped));
  assert.equal(set.questions[0].page, 1);
  assert.equal(set.questions[0].sourceUrl, `${base}/files/ch1.pdf`);
});

test('a chapter with no PDF on DIKSHA, or a PDF not on DIKSHA, says so; nothing is kept', async () => {
  const none = await call('/api/future-education/curriculum/chapter-pdf', token, { method: 'POST', body: choice({ unitId: 'do_unit2' }) });
  assert.equal(none.status, 404);
  assert.equal(none.body.code, 'NO_OFFICIAL_PDF');
  const elsewhere = await call('/api/future-education/curriculum/chapter-pdf', token, { method: 'POST', body: choice({ unitId: 'do_unit3' }) });
  assert.equal(elsewhere.status, 404, 'a file outside DIKSHA is not read');
  assert.equal(elsewhere.body.code, 'NO_OFFICIAL_PDF');
  assert.ok(!hits.some((h) => h.includes('ch3')), 'the outside address is never fetched');
  assert.equal(await Textbook.countDocuments({ source: 'DIKSHA' }), 1);
});

test('a chapter that is not in the textbook, a bad id or a missing field is refused', async () => {
  const notIn = await call('/api/future-education/curriculum/chapter-pdf', token, { method: 'POST', body: choice({ unitId: 'do_nothere' }) });
  assert.equal(notIn.status, 404);
  assert.equal(notIn.body.code, 'NOT_FOUND');
  const bad = await call('/api/future-education/curriculum/chapter-pdf', token, { method: 'POST', body: choice({ bookId: 'x; drop' }) });
  assert.equal(bad.status, 400);
  const missing = await call('/api/future-education/curriculum/chapter-pdf', token, { method: 'POST', body: choice({ medium: '' }) });
  assert.equal(missing.status, 400);
  const otherBoard = await call('/api/future-education/curriculum/chapter-pdf', token, { method: 'POST', body: choice({ board: 'ICSE' }) });
  assert.equal(otherBoard.status, 404, 'the textbook must be one of the chosen board');
  const noLogin = await call('/api/future-education/curriculum/chapter-pdf', null, { method: 'POST', body: choice() });
  assert.equal(noLogin.status, 401);
});

test('exam / battle / live room on a chapter: the chapter is checked first; a failed paper leaves nothing behind', async () => {
  const notIn = await call('/api/future-education/exam/chapter', token, { method: 'POST', body: { ...choice({ unitId: 'do_nothere' }), total_marks: 20 } });
  assert.equal(notIn.status, 404);
  const noPdf = await call('/api/future-education/battle/room', token, { method: 'POST', body: { mode: 'SOLO_VS_AI', board: 'CBSE', medium: 'English', grade: '10', subject: 'Science', bookId: 'do_sci10', unitId: 'do_unit2', totalRounds: 5 } });
  assert.equal(noPdf.status, 404);
  assert.equal(noPdf.body.code, 'NO_OFFICIAL_PDF');
  const live = await call('/api/future-education/live-exam/room', token, { method: 'POST', body: { board: 'CBSE', medium: 'English', standard: '10', subject: 'Science', bookId: 'do_sci10', unitId: 'do_unit2', totalQuestions: 5 } });
  assert.equal(live.status, 404);
  assert.equal(live.body.code, 'NO_OFFICIAL_PDF');

  // no AI in a test: the paper cannot be written, and no exam or empty study session is left
  const exam = await call('/api/future-education/exam/chapter', token, { method: 'POST', body: { ...choice(), total_marks: 20 } });
  assert.notEqual(exam.status, 200);
  assert.equal(exam.body.success, false);
  assert.ok(exam.body.message, 'the screen gets a message to show');
  assert.ok(!/stack|at \w+ \(/.test(JSON.stringify(exam.body)), 'no raw error is sent');
  const noMarks = await call('/api/future-education/exam/chapter', token, { method: 'POST', body: choice() });
  assert.equal(noMarks.status, 400, 'the marks are chosen by the person, never assumed');
  assert.equal(await mongoose.connection.db.collection('minervaexams').countDocuments(), 0);
  assert.equal(await mongoose.connection.db.collection('minervastudysessions').countDocuments(), 0);
});
