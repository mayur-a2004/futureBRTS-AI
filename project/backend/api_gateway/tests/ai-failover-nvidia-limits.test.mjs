// NVIDIA's free tier: a minute limit for the whole key (429) and models that sometimes answer
// nothing. Found 2026-12-08 on the real key: after Groq's daily limit the answer still failed,
// because a 429 ended the answer at once and a model that timed out was not replaced by another.
// No real provider is called: a local stand-in on 127.0.0.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const calls = [];
let limitLeft = 1; // how many 429 answers the stand-in still gives
let server;

const reply = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };

test.before(async () => {
  server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      calls.push(`${req.url} ${body.model || ''}`.trim());
      if (req.url.startsWith('/groq/')) return reply(res, 429, { error: { message: 'Rate limit reached on tokens per day (TPD). Please try again in 20m.' } });
      if (req.url === '/nv/models') return reply(res, 200, { data: [{ id: 'acme/empty-chat' }, { id: 'acme/broken-chat' }, { id: 'acme/good-chat' }] });
      if (req.url === '/nv/chat/completions') {
        if (limitLeft > 0) { limitLeft--; return reply(res, 429, { detail: 'Too many requests' }, { 'retry-after': '1' }); }
        if (body.model === 'acme/empty-chat') return reply(res, 200, { choices: [{ message: { content: '' }, finish_reason: 'length' }] });
        if (body.model === 'acme/broken-chat') return reply(res, 502, { detail: 'upstream error' });
        if (body.model === 'acme/good-chat') return reply(res, 200, { choices: [{ message: { content: 'good says 391' }, finish_reason: 'stop' }] });
      }
      reply(res, 404, {});
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  Object.assign(process.env, {
    GROQ_BASE_URL: `${base}/groq/v1`, NVIDIA_BASE_URL: `${base}/nv`,
    GROQ_API_KEY: 'test-groq', NVIDIA_API_KEY: 'test-nvidia',
    AI_GROQ_KEY: '', AI_NVIDIA_KEY: '', OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', GOOGLE_API_KEY: '', OPENROUTER_API_KEY: '', BLUESMINDS_API_KEY: '',
    SYSTEM_AI_PROVIDER: 'groq', AI_LIVE_PROVIDER: '', AI_TIMEOUT_MS: '10000',
    NVIDIA_MODEL_CHAT_PRIMARY: '', NVIDIA_MODEL_CHAT_SECONDARY: '',
  });
});
test.after(() => server?.close());

test('a NVIDIA minute limit (429) is waited out, then a model that answers nothing is replaced by the next one', async () => {
  const { askModel, nvidiaState } = require('../dist/shared/services/chat/llm.js');
  const t = Date.now();
  const r = await askModel([{ role: 'user', content: 'What is 17*23?' }], { tier: 'answer', maxTokens: 50 });
  assert.equal(r.provider, 'nvidia');
  assert.equal(r.model, 'acme/good-chat');
  assert.match(r.text, /391/);
  assert.ok(Date.now() - t >= 1000, 'it waited for the retry-after of the 429');
  const nv = calls.filter(c => c.startsWith('/nv/chat'));
  assert.deepEqual(nv.slice(-3), ['/nv/chat/completions acme/empty-chat', '/nv/chat/completions acme/broken-chat', '/nv/chat/completions acme/good-chat'], 'empty → broken → good, one after the other');
  const st = nvidiaState();
  assert.equal(st.using, 'acme/good-chat');
  assert.deepEqual(st.resting.sort(), ['acme/broken-chat', 'acme/empty-chat']);
});

test('the next answer goes straight to the model that answered; the resting ones are not asked', async () => {
  const { askModel } = require('../dist/shared/services/chat/llm.js');
  calls.length = 0;
  const r = await askModel([{ role: 'user', content: 'Again' }], { tier: 'answer', maxTokens: 50 });
  assert.equal(r.model, 'acme/good-chat');
  assert.deepEqual(calls.filter(c => c.startsWith('/nv/chat')), ['/nv/chat/completions acme/good-chat']);
});
