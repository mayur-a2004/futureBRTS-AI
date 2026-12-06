// The last type errors of the BRTS (round 2):
//   - the teacher who approves or publishes a test is stored as the id it is;
//   - a hand-in keeps the set it was given;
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
    else console.log('not found in', file, ':', a.split('\n')[0].slice(0, 70));
  }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`${file}: ${count} spot(s)`);
};

// 1. the teacher is stored as the id it is (the model says ObjectId)
edit('minerva/services/class_test_scheduler.service.ts', [
  ['            test.approvedBy = teacherId;', '            test.approvedBy = new mongoose.Types.ObjectId(String(teacherId));'],
  ['        test.publishedBy = teacherId;', '        test.publishedBy = new mongoose.Types.ObjectId(String(teacherId));'],
  ['client.getEntitlement(', 'client.getEntitlementBundle('],
]);

// 2. the hand-in keeps the set it was given
edit('minerva/models/class_test.model.ts', [
  [
    "const ClassTestSubmissionSchema = new Schema({",
    [
      'const ClassTestSubmissionSchema = new Schema({',
      "    setCode: { type: String },   // the set of questions this student was given",
    ].join('\n'),
  ],
]);

// 3. the blueprint answers are the plain rows of the table
edit('minerva/services/nep_blueprint_presets.service.ts', [
  [
    'return NEPBlueprintPresetModel.find(query).sort({ isOfficial: -1, name: 1 }).lean();',
    'return NEPBlueprintPresetModel.find(query).sort({ isOfficial: -1, name: 1 }).lean() as unknown as Promise<INEPBlueprintPreset[]>;',
  ],
  [
    'return NEPBlueprintPresetModel.findOne({ presetId, isActive: true }).lean();',
    'return NEPBlueprintPresetModel.findOne({ presetId, isActive: true }).lean() as unknown as Promise<INEPBlueprintPreset | null>;',
  ],
]);

// 4. the path of the user model (the dynamic imports)
edit('minerva/services/teacher_battle_notes.service.ts', [
  ["import('../auth/user.model')", "import('../../auth/user.model')"],
  ['            approvedBy: new mongoose.Types.ObjectId(String(teacherId)),', '            approvedBy: new mongoose.Types.ObjectId(String(teacherId)),'],
]);

// 5. the class of a hand-in is read as a text
edit('minerva/services/homework_checker.service.ts', [
  ['submission.class', 'String(submission.class)'],
]);
