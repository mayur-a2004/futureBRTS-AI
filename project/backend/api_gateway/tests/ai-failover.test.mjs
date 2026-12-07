// AI failover: when the free Groq budget is used up the answer comes from NVIDIA, and an NVIDIA
// model that NVIDIA has retired (410 "end of life") is skipped for one the key may still use.
// Found 2026-12-07: the admin's NVIDIA model had been retired, so every Groq limit ended in 503.
// No real provider is called: both are a local stand-in on 127.0.0.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const calls = [];
let groqMode = 'tpd';
let server;

const reply = (res, status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };
const answer = (res, text) => reply(res, 200, { choices: [{ message: { content: text }, finish_reason: 'stop' }] });

test.before(async () => {
  server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => { raw += d; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      calls.push(`${req.method} ${req.url} ${body.model || ''}`.trim());
      if (req.url.startsWith('/groq/')) {
        if (groqMode === 'ok') return answer(res, `groq says 391 (${body.model})`);
        return reply(res, 429, { error: { message: 'Rate limit reached for model on tokens per day (TPD): Limit 200000. Please try again in 15m2s.' } });
      }
      if (req.url === '/nv/models') return reply(res, 200, { data: [{ id: 'nvidia/nv-embedqa-mistral-7b-v2' }, { id: 'old/retired-chat' }, { id: 'acme/live-chat' }] });
      if (req.url === '/nv/chat/completions') {
        if (body.model === 'admin/chosen-but-retired' || body.model === 'old/retired-chat') return reply(res, 410, { detail: `The model '${body.model}' has reached its end of life.` });
        if (body.model === 'acme/live-chat') return answer(res, 'nvidia says 391');
        return reply(res, 404, { detail: 'Not found for account' });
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
    NVIDIA_MODEL_CHAT_PRIMARY: 'admin/chosen-but-retired', NVIDIA_MODEL_CHAT_SECONDARY: '',
  });
});
test.after(() => server?.close());

test('Groq daily limit used up → the answer comes from a NVIDIA model that still answers', async () => {
  const { askModel, nvidiaState } = require('../dist/shared/services/chat/llm.js');
  const r = await askModel([{ role: 'user', content: 'What is 17*23?' }], { tier: 'answer', maxTokens: 50 });
  assert.equal(r.provider, 'nvidia');
  assert.equal(r.model, 'acme/live-chat', 'the model that really answered is reported');
  assert.match(r.text, /391/);
  assert.ok(calls.some(c => c.startsWith('POST /groq/')), 'Groq was tried first');
  assert.ok(calls.includes('POST /nv/chat/completions admin/chosen-but-retired'), "the admin's model was tried");
  assert.ok(!calls.some(c => c.includes('nv-embedqa')), 'an embedding model is never asked to chat');
  const st = nvidiaState();
  assert.equal(st.using, 'acme/live-chat');
  assert.deepEqual(st.retired.map(x => x.model).sort(), ['admin/chosen-but-retired', 'old/retired-chat']);
});

test('the next question goes straight to the NVIDIA model that worked (no retired model again)', async () => {
  const { askModel } = require('../dist/shared/services/chat/llm.js');
  calls.length = 0;
  const r = await askModel([{ role: 'user', content: 'Again?' }], { tier: 'answer', maxTokens: 50 });
  assert.equal(r.model, 'acme/live-chat');
  const nv = calls.filter(c => c.startsWith('POST /nv/'));
  assert.deepEqual(nv, ['POST /nv/chat/completions acme/live-chat']);
});

test('when Groq has room again, Groq answers first', async () => {
  const { askModel } = require('../dist/shared/services/chat/llm.js');
  groqMode = 'ok';
  // the stand-in said "try again in 15 min"; a new process would not remember it, so ask a new model list
  process.env.GROQ_MODEL_PRIMARY = 'fresh/groq-model';
  const r = await askModel([{ role: 'user', content: 'Hi' }], { tier: 'answer', maxTokens: 50 });
  assert.equal(r.provider, 'groq');
  assert.equal(r.model, 'fresh/groq-model');
});

test('the admin key check uses a model NVIDIA still serves', async () => {
  const { checkNvidiaKey } = require('../dist/shared/services/chat/llm.js');
  const c = await checkNvidiaKey('test-nvidia');
  assert.equal(c.status, 200);
  assert.equal(c.model, 'acme/live-chat');
});
