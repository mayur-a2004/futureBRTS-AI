// Makes the rest of the BRTS code compile:
//   - the login carries the session version (the schema has it);
//   - an arena room may hold its questions (the room keeps them);
//   - a file answer carries its content type as a string;
//   - the class-test model is exported once.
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

// 1. the login: the session version
edit('auth/user.model.ts', [
  [
    'export interface IUser extends Document {\n    firstName: string;',
    [
      'export interface IUser extends Document {',
      '    sessionVersion?: number;   // every session of the login ends when it goes up',
      '    firstName: string;',
    ].join('\n'),
  ],
]);

// 2. the arena room keeps its questions
edit('minerva/models/quiz_battle.model.ts', [
  [
    "const ArenaRoomSchema: Schema = new Schema({\n    roomCode: { type: String, required: true, unique: true, index: true },",
    [
      'const ArenaRoomSchema: Schema = new Schema({',
      "    questions: { type: [Schema.Types.Mixed], default: [] },   // the questions of the room (the answers are removed for the players)",
      "    roomCode: { type: String, required: true, unique: true, index: true },",
    ].join('\n'),
  ],
  [
    'export interface IArenaRoom extends Document {\n    roomCode: string;',
    [
      'export interface IArenaRoom extends Document {',
      '    questions?: any[];      // the questions of the room',
      '    roomCode: string;',
    ].join('\n'),
  ],
]);

// 3. the file answer: the content type is a string
edit('erp_integration/school_files_proxy.service.ts', [
  [
    "res.setHeader('Content-Type', erpResponse.headers['content-type'] || 'application/octet-stream');",
    "res.setHeader('Content-Type', String(erpResponse.headers['content-type'] || 'application/octet-stream'));",
  ],
]);

// 4. the class-test model is exported once
edit('minerva/models/class_test.model.ts', [
  [
    "export const ClassTestModel = mongoose.model('ClassTest', ClassTestSchema);\nexport const ClassTestSubmissionModel = mongoose.model('ClassTestSubmission', ClassTestSubmissionSchema);\n\nexport default ClassTestModel;\nexport { ClassTestSubmissionModel };",
    [
      "export const ClassTestModel = mongoose.model('ClassTest', ClassTestSchema);",
      "export const ClassTestSubmissionModel = mongoose.model('ClassTestSubmission', ClassTestSubmissionSchema);",
      '',
      'export default ClassTestModel;',
    ].join('\n'),
  ],
]);
