// Removes the fake school seed of the BRTS onboarding.
// A new install must not show ten demo schools in the database: a school appears only when a
// person really registers it (or when the ERP sends it through the sync).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const p = path.join(HERE, 'onboarding.service.ts');
let s = fs.readFileSync(p, 'utf8');
const eol = s.includes('\r\n') ? '\r\n' : '\n';

// 1. the seed itself
const start = s.indexOf('  static async seedDefaultSchools() {');
if (start === -1) throw new Error('seedDefaultSchools is gone');
const end = s.indexOf('\n  }\n', start);
if (end === -1) throw new Error('the end of the seed is not found');
const newSeed = [
  '  /**',
  '   * The schools that are really registered. Nothing is seeded here: a school appears only',
  '   * when a person registers it (or when the ERP sends it through the sync).',
  '   */',
  '  static async seedDefaultSchools(): Promise<void> {',
  '    return;',
  '  }',
].join('\n');
s = s.slice(0, start) + newSeed + s.slice(end + '\n  }'.length);

// 2. the cities come from the registered schools; the list of big cities stays (it is a
//    suggestion for the person, not a record)
const oldCities = [
  "    const defaultCities = ['Ahmedabad', 'Gandhinagar', 'Surat', 'Vadodara', 'Rajkot', 'Mumbai', 'Delhi', 'Pune', 'Bangalore', 'Hyderabad', 'Chennai', 'Kolkata', 'Jaipur', 'Indore'];",
].join('\n');
const newCities = [
  "    // the cities of the registered schools, plus the big ones as a suggestion for the person",
  "    const defaultCities = ['Ahmedabad', 'Gandhinagar', 'Surat', 'Vadodara', 'Rajkot', 'Mumbai', 'Delhi', 'Pune', 'Bangalore', 'Hyderabad', 'Chennai', 'Kolkata', 'Jaipur', 'Indore'];",
].join('\n');
if (s.includes(oldCities.split('\n').join(eol))) {
  s = s.replace(oldCities.split('\n').join(eol), newCities.split('\n').join(eol));
}
fs.writeFileSync(p, s, 'utf8');
console.log('ok: onboarding.service.ts');

// 3. the onboarding answer must not fall back to the demo school
const c = path.join(HERE, 'onboarding.controller.ts');
let t = fs.readFileSync(c, 'utf8');
const eol2 = t.includes('\r\n') ? '\r\n' : '\n';
const a = "          tenantOrgId: user.tenantOrgId || 'mount_carmel_school',";
const b = "          tenantOrgId: user.tenantOrgId || '',";
if (t.split(a).length - 1) {
  t = t.split(a).join(b);
  fs.writeFileSync(c, t, 'utf8');
  console.log('ok: onboarding.controller.ts');
}
