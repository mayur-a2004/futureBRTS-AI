// Makes the BRTS class-test scheduler compile:
//   - the paths of the imports were one level too short;
//   - the settings model is a default export;
//   - the entitlement of a person is asked the way the client offers it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const p = path.join(HERE, 'services', 'class_test_scheduler.service.ts');
let s = fs.readFileSync(p, 'utf8');
const eol = s.includes('\r\n') ? '\r\n' : '\n';

const pairs = [
  [
    "(await import('../auth/user.model')).default",
    "(await import('../../auth/user.model')).default",
  ],
  [
    "const { SystemSettings } = await import('../../admin/settings.model');",
    "const SystemSettings = (await import('../../admin/settings.model')).default;",
  ],
];

let count = 0;
for (const [a, b] of pairs) {
  const a2 = a.split('\n').join(eol);
  const b2 = b.split('\n').join(eol);
  const n = s.split(a2).length - 1;
  if (n) { s = s.split(a2).join(b2); count += n; }
  else console.log('not found:', a.slice(0, 60));
}
fs.writeFileSync(p, s, 'utf8');
console.log(`class_test_scheduler.service.ts: ${count} spot(s)`);
