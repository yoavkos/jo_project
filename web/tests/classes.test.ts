// Port of the rules in tests/test_classes.py: schools, groups, students with semesters, payments.
import { beforeEach, describe, expect, it } from "vitest";
import * as calc from "../src/calc";
import * as classes from "../src/classes";
import { FormError } from "../src/forms";
import { Data } from "../src/storage/data";
import { MemoryStore } from "../src/storage/memory";

const TODAY = "2026-10-15"; // in S1 2026-27
const GROUP = { school_id: "1", grades: "1st–3rd", level: "Module 1", day: "sun", start_time_h: "16", start_time_m: "00",
                end_time_h: "16", end_time_m: "45", price: "1000", active: "on" };
const STUDENT = { name: "Adi", parent: "Michal", phone: "050", group_id: "1", active: "on" };

let data: Data;
beforeEach(async () => {
  data = new Data(new MemoryStore(), () => 0); // ids 1, 2, 3 … (one counter for every tab)
  await data.load();
  await data.batch((b) => classes.saveSchool(b, { name: "Ha-Ela" }));
});

const keyOf = (error: unknown) => (error as FormError).key;
async function refused(writes: Parameters<Data["batch"]>[0]) {
  try {
    await data.batch(writes);
  } catch (error) {
    return keyOf(error);
  }
  return null;
}

