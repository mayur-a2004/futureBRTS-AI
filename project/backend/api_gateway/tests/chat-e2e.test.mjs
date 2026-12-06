// The chat as a customer uses it, over HTTP, on a local _test database. With no AI provider the
// Builder chat and Minerva must say plainly that the AI is not connected — never an invented answer.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, connectTest, dropTest, BASE_URL } from './harness.mjs';

let server;
before(async () => { await connectTest(); server = await startServer(); });
after(async () => { await server?.stop(); await dropTest(); });

const post = async (path, body) => {
    const res = await fetch(`${BASE_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, text: await res.text() };
};

test('Builder chat (direct guest user): no AI connected -> an honest error, no made-up answer', async () => {
    const s = await post('/api/builder/session', { title: 'e2e', initialPrompt: '' });
    assert.ok(s.status < 300, `session: ${s.status} ${s.text.slice(0, 200)}`);
    const id = JSON.parse(s.text).session?._id;
    assert.ok(id);
    const r = await post(`/api/builder/session/${id}/message/stream`, { content: 'What is 17 x 23?' });
    const events = r.text.split('\n').filter(l => l.startsWith('data: {')).map(l => JSON.parse(l.slice(6)));
    const answer = events.filter(e => e.type === 'text').map(e => e.token).join('');
    assert.doesNotMatch(answer, /391/, 'no answer can come from a model that is not connected');
    const said = JSON.stringify(events);
    assert.match(said, /AI_UNAVAILABLE|not connected|switched off|band/i, `the user is told the AI is not available: ${said.slice(0, 300)}`);
});

test('Minerva (direct guest user): no AI connected -> 503 AI_UNAVAILABLE, nothing invented', async () => {
    const r = await post('/api/future-education/chat', { message: 'Explain photosynthesis' });
    assert.equal(r.status, 503, r.text.slice(0, 300));
    const body = JSON.parse(r.text);
    assert.equal(body.code, 'AI_UNAVAILABLE');
    assert.equal(body.reply, undefined);
    assert.equal(body.lab_config, undefined);
});

test('Minerva: an empty message is refused with 400', async () => {
    const r = await post('/api/future-education/chat', { message: '   ' });
    assert.equal(r.status, 400);
});
