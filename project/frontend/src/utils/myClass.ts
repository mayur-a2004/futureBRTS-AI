// The class of the signed-in person, from their own account only.
// A student linked to a school gets standard + section from the school ERP at sign-in; a teacher gets
// the classes they teach (teacherDetails.assignedClasses). Nothing is guessed: no class → ''.

const cleanStandard = (s: unknown): string =>
  String(s ?? '').replace(/^class[_\s-]*/i, '').trim();

/** "CLASS-8A" style key used by the teacher-workspace APIs; '' when the class is not known. */
export const classKeyOf = (standard: unknown, section?: unknown): string => {
  const std = cleanStandard(standard).replace(/\s+/g, '');
  if (!std) return '';
  return `CLASS-${std}${String(section ?? '').trim()}`.toUpperCase();
};

/** "Class 8-A" for screens; '' when the class is not known. */
export const classLabelOf = (standard: unknown, section?: unknown): string => {
  const std = cleanStandard(standard);
  if (!std) return '';
  const sec = String(section ?? '').trim();
  return `Class ${std}${sec ? `-${sec}` : ''}`;
};

/** "CLASS-8A" → "Class 8-A"; other keys are shown without the prefix. */
export const labelFromClassKey = (key: string): string => {
  const k = String(key || '').replace(/^CLASS-?/i, '');
  if (!k) return '';
  const m = k.match(/^(\d+)([A-Z])$/i);
  return m ? `Class ${m[1]}-${m[2].toUpperCase()}` : `Class ${k.replace(/_/g, ' ')}`;
};

/** The student's own class: key + label ('' when not known). */
export const studentClassOf = (user: any): { key: string; label: string; standard: string; section: string } => {
  const standard = cleanStandard(user?.standard);
  const section = String(user?.section || '').trim();
  return { key: user?.classId || classKeyOf(standard, section), label: classLabelOf(standard, section), standard, section };
};

/** The classes a teacher teaches (from their account); [] when none are known. */
export const teacherClassKeysOf = (user: any): string[] => {
  const list = user?.teacherDetails?.assignedClasses || user?.assignedClasses || [];
  return Array.isArray(list) ? list.filter((c: unknown) => typeof c === 'string' && c.trim()) : [];
};

/** The school org id of the signed-in person ('' when not known: no school is assumed). */
export const orgIdOf = (user: any): string => {
  if (user?.tenantOrgId) return String(user.tenantOrgId);
  const school = user?.teacherDetails?.schoolName || user?.schoolName || '';
  return school ? String(school).toLowerCase().replace(/\s+/g, '_') : '';
};

/** "CLASS-8A" / "8-A" → { grade: "Class 8", section: "A" }; empty parts when the key does not say. */
export const gradeSectionOf = (key: string): { grade: string; section: string } => {
  const k = String(key || '').replace(/^CLASS-?/i, '').replace(/^Class\s+/i, '').trim();
  const m = k.match(/^(\d+)(?:[-\s]?([A-Z]))?$/i);
  if (!m) return { grade: k ? `Class ${k}` : '', section: '' };
  return { grade: `Class ${m[1]}`, section: (m[2] || '').toUpperCase() };
};
