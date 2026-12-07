#!/usr/bin/env node
// BRTS guard: no fake data, no raw error text to the user, no live-site URLs in the app.
// Run: node project/scripts/check-clean.mjs            (exit 1 when something NEW breaks a rule)
//      node project/scripts/check-clean.mjs --update   (write the baseline again: only after fixing)
//
// Old findings are listed in check-clean-baseline.json (file + rule → count). A commit may lower a
// count, never raise it, and a new file starts at zero. The pre-commit hook (.githooks/pre-commit)
// runs this on every commit.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCAN = ['backend/api_gateway/src', 'frontend/src', 'worker/src'];
const BASELINE = path.join(PROJECT, 'scripts', 'check-clean-baseline.json');
const SKIP = [/\.d\.ts$/, /[\\/](tests?|__tests__|scripts)[\\/]/, /\.test\.[jt]sx?$/, /[\\/]i18n[\\/]/];

const CATCH_VAR = '(?:err|error|e|ex|exc|err2|dbErr|stepErr)';
const RULES = [
  // raw error text sent to a person (a database message, a path, a key name can be in it)
  { id: 'error-leak', why: 'Raw error text in an answer: use sendError(res, err) / errorAnswer(err)', only: 'backend',
    re: new RegExp(`(\\.json\\(|\\.send\\(|\\.write\\(|\\.emit\\()[^;]*\\b${CATCH_VAR}\\??\\.(message|stack)\\b`) },
  { id: 'error-leak-helper', why: 'Raw error text through a local error() helper: use sendError(res, err)', only: 'backend',
    re: new RegExp(`\\berror\\(\\s*res\\s*,\\s*${CATCH_VAR}\\??\\.message`) },
  // invented records and people
  { id: 'mock-array', why: 'MOCK_/SAMPLE_/DUMMY_/FAKE_/DEMO_ data array', re: /const\s+(MOCK|INITIAL|SAMPLE|DUMMY|FAKE|DEMO)_[A-Z0-9_]+\s*(:[^=]+)?=\s*\[\s*[{'"`0-9]/ },
  { id: 'fake-person', why: 'Invented person shown as real', re: /['"`](Demo Student|ERP Student|John Doe|Jane Doe|Aarav Patel|Test Student|Academic Scholar|Faculty Teacher)['"`]/ },
  { id: 'lorem', why: 'Placeholder text', re: /\blorem ipsum\b/i },
  { id: 'stock-photo', why: 'Stock / random photo used as a real person', re: /images\.unsplash\.com|randomuser\.me|pravatar\.cc|picsum\.photos/ },
  // invented values when the real one is missing
  { id: 'master-fallback', why: 'Board / class / subject that falls back to a written value: leave it empty', re: /(\|\||\?\?)\s*['"`](CBSE|GSEB|ICSE|NCERT|Class \d+|CLASS \d+|class_\d+|Mathematics|Science|General)['"`]/ },
  { id: 'number-fallback', why: 'Score / count / amount that falls back to a written number: use 0', re: /(score|count|marks|amount|rate|total|points|percent|percentage|level|xp|coins|hits|rating|attendance)\w*\)?\s*(\|\||\?\?)\s*[1-9]\d*(\.\d+)?\b/i },
  { id: 'fake-id', why: 'An id / number / phone written as the fallback of a real one: show "—"', re: /(\|\||\?\?)\s*['"`](\+91[\s\d]{6,}|[A-Z]{2,}[-A-Z]*-?\d{3,}[-\d]*|\d{4}-\d{4}-\d{4})['"`]/ },
  { id: 'fallback-list', why: 'A written list shown when the real list is empty: show "nothing yet" instead', re: /(\.length\s*(>\s*0)?\s*\?\s*[\w.]+\s*:|\|\||\?\?)\s*\[\s*$/ },
  { id: 'random-figure', why: 'A figure shown to people made by Math.random()', only: '.tsx', re: /\{[^}]*Math\.random\(\)[^}]*\}/ },
  { id: 'hardcoded-year', why: 'Hardcoded session year: use the date', re: /['"`](SESSION |Academic Year )?20(2[4-9])-(2[5-9])['"`]/ },
  // the app must not talk to the live site from a copied build
  { id: 'live-url', why: 'Live-site URL in the app: use a relative /api path or window.location.origin', only: 'frontend', re: /https?:\/\/(www\.)?futurebrts\.com\/(api|socket)/ },
  // secrets
  { id: 'secret-literal', why: 'A key written in the code', re: /['"`](sk_sec_[0-9a-f]{8,}|gsk_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{30,})['"`]/ },
];

const files = [];
const walk = (d) => {
  for (const f of fs.readdirSync(d)) {
    if (f === 'node_modules' || f === 'dist' || f.startsWith('.')) continue;
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(f) && !SKIP.some(r => r.test(p))) files.push(p);
  }
};
for (const s of SCAN) { const d = path.join(PROJECT, s); if (fs.existsSync(d)) walk(d); }

const found = {};        // "file|rule" → [lines]
for (const file of files) {
  const rel = path.relative(PROJECT, file).replace(/\\/g, '/');
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line) || /safe-error:|rule:/.test(line)) return;
    const code = line.replace(/\{\/\*.*?\*\/\}/g, '').replace(/\s\/\/\s.*$/, '');
    for (const r of RULES) {
      if (r.only && !rel.includes(r.only)) continue;
      if (r.re.test(code)) (found[`${rel}|${r.id}`] ||= []).push(`${i + 1}: ${line.trim().slice(0, 140)}`);
    }
  });
}

const counts = Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.length]));
if (process.argv.includes('--update')) {
  fs.writeFileSync(BASELINE, JSON.stringify(Object.fromEntries(Object.entries(counts).sort()), null, 1) + '\n');
  console.log(`baseline written: ${Object.values(counts).reduce((a, b) => a + b, 0)} old findings in ${Object.keys(counts).length} file/rule pairs`);
  process.exit(0);
}

const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, 'utf8')) : {};
const worse = [], better = [];
for (const [k, n] of Object.entries(counts)) if (n > (base[k] || 0)) worse.push([k, n, base[k] || 0]);
for (const [k, n] of Object.entries(base)) if ((counts[k] || 0) < n) better.push([k, counts[k] || 0, n]);

const why = Object.fromEntries(RULES.map(r => [r.id, r.why]));
if (worse.length) {
  console.error('✗ New fake data / raw errors / live URLs (fix them; do not raise the baseline):\n');
  for (const [k, n, was] of worse) {
    const [file, rule] = k.split('|');
    console.error(`${file}  [${rule}] ${why[rule]}  (${was} → ${n})`);
    for (const l of found[k].slice(0, 6)) console.error(`    ${l}`);
  }
  process.exit(1);
}
const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(`✓ check-clean: nothing new. Old findings left: ${total}.` + (better.length ? ` ${better.length} file/rule pairs went down: run with --update to lock that in.` : ''));
