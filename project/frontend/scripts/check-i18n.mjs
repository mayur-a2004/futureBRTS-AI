// Checks that every language of the interface has every key of the English one.
// A key that is missing in Hindi or Gujarati would show the English text on that
// screen, which looks like the translation was never finished.
//
// Run: node scripts/check-i18n.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(ROOT, 'src', 'i18n', 'strings.ts');
const src = fs.readFileSync(file, 'utf8');

/** the keys of one table, e.g. "  'portal.title': '…'," */
const keysOf = (tableName) => {
  const start = src.indexOf(`const ${tableName}`);
  if (start < 0) throw new Error(`table ${tableName} not found`);
  const bodyStart = src.indexOf('{', start);
  let depth = 0;
  let end = bodyStart;
  for (let i = bodyStart; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  const body = src.slice(bodyStart, end + 1);
  return [...body.matchAll(/'([a-zA-Z][\w.]*)'\s*:/g)].map((m) => m[1]);
};

const en = keysOf('en');
const hi = keysOf('hi');
const gu = keysOf('gu');

let bad = 0;
for (const [lang, keys] of [['hi', hi], ['gu', gu]]) {
  const missing = en.filter((k) => !keys.includes(k));
  const extra = keys.filter((k) => !en.includes(k));
  if (missing.length) {
    console.error(`✗ ${lang} is missing ${missing.length} key(s):`);
    for (const k of missing) console.error(`   ${k}`);
    bad++;
  }
  if (extra.length) {
    console.error(`✗ ${lang} has ${extra.length} key(s) that English does not have:`);
    for (const k of extra) console.error(`   ${k}`);
    bad++;
  }
}

if (bad) process.exit(1);

// every t('key') used in the code must exist in the table
const srcDir = path.join(ROOT, 'src');
const used = new Map();
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(e.name)) {
      const text = fs.readFileSync(full, 'utf8');
      for (const m of text.matchAll(/\bt\(\s*'([^']+)'/g)) {
        if (!used.has(m[1])) used.set(m[1], full);
      }
    }
  }
};
walk(srcDir);

const unknown = [...used.entries()].filter(([k]) => !en.includes(k));
if (unknown.length) {
  console.error(`✗ ${unknown.length} key(s) are used in the code but not in the table:`);
  for (const [k, f] of unknown) console.error(`   ${k}   (${path.relative(ROOT, f)})`);
  process.exit(1);
}

console.log(`✓ Every language has every key (${en.length} keys × ${hi.length + gu.length + 1} tables), and all ${used.size} used keys exist.`);
