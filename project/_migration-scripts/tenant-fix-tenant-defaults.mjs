// Removes the fake tenant / student defaults from the BRTS tenant controller.
// (The demo school and the demo student are gone: a call without a school is refused.)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const p = path.join(HERE, 'tenant.controller.ts');
let s = fs.readFileSync(p, 'utf8');
const eol = s.includes('\r\n') ? '\r\n' : '\n';

const anchor = "import { WebhookDispatcherService } from './webhook_dispatcher.service';";
const helper = [
  anchor,
  '',
  '// The school a call is about. It comes from the call (the ERP sends it) or from the header.',
  '// There is no default school: a call without a school is refused, so it can never land in a',
  '// school that does not exist (the demo school of the earlier rounds is gone).',
  "const orgOf = (req: Request, bodyTenant?: string): string =>",
  "  String(bodyTenant || (req.headers['x-tenant-org-id'] as string) || '').trim();",
  '',
  'const requireOrg = (req: Request, res: Response, bodyTenant?: string): string | null => {',
  '  const orgId = orgOf(req, bodyTenant);',
  '  if (!orgId) {',
  '    res.status(400).json({',
  "      success: false,",
  "      error: 'TENANT_REQUIRED',",
  "      message: 'The school is not known: send the school id in the body or in the X-Tenant-Org-ID header.',",
  '    });',
  '    return null;',
  '  }',
  '  return orgId;',
  '};',
].join('\n');
if (!s.includes(helper)) {
  if (!s.includes(anchor)) throw new Error('the anchor is gone');
  s = s.replace(anchor, helper);
}

const reps = [
  [
    "      const orgId = tenantId || (req.headers['x-tenant-org-id'] as string) || 'mount_carmel_school';",
    '      const orgId = requireOrg(req, res, tenantId);\n      if (!orgId) return;',
  ],
  [
    "      const orgId = (req.headers['x-tenant-org-id'] as string) || 'mount_carmel_school';",
    '      const orgId = requireOrg(req, res);\n      if (!orgId) return;',
  ],
  [
    "      const userId = studentId || externalId || 'STU-10492';",
    [
      '      // the student must be named by the caller; there is no demo student',
      "      const userId = String(studentId || externalId || '').trim();",
      '      if (!userId) {',
      "        res.status(400).json({ success: false, error: 'STUDENT_REQUIRED', message: 'The student is not known: send the student id (studentId or externalId).' });",
      '        return;',
      '      }',
    ].join('\n'),
  ],
];

let count = 0;
for (const [a, b] of reps) {
  const a2 = a.split('\n').join(eol);
  const b2 = b.split('\n').join(eol);
  const n = s.split(a2).length - 1;
  if (n) { s = s.split(a2).join(b2); count += n; }
}
fs.writeFileSync(p, s, 'utf8');
console.log(`ok: ${count} spot(s) changed`);
