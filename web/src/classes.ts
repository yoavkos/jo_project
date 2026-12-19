// Classes: schools, groups and students (the database), semesters and enrollments — the rules of
// classes.py. Each save* checks a form and writes inside a batch, so a refused form saves nothing.
// Semesters are S1 / S2 of a school year, the same for every school; an enrollment is one student in
// one semester, with the group they were in, the price, and the payment (paid yes/no + details).
import * as calc from "./calc";
import type { Rec } from "./calc";
import { METHODS, RECEIPTS } from "./common";
import * as forms from "./forms";
import type { Batch } from "./storage/data";

export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const LEVELS = Array.from({ length: 6 }, (_, i) => `Module ${i + 1}`); // the levels she teaches by

const rows = (b: Batch | { read: (s: never) => unknown }, sheet: string) => (b as Batch).read(sheet as never) as Rec[];
const byName = (a: Rec, b: Rec) => String(a.name).toLowerCase().localeCompare(String(b.name).toLowerCase());

// --- Labels and lists -------------------------------------------------------------

/** "1st–3rd · Module 1". */
export function groupLabel(group: Rec): string {
  return [group.grades, group.level].filter(Boolean).join(" · ");
}

/** "1st–3rd · Module 1 · Sunday 16:00–16:45" (day already translated). */
export function groupOptionLabel(group: Rec, day: string): string {
  return `${groupLabel(group)} · ${day} ${group.start_time}–${group.end_time}`;
}

export function sortedSchools(schools: Rec[]): Rec[] {
  return [...schools].sort(byName);
}

/** A school's groups: active first, then by weekday and time. */
export function sortedGroups(groups: Rec[], schoolId: unknown): Rec[] {
  return groups.filter((g) => g.school_id === schoolId).sort((a, b) =>
    Number(!a.active) - Number(!b.active) || DAYS.indexOf(a.day) - DAYS.indexOf(b.day)
    || String(a.start_time).localeCompare(String(b.start_time)));
}

/** Active groups (and `keep`, the student's own) for the drop-down under the chosen school. */
export function groupOptions(data: calc.CalcData, keep: unknown = null): Rec[] {
  return sortedSchools(data.Schools ?? []).flatMap((s) => sortedGroups(data.Groups ?? [], s.id).filter((g) => g.active || g.id === keep));
}

/** "2026-S1". */
export function keyOf(semester: Rec): string {
  return `${semester.year}-${semester.term}`;
}

export type SemesterChoice = { key: string; name: string; ticked: boolean; paid: boolean };

/** Semesters to tick in the student form: this school year's and next year's (made when first ticked),
 *  plus any other the student is already in. Ticked = enrolled; paid ones can't be unticked. */
export function semesterChoices(data: calc.CalcData, enrolled: Map<unknown, Rec>, today: string): SemesterChoice[] {
  const year = calc.schoolYear(today);
  const choices = new Map<string, Rec>();
  for (const y of [year, year + 1]) for (const term of calc.TERMS) choices.set(`${y}-${term}`, { year: y, term });
  for (const semester of data.Semesters ?? []) {
    if (enrolled.has(semester.id) || [year, year + 1].includes(semester.year)) choices.set(keyOf(semester), semester);
  }
  return [...choices.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, s]) => ({
    key, name: calc.semesterName(s as { year: number; term: string }),
    ticked: s.id !== undefined && enrolled.has(s.id),
    paid: s.id !== undefined && enrolled.has(s.id) && Boolean(enrolled.get(s.id)!.paid),
  }));
}

/** The semester running today; else the next one; else the last one. */
export function currentSemester(semesters: Rec[], today: string): Rec | null {
  return semesters.find((s) => s.start <= today && today <= s.end) ?? semesters.find((s) => s.start > today)
    ?? semesters[semesters.length - 1] ?? null;
}

/** An enrollment with its student, semester and group. */
export function enrollmentRow(data: calc.CalcData, enrollment: Rec): Rec {
  const find = (sheet: string, id: unknown) => (data[sheet] ?? []).find((r) => r.id === id)!;
  const semester = find("Semesters", enrollment.semester_id);
  const group = find("Groups", enrollment.group_id);
  return { ...enrollment, student: find("Students", enrollment.student_id),
           semester: { ...semester, name: calc.semesterName(semester as { year: number; term: string }) },
           group: { ...group, label: groupLabel(group), school: find("Schools", group.school_id).name } };
}

/** Students, how many paid, and expected / paid / owed money. */
export function totalsOf(enrollments: Rec[]) {
  const total = (list: Rec[]) => calc.pyRound(list.reduce((sum, e) => sum + Number(e.price), 0), 2);
  return { count: enrollments.length, paid_count: enrollments.filter((e) => e.paid).length,
           expected: total(enrollments), paid: total(enrollments.filter((e) => e.paid)),
           owed: total(enrollments.filter((e) => !e.paid)) };
}

// --- Saving ---------------------------------------------------------------------

function saveRow(b: Batch, sheet: "Schools" | "Groups" | "Students", row: Rec, id?: number): number {
  if (id) {
    b.update(sheet, id, row);
    return id;
  }
  return b.add(sheet, row);
}

/** Add or update a school; names are unique (not counting case). */
export function saveSchool(b: Batch, f: forms.Fields, id?: number): number {
  const row = { name: forms.text(f, "name", true, "error_school"), address: forms.text(f, "address"), note: forms.text(f, "note") };
  if (rows(b, "Schools").some((s) => String(s.name).toLowerCase() === row.name!.toLowerCase() && s.id !== id)) {
    throw new forms.FormError("error_school_exists");
  }
  return saveRow(b, "Schools", row, id);
}

