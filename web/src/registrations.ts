// The registration form's answers (the Registrations tab) turned into a student or a client:
// the details to pre-fill, and the group found by school + class (SPEC: the Forms inbox).
import * as calc from "./calc";
import type { CalcData, Rec } from "./calc";
import * as classes from "./classes";

export const KIND_CLASS = "Hug (cours à l'école)"; // the form's answer for a class at school

const same = (a: unknown, b: unknown) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

export function isClass(registration: Rec): boolean {
  return same(registration.kind, KIND_CLASS);
}

/** Registrations still waiting, oldest first. */
export function waiting(data: CalcData): Rec[] {
  return (data.Registrations ?? []).filter((r) => (r.status ?? "new") === "new")
    .sort((a, b) => String(a.received).localeCompare(String(b.received)));
}

/** The school named in the answer, and its active group for the class (Kita …), when there is one. */
export function matchGroup(data: CalcData, schoolName: unknown, grade: unknown): { school?: Rec; group?: Rec } {
  const school = (data.Schools ?? []).find((s) => same(s.name, schoolName));
  if (!school) return {};
  const groups = classes.sortedGroups(data.Groups ?? [], school.id).filter((g) => g.active && same(g.grades, grade));
  return { school, group: groups.length === 1 ? groups[0] : undefined }; // two groups for one class: she chooses
}

/** A note keeping what the app has no field for: birth date, payment method, the parent's remarks. */
function noteOf(parts: [string, unknown][]): string | null {
  const text = parts.filter(([, value]) => value != null && String(value).trim() !== "")
    .map(([label, value]) => `${label}: ${String(value).trim()}`).join(" · ");
  return text || null;
}

/** The student pop-up's starting details. Registration is for the school year: both of its semesters. */
export function studentPrefill(data: CalcData, registration: Rec, today: string, labels: { birth: string; payment: string; notes: string }) {
  const { school, group } = matchGroup(data, registration.school, registration.grade);
  const year = calc.schoolYear(today);
  return {
    student: { name: registration.child, parent: registration.parent, phone: registration.phone, email: registration.email,
               address: registration.address, active: true,
               note: noteOf([[labels.birth, registration.birth], [labels.payment, registration.payment], [labels.notes, registration.notes]]) },
    schoolId: school?.id as number | undefined,
    groupId: group?.id as number | undefined,
    semesters: calc.TERMS.map((term) => `${year}-${term}`),
  };
}

/** The client pop-up's starting details. */
export function clientPrefill(registration: Rec, labels: { birth: string; when: string; level: string; notes: string }) {
  return { name: registration.child, parent: registration.parent, phone: registration.phone, email: registration.email,
           address: registration.address, active: true,
           note: noteOf([[labels.birth, registration.birth], [labels.when, registration.private_when],
                         [labels.level, registration.private_level], [labels.notes, registration.notes]]) };
}
