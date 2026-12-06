// Removes the fake tenant / student defaults from the BRTS copilot.
// A call without a school is refused (400); a query without a student says so.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const edit = (file, pairs) => {
  const p = path.join(HERE, file);
  let s = fs.readFileSync(p, 'utf8');
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  let count = 0;
  for (const [a, b] of pairs) {
    const a2 = a.split('\n').join(eol);
    const b2 = b.split('\n').join(eol);
    const n = s.split(a2).length - 1;
    if (n) { s = s.split(a2).join(b2); count += n; }
  }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`${file}: ${count} spot(s)`);
};

edit('erp_copilot.controller.ts', [
  [
    "    const orgTenant = tenantId || req.headers['x-tenant-org-id'] || 'mount_carmel_school';",
    [
      "    // the school must be known: there is no demo school to fall back on",
      "    const orgTenant = String(tenantId || req.headers['x-tenant-org-id'] || '').trim();",
      "    if (!orgTenant) {",
      "      return res.status(400).json({ success: false, error: 'TENANT_REQUIRED', message: 'The school is not known: send the school id in the body or in the X-Tenant-Org-ID header.' });",
      '    }',
    ].join('\n'),
  ],
  [
    "    const orgTenant = tenantId || 'mount_carmel_school';",
    [
      "    const orgTenant = String(tenantId || '').trim();",
      "    if (!orgTenant) {",
      "      return res.status(400).json({ success: false, error: 'TENANT_REQUIRED', message: 'The school is not known: send the school id in the body.' });",
      '    }',
    ].join('\n'),
  ],
]);

edit('federated_query_engine.ts', [
  [
    "      const studentId = params.studentId || 'STU-10492';",
    [
      '      // the student must be named by the caller; there is no demo student',
      "      const studentId = String(params.studentId || '').trim();",
      '      if (!studentId) {',
      "        return { success: false, error: 'STUDENT_REQUIRED', message: 'The student is not known: send the student id.' };",
      '      }',
    ].join('\n'),
  ],
]);
