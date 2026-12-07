// Quiz and exam questions come from the pages of the official textbook, and the server checks
// each one: the quote is on the named page, a number answer is worked out on the calculator, a
// second reading picks the same option. A school class with no uploaded book gets NO_TEXTBOOK.
// The AI is replaced here by a fixed stub (no provider is called); the pages are written for this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';

const require = createRequire(import.meta.url);
let server, User, Textbook, TextbookPage, bq, roomForPlayers, errorAnswer;

const PAGE_95 = 'Test page one. Plants make their food by photosynthesis. Chlorophyll in the leaves absorbs light energy, and carbon dioxide and water are turned into carbohydrates. Oxygen is given out as a by-product.';
const PAGE_96 = 'Test page two. A car covers 120 km in 2 hours, so its average speed is 60 km per hour. Speed is distance divided by time.';

const makeUser = (o = {}) => User.create({
  firstName: 'Test', lastName: 'Person', email: `qa-${Math.random().toString(36).slice(2, 10)}@example.com`,
  passwordHash: 'x', role: 'user', status: 'active', isTeacher: false, provider: 'local', onboardingCompleted: true, ...o,
});

const addBook = async (o = {}) => {
  const book = await Textbook.create({ title: 'Science', board: 'NCERT', classLevel: '10', subject: 'Science', language: 'English', chapterNumber: 6, chapterName: 'Life Processes', firstPage: 95, sourceUrl: 'https://ncert.nic.in/textbook.php?jesc1=6-13', pageCount: 2, ...o });
  await TextbookPage.insertMany([
    { bookId: book._id, classLevel: book.classLevel, subject: book.subject, page: 95, text: PAGE_95 },
    { bookId: book._id, classLevel: book.classLevel, subject: book.subject, page: 96, text: PAGE_96 },
  ]);
  return book;
};

