// Makes the BRTS teacher portal compile again and keeps it honest:
//   - the membership model does not exist in BRTS (the ERP holds the memberships), so the
//     "is this a school person?" question is asked through the ERP link of the login;
//   - the variables that the earlier round left undeclared are declared;
//   - the e-mail of the body is read (it was used but never taken out of the body).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const p = path.join(HERE, 'teacher_portal.controller.ts');
let s = fs.readFileSync(p, 'utf8');
const eol = s.includes('\r\n') ? '\r\n' : '\n';

const pairs = [
  // 1. the model that does not exist in BRTS
  [
    "import { getSchoolMembershipModel } from './school_membership.model';\n",
    '',
  ],
  [
    "      // If this is a school user (has ERP membership), they MUST use ERP SSO\n      const membership = await getSchoolMembershipModel().findOne({ erpUserId: mainUser.userId, status: 'ACTIVE' });\n      if (membership) { res.status(403).json({ success: false, error: 'ERP_MANAGED', message: 'School users must login via ERP SSO. Use \"Login with FutureBuilder\" on the BRTS portal.' }); return; }",
    [
      '      // A school person (a login that is linked to the ERP) MUST use ERP SSO.',
      '      // The memberships live in the ERP, so the link of the login is the sign here.',
      "      if (isErpLinked(mainUser) || mainUser.tenantOrgId) { res.status(403).json({ success: false, error: 'ERP_MANAGED', message: 'School users must login via ERP SSO. Use \"Login with FutureBuilder\" on the BRTS portal.' }); return; }",
    ].join('\n'),
  ],
  // 2. the user of the tenant was never declared
  [
    '      if (!user) {\n        {\n          const details = mainUser.teacherDetails || {};',
    [
      '      let user: any = null;',
      '      if (!user) {\n        {\n          const details = mainUser.teacherDetails || {};',
    ].join('\n'),
  ],
  // 3. the e-mail of the registration form was never read out of the body
  [
    "      const { name, schoolName, teacherId, schoolAddress, subject, board, medium, whatsappNumber, assignedClasses, assignedSubjects, assignedMediums, assignedBoards, assignedSchools } = req.body;",
    "      const { name, email, schoolName, teacherId, schoolAddress, subject, board, medium, whatsappNumber, assignedClasses, assignedSubjects, assignedMediums, assignedBoards, assignedSchools } = req.body;",
  ],
];

let count = 0;
for (const [a, b] of pairs) {
  const a2 = a.split('\n').join(eol);
  const b2 = b.split('\n').join(eol);
  const n = s.split(a2).length - 1;
  if (n) { s = s.split(a2).join(b2); count += n; }
  else console.log('not found:', a.split('\n')[0].slice(0, 70));
}
fs.writeFileSync(p, s, 'utf8');
console.log(`teacher_portal.controller.ts: ${count} spot(s)`);