describe("classes", () => {
  it("takes a group's school from the list", async () => {
    const saved = await data.batch((b) => classes.saveGroup(b, GROUP));
    expect(saved).toEqual({ schoolId: 1, groupId: data.read("Groups")[0].id });
    const group = data.read("Groups")[0];
    expect([group.school_id, group.level, group.start_time, group.end_time]).toEqual([1, "Module 1", "16:00", "16:45"]);
    expect(await refused((b) => classes.saveGroup(b, { ...GROUP, school_id: "9" }))).toBe("error_school");
    expect(await refused((b) => classes.saveGroup(b, { ...GROUP, school_id: "" }))).toBe("error_school");
    expect(data.read("Groups")).toHaveLength(1);
  });

  it("refuses an end time before the start", async () => {
    expect(await refused((b) => classes.saveGroup(b, { ...GROUP, end_time_h: "15" }))).toBe("error_times");
    expect(data.read("Groups")).toEqual([]);
  });

  it("keeps school names unique", async () => {
    expect(await data.batch((b) => classes.saveSchool(b, { name: "Rimon" }))).toBe(2);
    expect(await refused((b) => classes.saveSchool(b, { name: "rimon" }))).toBe("error_school_exists");
  });

  it("makes ticked semesters with default dates and enrolls at the group price", async () => {
    const { groupId } = await data.batch((b) => classes.saveGroup(b, GROUP));
    await data.batch((b) => classes.saveStudent(b, { ...STUDENT, group_id: String(groupId) }, ["2026-S1", "2026-S2"], TODAY));
    const semesters = data.read("Semesters");
    expect(semesters.map((s) => [s.term, s.start, s.end])).toEqual([
      ["S1", "2026-09-01", "2027-01-31"], ["S2", "2027-02-01", "2027-06-30"]]);
    expect(data.read("Enrollments").map((e) => [e.semester_id, e.group_id, e.price, e.paid])).toEqual([
      [semesters[0].id, groupId, 1000, false], [semesters[1].id, groupId, 1000, false]]);
  });

  it("removes an unticked unpaid semester, but not a paid one", async () => {
    const { groupId } = await data.batch((b) => classes.saveGroup(b, GROUP));
    const student = { ...STUDENT, group_id: String(groupId) };
    const id = await data.batch((b) => classes.saveStudent(b, student, ["2026-S1", "2026-S2"], TODAY));
    const first = data.read("Enrollments")[0].id as number;
    await data.batch((b) => classes.saveEnrollment(b, { start: "2026-09-01", price: "1000", paid: "on", pay_date: "2026-09-05",
                                                         method: "bit", receipt: "issued" }, first));
    await data.batch((b) => classes.saveStudent(b, student, ["2026-S1"], TODAY, id));
    expect(data.read("Enrollments").map((e) => e.id)).toEqual([first]);
    expect(await refused((b) => classes.saveStudent(b, student, [], TODAY, id))).toBe("error_paid_semester");
    expect(data.read("Enrollments")).toHaveLength(1);
  });

  it("moves current and coming semesters to a new group, not past ones", async () => {
    const one = (await data.batch((b) => classes.saveGroup(b, GROUP))).groupId;
    const two = (await data.batch((b) => classes.saveGroup(b, { ...GROUP, grades: "4th–6th" }))).groupId;
    const ticked = ["2025-S2", "2026-S1", "2026-S2"];
    const id = await data.batch((b) => classes.saveStudent(b, { ...STUDENT, group_id: String(one) }, ticked, TODAY));
    await data.batch((b) => classes.saveStudent(b, { ...STUDENT, group_id: String(two) }, ticked, TODAY, id));
    const all = data.readAll();
    const groups = Object.fromEntries(all.Enrollments.map((e) => {
      const semester = all.Semesters.find((s) => s.id === e.semester_id)!;
      return [calc.semesterName(semester as { year: number; term: string }), e.group_id];
    }));
    expect(groups).toEqual({ "S2 2025–26": one, "S1 2026–27": two, "S2 2026–27": two });
  });

  it("marks paid with a late start and payment details; unticking paid clears them", async () => {
    const { groupId } = await data.batch((b) => classes.saveGroup(b, GROUP));
    await data.batch((b) => classes.saveStudent(b, { ...STUDENT, group_id: String(groupId) }, ["2026-S1", "2026-S2"], TODAY));
    const id = data.read("Enrollments")[0].id as number;
    await data.batch((b) => classes.saveEnrollment(b, { start: "2026-11-01", price: "601", paid: "on", pay_date: "2026-11-03",
                                                         method: "cash", receipt: "none", receipt_no: "" }, id));
    const e = data.read("Enrollments")[0];
    expect([e.start, e.price, e.paid, e.method]).toEqual(["2026-11-01", 601, true, "cash"]);
    expect(calc.received(data.readAll(), "2026-11").classes).toBe(601);
    await data.batch((b) => classes.saveEnrollment(b, { start: "2026-11-01", price: "601" }, id));
    expect(data.read("Enrollments")[0].pay_date).toBeNull();
  });

  it("trial only: ₪65 this semester, the next one gone, the student inactive; refused once paid", async () => {
    const { groupId } = await data.batch((b) => classes.saveGroup(b, GROUP));
    await data.batch((b) => classes.saveStudent(b, { ...STUDENT, group_id: String(groupId) }, ["2026-S1", "2026-S2"], TODAY));
    const [first, second] = data.read("Enrollments").map((e) => e.id as number);
    const paid = { price: "1000", paid: "on", pay_date: "2027-02-04", method: "cheque", receipt: "pending" };
    await data.batch((b) => classes.saveEnrollment(b, { start: "2027-02-01", ...paid }, second));
    expect(await refused((b) => classes.trialOnly(b, first))).toBe("error_paid_semester");
    expect(data.read("Enrollments").map((e) => e.price)).toEqual([1000, 1000]);
    await data.batch((b) => classes.saveEnrollment(b, { start: "2027-02-01", price: "1000" }, second));
    await data.batch((b) => classes.trialOnly(b, first));
    expect(data.read("Enrollments").map((e) => [e.id, e.price, e.paid])).toEqual([[first, 65, false]]);
    expect(data.read("Students")[0].active).toBe(false);
  });

  it("refuses a start date outside the semester", async () => {
    const { groupId } = await data.batch((b) => classes.saveGroup(b, GROUP));
    await data.batch((b) => classes.saveStudent(b, { ...STUDENT, group_id: String(groupId) }, ["2026-S1"], TODAY));
    const id = data.read("Enrollments")[0].id as number;
    expect(await refused((b) => classes.saveEnrollment(b, { start: "2027-03-01", price: "500" }, id))).toBe("error_start_in_semester");
  });

  it("adds a school year once", async () => {
    await data.batch((b) => classes.addYear(b, 2027));
    await data.batch((b) => classes.addYear(b, 2027));
    expect(data.read("Semesters").map((s) => [s.year, s.term])).toEqual([[2027, "S1"], [2027, "S2"]]);
  });

  it("offers this year's and next year's semesters, ticked when enrolled", () => {
    const semesters = [{ id: 7, ...calc.defaultSemester(2025, "S2") }, { id: 8, ...calc.defaultSemester(2026, "S1") }];
    const enrolled = new Map<unknown, calc.Rec>([[7, { paid: true }], [8, { paid: false }]]);
    expect(classes.semesterChoices({ Semesters: semesters }, enrolled, TODAY)).toEqual([
      { key: "2025-S2", name: "S2 2025–26", ticked: true, paid: true },
      { key: "2026-S1", name: "S1 2026–27", ticked: true, paid: false },
      { key: "2026-S2", name: "S2 2026–27", ticked: false, paid: false },
      { key: "2027-S1", name: "S1 2027–28", ticked: false, paid: false },
      { key: "2027-S2", name: "S2 2027–28", ticked: false, paid: false },
    ]);
  });
});