// the stub: the first call writes the questions, the second reads them again
const stub = (written, secondAnswers) => {
  const calls = [];
  const ask = async (messages) => {
    calls.push(messages);
    const second = /answer multiple-choice questions carefully/.test(messages[0].content);
    return { text: JSON.stringify(second ? { answers: secondAnswers } : { questions: written }), model: 'stub', provider: 'stub', continued: 0, finish: 'stop' };
  };
  return { ask, calls };
};

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  ({ Textbook, TextbookPage } = require('../dist/modules/minerva/models/textbook.model.js'));
  bq = require('../dist/modules/minerva/bookQuestions.js');
  ({ roomForPlayers } = require('../dist/services/socket.service.js'));
  ({ errorAnswer } = require('../dist/shared/utils/sendError.js'));
  await TextbookPage.init();
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('the checks: quote on the page, calculator, number options', () => {
  assert.equal(bq.quoteOnPage('chlorophyll in the leaves  absorbs light energy', PAGE_95), true);
  assert.equal(bq.quoteOnPage('chlorophyll in the roots absorbs light energy', PAGE_95), false);
  assert.equal(bq.quoteOnPage('leaves', PAGE_95), false, 'too short to mean anything');
  assert.equal(bq.isNumberOption('60 km/h'), true);
  assert.equal(bq.isNumberOption('Chlorophyll'), false);
  assert.equal(bq.calculatorCheck('120/2', ['40 km/h', '60 km/h', '240 km/h', '122 km/h'], 1), 'MATCH');
  assert.equal(bq.calculatorCheck('120/2', ['40 km/h', '60 km/h', '240 km/h', '122 km/h'], 2), 'WRONG');
  assert.equal(bq.calculatorCheck('', ['40 km/h', '60 km/h', '240 km/h', '122 km/h'], 1), 'NO_SUM');
  assert.equal(bq.calculatorCheck('', ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Water'], 0), 'NOT_A_SUM');
  // a Hindi book in a legacy font reads as Latin letters: refused; real Devanagari is kept
  const tb = require('../dist/modules/minerva/textbooks.js');
  const legacy = 'gekjs vklikl ds ÊO; foKku vkSj izkS|ksfxdh fVIi.kh ekWM~;wy gekjs vklikl ds ÊO; d.kksa ls cus gSa tks';
  const devanagari = 'हमारे आस पास के पदार्थ विज्ञान और प्रौद्योगिकी पदार्थ कणों से बने हैं जो लगातार गति करते रहते हैं';
  assert.equal(tb.readable(legacy, 'Hindi'), false);
  assert.equal(tb.readable(devanagari, 'Hindi'), true);
  assert.equal(tb.readable(legacy, 'English'), true, 'an English page is only checked for letters');
  assert.equal(bq.schoolClass('Class 10'), '10');
  assert.equal(bq.schoolClass('undergrad'), '');
  assert.equal(bq.sameBoard('CBSE', 'NCERT'), true);
  assert.equal(bq.sameSubject('Maths', 'Mathematics'), true);
});

test('a school class with no uploaded book gets NO_TEXTBOOK and the AI is not asked', async () => {
  const { ask, calls } = stub([], []);
  await assert.rejects(bq.questionsFromBook({ board: 'GSEB', standard: '9', subject: 'Science', topic: 'Motion', count: 5, ask }),
    (e) => e.code === 'NO_TEXTBOOK' && /kitab nahi judi/.test(e.message));
  assert.equal(calls.length, 0);
});

test('only questions that pass every check are kept, each with its page', async () => {
  await addBook();
  const written = [
    { question: 'What do plants make their food by?', options: ['Photosynthesis', 'Respiration', 'Digestion', 'Transpiration'], correctAnswer: 0, explanation: 'Page 95.', page: 95, quote: 'Plants make their food by photosynthesis' },
    { question: 'Which gas is given out?', options: ['Oxygen', 'Nitrogen', 'Hydrogen', 'Helium'], correctAnswer: 0, page: 95, quote: 'Nitrogen is given out by the roots at night' },
    { question: 'A car covers 120 km in 2 hours. Its average speed?', options: ['40 km/h', '60 km/h', '240 km/h', '122 km/h'], correctAnswer: 1, page: 96, quote: 'A car covers 120 km in 2 hours, so its average speed is 60 km per hour', calc: '120/2' },
    { question: 'Same car, but the key is wrong?', options: ['40 km/h', '60 km/h', '240 km/h', '122 km/h'], correctAnswer: 2, page: 96, quote: 'Speed is distance divided by time', calc: '120/2' },
    { question: 'What absorbs light energy?', options: ['Chlorophyll', 'Water', 'Oxygen', 'Carbohydrates'], correctAnswer: 0, page: 95, quote: 'Chlorophyll in the leaves absorbs light energy' },
    { question: 'A number answer with no sum?', options: ['1 km', '2 km', '3 km', '4 km'], correctAnswer: 0, page: 96, quote: 'Speed is distance divided by time' },
    { question: 'Question from a page that was not given', options: ['a1', 'b2', 'c3', 'd4x'], correctAnswer: 0, page: 300, quote: 'something' },
  ];
  // the second reading: agrees on #1 and #3, disagrees on what became #3 (chlorophyll)
  const { ask, calls } = stub(written, [{ n: 1, answer: 0 }, { n: 2, answer: 1 }, { n: 3, answer: 2 }]);
  const set = await bq.questionsFromBook({ board: 'CBSE', standard: 'Class 10', subject: 'Science', topic: 'Life Processes', count: 3, ask });
  assert.equal(set.source, 'TEXTBOOK');
  assert.deepEqual(set.questions.map((q) => q.question), ['What do plants make their food by?', 'A car covers 120 km in 2 hours. Its average speed?']);
  assert.deepEqual(set.questions.map((q) => q.page), [95, 96]);
  assert.equal(set.questions[1].checks.calculator, 'MATCH');
  assert.equal(set.questions[0].sourceUrl, 'https://ncert.nic.in/textbook.php?jesc1=6-13');
  const reasons = set.dropped.map((d) => d.reason).join(' | ');
  assert.match(reasons, /quote is not on page 95/);
  assert.match(reasons, /calculator gives another option/);
  assert.match(reasons, /without a sum/);
  assert.match(reasons, /no page of the given pages/);
  assert.match(reasons, /second reading chose another option/);
  // the pages went to the AI; nothing is made up to reach the count
  assert.match(calls[0][1].content, /\[PAGE 95\]/);
  assert.ok(set.questions.length < 3);
});

test('a topic that is not in the book is refused; a level with no board book is marked AI_GENERAL', async () => {
  const { ask } = stub([], []);
  await assert.rejects(bq.questionsFromBook({ board: 'NCERT', standard: '10', subject: 'Science', topic: 'French revolution Napoleon', count: 3, ask }), (e) => e.code === 'NO_TEXTBOOK');
  const g = stub([{ question: 'What is 12 × 12?', options: ['124', '144', '154', '164'], correctAnswer: 1, calc: '12*12' }], [{ n: 1, answer: 1 }]);
  const set = await bq.questionsFromBook({ board: '', standard: 'undergrad', subject: 'Maths', topic: 'Arithmetic', count: 1, ask: g.ask });
  assert.equal(set.source, 'AI_GENERAL');
  assert.equal(set.questions[0].page, undefined);
  assert.doesNotMatch(g.calls[0][1].content, /TEXTBOOK PAGES/);
});

test('the room sent to players never carries the answer, its explanation or the book words', () => {
  const q = { question: 'Q', options: ['a', 'b', 'c', 'd'], correctAnswer: 2, explanation: 'why', evidence: 'the book says', page: 95 };
  const r = roomForPlayers({ playerQuestions: { u1: [q] }, sharedQuestionSets: { 'A-10': [q] }, questions: [q] });
  for (const x of [r.playerQuestions.u1[0], r.sharedQuestionSets['A-10'][0], r.questions[0]]) {
    assert.equal(x.correctAnswer, undefined);
    assert.equal(x.explanation, undefined);
    assert.equal(x.evidence, undefined);
    assert.equal(x.page, 95, 'the page number is shown with the question');
  }
});

test('API: battle and live exam answer NO_TEXTBOOK plainly; with a book and no AI key, AI_UNAVAILABLE', async () => {
  const student = signToken(await makeUser({ grade: '8' }));
  const noBook = await call('/api/future-education/battle/room', student, { method: 'POST', body: { mode: 'SOLO_VS_AI', subject: 'Science', topic: 'Light', board: 'GSEB', grade: '8' } });
  assert.equal(noBook.status, 422, JSON.stringify(noBook.body));
  assert.equal(noBook.body.code, 'NO_TEXTBOOK');
  const live = await call('/api/future-education/live-exam/room', student, { method: 'POST', body: { standard: '8', board: 'GSEB', subject: 'Science', topic: 'Light' } });
  assert.equal(live.status, 422);
  assert.equal(live.body.code, 'NO_TEXTBOOK');
  // the book of class 10 is there (added above); the test server has no AI key
  const withBook = await call('/api/future-education/battle/room', student, { method: 'POST', body: { mode: 'SOLO_VS_AI', subject: 'Science', topic: 'Life Processes', board: 'NCERT', grade: '10' } });
  assert.equal(withBook.status, 503, JSON.stringify(withBook.body));
  assert.equal(withBook.body.code, 'AI_UNAVAILABLE');
  const noGrade = await call('/api/future-education/battle/room', signToken(await makeUser()), { method: 'POST', body: { mode: 'SOLO_VS_AI', subject: 'Science', topic: 'Light', board: 'GSEB' } });
  assert.equal(noGrade.status, 400, 'no invented class');
});

test('an unexpected error answers with a ref, never the raw message', () => {
  const a = errorAnswer(new Error('E11000 duplicate key mongodb://secret'));
  assert.equal(a.status, 500);
  assert.match(a.body.message, /^Something went wrong \(ref [0-9a-f]{8}\)$/);
  const b = errorAnswer(Object.assign(new Error('kitab nahi judi'), { status: 422, code: 'NO_TEXTBOOK' }));
  assert.deepEqual([b.status, b.body.code], [422, 'NO_TEXTBOOK']);
});
