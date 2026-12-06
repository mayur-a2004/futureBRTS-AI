/**
 * Checks that every route named in the guides of the BRTS really exists.
 * A guide that names a route the server does not have sends the owner to a dead end.
 *
 * Run: node scripts/check-guide-routes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const read = (p) => fs.readFileSync(p, 'utf8');

// every route of the gateway
const routes = new Set();
const mounts = new Map();
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.ts')) {
      const src = read(full);
      const prefixes = [];
      for (const m of src.matchAll(/router\.use\(\s*['"]([^'"]+)['"]/g)) prefixes.push(m[1]);
      for (const m of src.matchAll(/app\.use\(\s*['"]([^'"]+)['"]/g)) prefixes.push(m[1]);
      mounts.set(full, prefixes);
      for (const m of src.matchAll(/router\.(get|post|put|patch|delete)\(\s*(['"`])([^'"`]+)\2/g)) {
        const local = m[3];
        routes.add(local);
        for (const pre of prefixes) routes.add((pre === '/' ? '' : pre) + local);
      }
    }
  }
};
walk(SRC);

const norm = (r) => r.replace(/:[A-Za-z0-9_]+/g, ':x');
const all = new Set([...routes].map(norm));

/** Does the route of the server answer this path? A segment with :name answers any value. */
const routeAnswers = (pattern, path) => {
  const a = pattern.split('/').filter(Boolean);
  const b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) continue;
    if (a[i].toLowerCase() !== b[i].toLowerCase()) return false;
  }
  return true;
};

// the guides of the BRTS
const guideDir = path.join(ROOT, '..', 'docs', 'guides');
const missing = [];
let total = 0;
if (fs.existsSync(guideDir)) {
  for (const name of fs.readdirSync(guideDir)) {
    if (!name.endsWith('.md')) continue;
    const text = read(path.join(guideDir, name));
    // the routes of the app (they start with a slash) and the routes of the API
    const named = [...new Set([
      ...[...text.matchAll(/`(\/[A-Za-z0-9\-_/:.\[\]{}]+)`/g)].map((m) => m[1]),
      ...[...text.matchAll(/`(?:GET|POST|PUT|PATCH|DELETE)\s+(\/[A-Za-z0-9\-_/:.\[\]]+)/g)].map((m) => m[1]),
    ])];
    for (const r of named) {
      // a path of the app (a screen) is not a route of the server: it is checked by the build
      if (!r.startsWith('/api/')) continue;
      total++;
      const ok = all.has(norm(r)) || [...routes].some((backend) => routeAnswers(backend, r));
      if (!ok) missing.push({ file: name, route: r });
    }
  }
}

if (missing.length) {
  console.error(`✗ ${missing.length} of ${total} API routes named in the guides do not exist:`);
  for (const m of missing) console.error(`   ${m.route}   (${m.file})`);
  process.exit(1);
}
console.log(`✓ Every API route named in the guides (${total}) exists in the gateway.`);