/** Add or update a group of a school from the list; the end time must be after the start. */
export function saveGroup(b: Batch, f: forms.Fields, id?: number): { schoolId: number; groupId: number } {
  const row: Rec = {
    grades: forms.text(f, "grades", true, "error_grades"), level: forms.text(f, "level"), day: forms.choice(f, "day", DAYS),
    start_time: forms.time(f, "start_time"), end_time: forms.time(f, "end_time"), price: forms.amount(f, "price", true),
    note: forms.text(f, "note"), active: f.active === "on",
  };
  if (row.end_time <= row.start_time) throw new forms.FormError("error_times");
  row.school_id = Number(forms.choice(f, "school_id", rows(b, "Schools").map((s) => String(s.id)), "error_school"));
  return { schoolId: row.school_id, groupId: saveRow(b, "Groups", row, id) };
}

/** The id of a semester, adding it with its default dates if it doesn't exist yet. */
export function ensureSemester(b: Batch, year: number, term: string): number {
  const existing = rows(b, "Semesters").find((s) => s.year === year && s.term === term);
  return existing ? existing.id : b.add("Semesters", calc.defaultSemester(year, term));
}

/** Add a school year: S1 and S2 with their default dates; returns S1's id. */
export function addYear(b: Batch, year: number): number {
  const [first] = calc.TERMS.map((term) => ensureSemester(b, year, term));
  return first;
}

/** Add or update a student, enrolling them in the ticked semesters ("2026-S1") and taking them out of
 *  the unticked ones (refused if paid); current and coming semesters move to their group. */
export function saveStudent(b: Batch, f: forms.Fields, ticked: string[], today: string, id?: number): number {
  const row: Rec = {
    name: forms.text(f, "name", true), parent: forms.text(f, "parent"), phone: forms.text(f, "phone"),
    email: forms.email(f, "email"), address: forms.text(f, "address"), note: forms.text(f, "note"),
    group_id: Number(forms.choice(f, "group_id", rows(b, "Groups").map((g) => String(g.id)), "error_group")),
    active: f.active === "on",
  };
  const studentId = saveRow(b, "Students", row, id);
  const group = rows(b, "Groups").find((g) => g.id === row.group_id)!;
  const mine = new Map(rows(b, "Enrollments").filter((e) => e.student_id === studentId).map((e) => [e.semester_id, e]));
  const wanted = new Set(ticked);
  for (const semester of rows(b, "Semesters")) {
    const enrollment = mine.get(semester.id);
    if (enrollment && !wanted.has(keyOf(semester))) {
      if (enrollment.paid) throw new forms.FormError("error_paid_semester");
      b.delete("Enrollments", enrollment.id);
    } else if (enrollment && enrollment.group_id !== row.group_id && semester.end >= today) {
      b.update("Enrollments", enrollment.id, { group_id: row.group_id });
    }
  }
  for (const key of [...wanted].sort()) { // oldest first, so new semesters get their ids in order
    const [year, term] = key.includes("-") ? key.split("-") : ["", ""];
    if (!/^\d+$/.test(year) || !(calc.TERMS as readonly string[]).includes(term)) throw new forms.FormError("error_choice");
    const semesterId = ensureSemester(b, Number(year), term);
    if (!mine.has(semesterId)) {
      b.add("Enrollments", { student_id: studentId, semester_id: semesterId, group_id: row.group_id, price: group.price, paid: false });
    }
  }
  return studentId;
}

/** Update one student's semester: start date (inside the semester), price, payment and note. */
export function saveEnrollment(b: Batch, f: forms.Fields, id: number): void {
  const enrollment = rows(b, "Enrollments").find((e) => e.id === id);
  if (!enrollment) throw new forms.FormError("not_found");
  const semester = rows(b, "Semesters").find((s) => s.id === enrollment.semester_id)!;
  const start = forms.date(f, "start");
  if (!(semester.start <= start && start <= semester.end)) throw new forms.FormError("error_start_in_semester");
  const row: Rec = { start: start === semester.start ? null : start, price: forms.amount(f, "price", true), note: forms.text(f, "note"),
                     paid: f.paid === "on", pay_date: null, method: null, receipt: null, receipt_no: null };
  if (row.paid) {
    Object.assign(row, { pay_date: forms.date(f, "pay_date"), method: forms.choice(f, "method", METHODS),
                         receipt: forms.choice(f, "receipt", RECEIPTS), receipt_no: forms.text(f, "receipt_no") });
  }
  b.update("Enrollments", id, row);
}

export const TRIAL_PRICE = 65;

/** The child came to the trial lesson only: this semester costs ₪65, the student's later semesters go, and
 *  the student is no longer active. Paid semesters are refused: their payment has to be undone first.
 *  shortcut: the ₪65 is spread over the semester's days like any price; give enrollments an end date if that matters */
export function trialOnly(b: Batch, id: number): void {
  const enrollment = rows(b, "Enrollments").find((e) => e.id === id)!;
  const startOf = (e: Rec) => rows(b, "Semesters").find((s) => s.id === e.semester_id)!.start;
  const later = rows(b, "Enrollments").filter((e) => e.student_id === enrollment.student_id && startOf(e) > startOf(enrollment));
  if ([enrollment, ...later].some((e) => e.paid)) throw new forms.FormError("error_paid_semester");
  for (const e of later) b.delete("Enrollments", e.id);
  b.update("Enrollments", id, { price: TRIAL_PRICE });
  b.update("Students", enrollment.student_id, { active: false });
}

/** Change a semester's dates; the end can't be before the start. */
export function saveSemester(b: Batch, f: forms.Fields, id: number): void {
  const row = { start: forms.date(f, "start"), end: forms.date(f, "end") };
  if (row.end < row.start) throw new forms.FormError("error_semester_dates");
  b.update("Semesters", id, row);
}
