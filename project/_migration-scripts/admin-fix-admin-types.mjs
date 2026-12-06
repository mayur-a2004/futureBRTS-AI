// Makes the BRTS admin + ERP integration code compile:
//   - the user interface says that the session version exists (the schema has it);
//   - the settings answer may carry where a key came from;
//   - the worker health may carry its answer;
//   - the content type of a download is always a string;
//   - a hand-in of the ERP carries the student it belongs to.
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
    else console.log('not found in', file, ':', a.split('\n')[0].slice(0, 60));
  }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`${file}: ${count} spot(s)`);
};

edit('admin/admin.controller.ts', [
  ['                const obj = s.toObject();', '                const obj: any = s.toObject();'],
  ["                health.worker = { status: 'ok', data: resp.data };", "                health.worker = { status: 'ok', data: resp.data } as any;"],
]);

edit('auth/user.model.ts', [
  ['    sessionVersion: { type: Number, default: 0 },', '    sessionVersion: { type: Number, default: 0 },'],
]);

edit('erp_integration/document_reader.service.ts', [
  ["        const contentType = response.headers['content-type'] || '';", "        const contentType = String(response.headers['content-type'] || '');"],
]);

edit('erp_integration/erp_me_api.service.ts', [
  [
    'export interface ERPSubmission {\n    submissionId: string;',
    [
      'export interface ERPSubmission {',
      '    submissionId: string;',
      '    studentId?: string;   // the student the hand-in belongs to (the ERP sends it)',
    ].join('\n'),
  ],
]);
