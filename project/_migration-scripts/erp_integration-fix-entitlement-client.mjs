// Adds the entitlement call to the BRTS ERP client (contract §7.1) and fixes the last type
// errors of the class-test scheduler and the battle notes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, '..');

const edit = (file, pairs) => {
  const p = path.join(SRC, file);
  let s = fs.readFileSync(p, 'utf8');
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  let count = 0;
  for (const [a, b] of pairs) {
    const a2 = a.split('\n').join(eol);
    const b2 = b.split('\n').join(eol);
    const n = s.split(a2).length - 1;
    if (n) { s = s.split(a2).join(b2); count += n; }
    else console.log('not found in', file, ':', a.split('\n')[0].slice(0, 70));
  }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`${file}: ${count} spot(s)`);
};

// 1. the entitlement of one person (the ERP answers with the limits of the school)
edit('erp_integration/erp_me_api.service.ts', [
  [
    '    async getExams(): Promise<ERPApiResponse<ERPExam[]>> {',
    [
      '    /**',
      '     * The entitlement of one person (contract §7.1): the limits the school gave.',
      '     */',
      '    async getEntitlement(permanentBrtsId: string): Promise<ERPApiResponse<any>> {',
      "        return this.request({ method: 'GET', url: `/integrations/brts/entitlement/${encodeURIComponent(permanentBrtsId)}` });",
      '    }',
      '',
      '    async getExams(): Promise<ERPApiResponse<ERPExam[]>> {',
    ].join('\n'),
  ],
]);

// 2. the scheduler asks for the entitlement the way the client offers it
edit('minerva/services/class_test_scheduler.service.ts', [
  ['client.getEntitlementBundle(', 'client.getEntitlement('],
  ['            test.approvedBy = new mongoose.Types.ObjectId(String(teacherId));', '            test.approvedBy = new mongoose.Types.ObjectId(String(teacherId));'],
]);

// 3. the battle notes: the student id is the id it is, and the result is a plain row
edit('minerva/services/teacher_battle_notes.service.ts', [
  [
    '        battle.results.push({\n            studentId,',
    '        battle.results.push({\n            studentId: new mongoose.Types.ObjectId(String(studentId)),',
  ],
  [
    '            ...r.toObject(),',
    '            ...(typeof (r as any).toObject === \'function\' ? (r as any).toObject() : r),',
  ],
]);
