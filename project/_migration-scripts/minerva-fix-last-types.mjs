// The last type errors of the BRTS:
//   - the class of a hand-in may be a number as well as a text;
//   - a set of questions keeps its questions (the student is handed the set that was generated);
//   - a submission keeps the set it was given;
//   - the entitlement of a person is asked the way the client offers it;
//   - the blueprint answers are the plain rows of the table;
//   - the path of the user model was one level too short.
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

// 1. the class of a hand-in may be a number
edit('minerva/services/homework_checker.service.ts', [
  ['    class: string;', '    class: string | number;'],
]);

// 2. the generated set keeps its questions
edit('minerva/models/class_test.model.ts', [
  [
    "    generatedSets?: Array<{ setCode: string; questionCount: number; fingerprint: string }>;",
    "    generatedSets?: Array<{ setCode: string; questionCount: number; fingerprint: string; questions?: any[] }>;",
  ],
  [
    "    generatedSets: [{\n        setCode: { type: String },\n        questionCount: { type: Number },\n        fingerprint: { type: String }\n    }],",
    "    generatedSets: [{\n        setCode: { type: String },\n        questionCount: { type: Number },\n        fingerprint: { type: String },\n        questions: { type: [Schema.Types.Mixed], default: [] }   // the questions of this set\n    }],",
  ],
  [
    "    publishedBy?: mongoose.Types.ObjectId;",
    "    publishedBy?: mongoose.Types.ObjectId;\n    setCode?: string;   // the set the student was given",
  ],
]);

// 3. the entitlement of a person
edit('minerva/services/class_test_scheduler.service.ts', [
  [
    'client.getEntitlementSingle(',
    'client.getEntitlement(',
  ],
]);

// 4. the blueprints are the plain rows
edit('minerva/services/nep_blueprint_presets.service.ts', [
  ['.lean() as INEPBlueprintPreset[]', '.lean() as unknown as INEPBlueprintPreset[]'],
  ['.lean() as INEPBlueprintPreset', '.lean() as unknown as INEPBlueprintPreset'],
]);

// 5. the path of the user model
edit('minerva/services/teacher_battle_notes.service.ts', [
  ["from '../auth/user.model'", "from '../../auth/user.model'"],
]);
