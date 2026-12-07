/**
 * THE HARNESS OF THE TESTS OF THE BRTS GATEWAY
 *
 * The rules of the product for a test:
 *   - a test only ever touches a local database whose name ends in "_test" (never Atlas, never the
 *     live database of another product);
 *   - the server under test is the compiled one (dist/server.js), so the test runs the same code
 *     that runs in production;
 *   - the secrets of the test are made up for this run (the real .env secrets are never used);
 *   - every test run uses its own port and its own database, so two runs never meet.
 */
import { spawn } from 'child_process';
import { createRequire } from 'node:module';
import crypto from 'crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

export const GATEWAY_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

// Every test FILE gets its own port and its own database, so two files that run at the same time
// never meet. The name of the file is the last part of the name of the run.
const THIS_FILE = path.basename(process.argv[1] || 'run').replace(/\.test\.mjs$/i, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
const SUFFIX = String(process.env.TEST_DB_SUFFIX || 'qa').replace(/[^a-z0-9]/gi, '').toLowerCase();
export const TEST_DB = `futurebilder_tool_${SUFFIX}_${THIS_FILE}_test`;
export const TEST_URI = `mongodb://127.0.0.1:27027/${TEST_DB}?directConnection=true`;
// (a sum of letters gave two files the same port; a hash over 700 ports does not, for the files we have)
export const TEST_PORT = Number(process.env.TEST_PORT || 7200) + (parseInt(crypto.createHash('sha1').update(THIS_FILE).digest('hex').slice(0, 8), 16) % 700);
export const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

// Refuses anything that is not a local "_test" database.
export const assertSafeTestUri = (uri) => {
  const m = uri.match(/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/([\w-]+)(\?directConnection=true)?$/);
  if (!m || !m[3].endsWith('_test')) {
    throw new Error(`Refusing to use '${uri}': a test may only use a local database whose name ends in _test.`);
  }
  return m[3];
};
assertSafeTestUri(TEST_URI);

// The secrets of THIS test run. They are made once, so the token the test signs and the token the
// server checks are the same. The real secrets of the .env are never used.
export const TEST_JWT_SECRET = crypto.randomBytes(32).toString('hex');
const TEST_INTERNAL_KEY = crypto.randomBytes(16).toString('hex');
// a test that seals a payment key itself sets process.env.PAYMENT_ENC_KEY to this
export const TEST_PAYMENT_KEY = crypto.randomBytes(32).toString('hex');

// The environment of the server under test. The real secrets of the .env are never used.
export const serverEnv = () => ({
  ...process.env,
  PORT: String(TEST_PORT),
  MONGO_URI: 'mongodb://127.0.0.1:27027',
  MONGO_DB_NAME: TEST_DB,
  WORKER_DB_NAME: `${TEST_DB}_worker`,
  TEST_API_DB_NAME: TEST_DB,
  JWT_SECRET: TEST_JWT_SECRET,
  SYSTEM_INTERNAL_KEY: TEST_INTERNAL_KEY,
  PAYMENT_ENC_KEY: TEST_PAYMENT_KEY,
  NODE_ENV: 'test',
  AI_MODE: 'off',
  // the providers are never real in a test
  GROQ_API_KEY: '', OPENROUTER_API_KEY: '', NVIDIA_API_KEY: '', GOOGLE_API_KEY: '',
  GEMINI_API_KEY: '', OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', BLUESMINDS_API_KEY: '',
  BRAVE_SEARCH_API_KEY: '', TAVILY_API_KEY: '', SEARXNG_URL: '',
  // no curriculum watcher and no real DIKSHA in a test (a closed local port)
  CURRICULUM_WATCH_MINUTES: 'off', DIKSHA_BASE_URL: 'http://127.0.0.1:9',
  RAZORPAY_KEY: '', RAZORPAY_SECRET: '',
  ERP_BASE_URL: '', ERP_SSO_CLIENT_ID: '', ERP_SSO_CLIENT_SECRET: '',
  GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
});

/** The server of the gateway (the compiled one) on the test port. */
export const startServer = async (extraEnv = {}) => {
  const child = spawn(process.execPath, ['dist/server.js'], {
    cwd: GATEWAY_DIR,
    // extraEnv: a local stand-in of an outside service for one test file (never a real address)
    env: { ...serverEnv(), ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d.toString(); });
  child.stderr.on('data', (d) => { out += d.toString(); });

  const deadline = Date.now() + 150000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/api/integrations/erp/status`);
      if (res.ok) return { child, stop: async () => { child.kill(); } };
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  child.kill();
  throw new Error(`The server of the gateway did not start:\n${out.slice(-2000)}`);
};

/** The connection of the test to the test database. */
export const connectTest = async () => {
  await mongoose.connect(TEST_URI, { serverSelectionTimeoutMS: 10000 });
  return mongoose.connection;
};

export const dropTest = async () => {
  await mongoose.connection.dropDatabase().catch(() => {});
  await mongoose.disconnect().catch(() => {});
};

/** A token of a person, made for this test only. */
export const signToken = (user) => {
  const jwt = require('jsonwebtoken');
  return jwt.sign(
    { id: String(user._id), email: user.email, sessionVersion: user.sessionVersion || 0 },
    TEST_JWT_SECRET,
    { expiresIn: '1h' },
  );
};

/** One call to the server under test. */
export const call = async (path, token, options = {}) => {
  const { method = 'GET', body: payload } = options;
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
};
