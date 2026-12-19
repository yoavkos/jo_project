// Port of tests/test_calc.py — the same cases and the same expected numbers.
import { beforeEach, describe, expect, it } from "vitest";
import * as calc from "../src/calc";
import type { CalcData, Rec } from "../src/calc";

function empty(): CalcData {
  return Object.fromEntries(["Packages", "Lessons", "Semesters", "Groups", "Students", "Enrollments", "Salary"].map((s) => [s, []]));
}

function lesson(id: number, clientId: number, date: string, { count = 1, kind = "package", price = null as number | null,
  method = null as string | null, receipt = null as string | null } = {}): Rec {
  return { id, client_id: clientId, date, count, kind, price, method, receipt, receipt_no: null };
}

/** 10 lessons x ₪150 bought 3 Jan by Bit; 4 package lessons in Jan; 1 cash lesson on 2 Feb. */
function dana(): CalcData {
  const data = empty();
  data.Packages = [{ id: 1, client_id: 1, date: "2027-01-03", lessons: 10, price: 150, method: "bit", receipt: "pending" }];
  data.Lessons = [7, 14, 21, 28].map((day, i) => lesson(i + 1, 1, `2027-01-${String(day).padStart(2, "0")}`));
  data.Lessons.push(lesson(5, 1, "2027-02-02", { kind: "spot", price: 150, method: "cash", receipt: "none" }));
  return data;
}

function enrollment(id: number, price: number, { payDate = null as string | null, method = null as string | null,
  receipt = null as string | null, start = null as string | null, semesterId = 1 } = {}): Rec {
  return { id, student_id: id, semester_id: semesterId, group_id: 1, start, price, paid: Boolean(payDate), pay_date: payDate,
           method, receipt, receipt_no: null };
}

/** S1 2026-27 (1 Sep 2026 - 31 Jan 2027): Adi's ₪600 paid by Bit on 5 Sep, Noa's ₪400 in cash on 10 Nov. */
function group(): CalcData {
  const data = empty();
  data.Semesters = [{ id: 1, ...calc.defaultSemester(2026, "S1") }];
  data.Enrollments = [enrollment(1, 600, { payDate: "2026-09-05", method: "bit", receipt: "issued" }),
                      enrollment(2, 400, { payDate: "2026-11-10", method: "cash", receipt: "none" })];
  return data;
}

let d: CalcData;
let g: CalcData;
beforeEach(() => {
  d = dana();
  g = group();
});

describe("months", () => {
  it("crosses the year", () => {
    expect(calc.monthsBetween("2026-09", "2027-01")).toEqual(["2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(calc.addMonths("2026-12", 1)).toBe("2027-01");
    expect(calc.addMonths("2027-01", -1)).toBe("2026-12");
    expect(calc.addMonths("2026-05", 0)).toBe("2026-05");
  });
});

describe("private lessons", () => {
  it("counts the package in January and the cash lesson in February, but not toward the threshold", () => {
    expect(calc.received(d, "2027-01").private).toBe(1500);
    expect(calc.received(d, "2027-02").private).toBe(150);
    expect(calc.received(d, "2027-02", false).private).toBe(0);
  });

  it("earns by lessons given", () => {
    expect(calc.earned(d, "2027-01").private).toBe(600);
    expect(calc.earned(d, "2027-02").private).toBe(150);
  });

  it("keeps the package untouched by the spot lesson", () => {
    expect(calc.lessonsLeft(d, 1, "2027-01")).toBe(6);
    expect(calc.lessonsLeft(d, 1, "2027-02")).toBe(6);
    expect(calc.prepaid(d, "2027-01").private).toBe(900);
  });

  it("gives the monthly client rows", () => {
    expect(calc.clientMonth(d, 1, "2027-01")).toEqual({ count: 4, amount: 600, unpaid: 0, left: 6 });
    expect(calc.clientMonth(d, 1, "2027-02")).toEqual({ count: 1, amount: 150, unpaid: 0, left: 6 });
  });

  it("uses the oldest package first, then runs out", () => {
    const data = empty();
    data.Packages = [{ id: 1, client_id: 1, date: "2027-01-01", lessons: 2, price: 100 },
                     { id: 2, client_id: 1, date: "2027-02-01", lessons: 2, price: 120 }];
    data.Lessons = [lesson(1, 1, "2027-02-10", { count: 5 })];
    expect(calc.allocateLessons(data).map((a) => [a.package_id, a.count, a.price])).toEqual([[1, 2, 100], [2, 2, 120], [null, 1, 0]]);
    expect(calc.earned(data, "2027-02").private).toBe(440);
    expect(calc.lessonsLeft(data, 1, "2027-02")).toBe(0);
    expect(calc.clientMonth(data, 1, "2027-02").unpaid).toBe(1);
  });

  it("never uses another client's package", () => {
    d.Lessons!.push(lesson(6, 2, "2027-01-15"));
    expect(calc.lessonsLeft(d, 1, "2027-01")).toBe(6);
    expect(calc.earned(d, "2027-01").private).toBe(600);
  });
});

describe("classes", () => {
  it("receives by payment month; cash only when included", () => {
    expect(calc.received(g, "2026-09").classes).toBe(600);
    expect(calc.received(g, "2026-11").classes).toBe(400);
    expect(calc.received(g, "2026-11", false).classes).toBe(0);
  });

  it("spreads earned by days", () => {
    expect(calc.daysBetween("2026-09-01", "2027-01-31")).toBe(153);
    const expected: Record<string, number> = { "2026-09": 196.08, "2026-10": 202.61, "2026-11": 196.08, "2026-12": 202.61, "2027-01": 202.61 };
    for (const [month, amount] of Object.entries(expected)) expect(calc.earned(g, month).classes).toBe(amount);
    expect(calc.earned(g, "2027-02").classes).toBe(0);
    expect(Math.abs(Object.values(expected).reduce((a, b) => a + b) - 1000)).toBeLessThanOrEqual(0.02);
  });

  it("gives prepaid and owed at the end of October", () => {
    Object.assign(g.Enrollments![1], { paid: false, pay_date: null });
    expect(calc.prepaid(g, "2026-10").classes).toBe(360.78);
    expect(calc.owed(g)).toBe(400);
  });

  it("knows school years and default semesters", () => {
    expect(calc.defaultSemester(2026, "S1")).toEqual({ year: 2026, term: "S1", start: "2026-09-01", end: "2027-01-31" });
    expect(calc.defaultSemester(2026, "S2")).toEqual({ year: 2026, term: "S2", start: "2027-02-01", end: "2027-06-30" });
    expect(calc.schoolYear("2027-01-15")).toBe(2026);
    expect(calc.schoolYear("2027-09-01")).toBe(2027);
    expect(calc.semesterName({ year: 2026, term: "S2" })).toBe("S2 2026–27");
  });

  it("prices a late joiner pro rata by days", () => {
    const semester = g.Semesters![0];
    expect(calc.proportionalPrice(1000, semester, "2026-11-01")).toBe(601);
    expect(calc.proportionalPrice(1000, semester, "2026-08-15")).toBe(1000);
    expect(calc.proportionalPrice(1000, semester, "2027-02-01")).toBe(0);
    g.Enrollments = [enrollment(3, 601, { start: "2026-11-01" })];
    expect(calc.earned(g, "2026-10").classes).toBe(0);
    expect(calc.earned(g, "2026-11").classes).toBe(calc.pyRound((601 * 30) / 92, 2));
  });

  it("counts a mid-month joiner from that day", () => {
    g.Enrollments = [enrollment(3, 105, { start: "2027-01-16" })];
    expect(calc.earned(g, "2026-12").classes).toBe(0);
    expect(calc.earned(g, "2027-01").classes).toBe(105);
    expect(calc.inClass(g, g.Enrollments[0], "2026-12")).toBe(false);
  });

  it("earns an unpaid semester but does not receive it", () => {
    g.Enrollments!.push(enrollment(3, 1000));
    expect(calc.earned(g, "2026-09").classes).toBe(calc.pyRound(196.08 * 2, 2));
    expect(calc.received(g, "2026-09").classes).toBe(600);
    expect(calc.owed(g)).toBe(1000);
  });

  it("links business payments back to their rows", () => {
    const data = { ...g, Packages: d.Packages };
    expect(calc.businessPayments(data).map((p) => [p.sheet, p.id, p.amount, p.source])).toEqual([
      ["Packages", 1, 1500, "private"], ["Enrollments", 1, 600, "classes"], ["Enrollments", 2, 400, "classes"]]);
  });

  it("gives a group's month", () => {
    expect(calc.groupMonth(g, 1, "2026-11")).toEqual({ children: 2, earned: 196.08, received: 400 });
    expect(calc.groupMonth(g, 1, "2027-03")).toEqual({ children: 0, earned: 0, received: 0 });
  });

  it("adds up each payment method", () => {
    d.Packages![0].date = "2026-09-20";
    const data = { ...g, Packages: d.Packages };
    expect(calc.receivedByMethod(data, "2026-09")).toEqual({ bit: 2100 });
    expect(calc.receivedByMethod(data, "2026-11")).toEqual({ cash: 400 });
  });

  it("gives month and year totals", () => {
    g.Salary = [{ id: 1, month: "2026-11", net: 9000 }];
    expect(calc.monthTotals(g, "2026-11")).toEqual({ month: "2026-11", earned: 196.08, received: 400, cash: 400, salary: 9000, total: 9400 });
    const [rows, totals] = calc.yearTotals(g, "2026");
    expect(rows).toHaveLength(12);
    expect(totals).toEqual({ earned: 797.38, received: 1000, cash: 400, salary: 9000, total: 10000 });
  });

  it("gives the running total over the year", () => {
    const points = calc.cumulativeReceived(g, "2026");
    expect(points.slice(0, 8)).toEqual(Array(8).fill(0));
    expect(points.slice(8)).toEqual([600, 600, 600, 600]);
    expect(calc.cumulativeReceived(g, "2026", true).slice(10)).toEqual([1000, 1000]);
  });

  it("gives the months of a period", () => {
    expect(calc.periodMonths("month", 2026, 11)).toEqual(["2026-11"]);
    expect(calc.periodMonths("quarter", 2026, 4)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(calc.periodMonths("year", 2026)).toHaveLength(12);
  });

  it("builds the receipt table", () => {
    const data = { ...g, Packages: d.Packages };
    const table = calc.receiptTable(calc.businessPayments(data), ["bit", "cash"], ["pending", "issued", "none"]);
    expect(table.rows).toEqual([{ method: "bit", cells: [1500, 600, 0], total: 2100 }, { method: "cash", cells: [0, 0, 400], total: 400 }]);
    expect(table.columns).toEqual([1500, 600, 400]);
    expect(table.total).toBe(2500);
  });

  it("gives a group's paid status by month", () => {
    expect(calc.groupPaidStatus(g, 1, "2026-09")).toEqual({ status: "unpaid", unpaid: 1, unpaid_work: 78.43 });
    expect(calc.groupPaidStatus(g, 1, "2026-11")).toEqual({ status: "paid", unpaid: 0, unpaid_work: 0 });
    expect(calc.groupPaidStatus(g, 1, "2026-12")).toEqual({ status: "advance", unpaid: 0, unpaid_work: 0 });
    expect(calc.groupPaidStatus(g, 1, "2027-03").status).toBe("paid");
  });
});

describe("TWINT", () => {
  it("stays out of the business and counts apart, also when a client has both kinds of package", () => {
    const before = calc.threshold(d, "2027-02").received;
    const receipts = calc.businessPayments(d).length;
    const prepaid = calc.prepaid(d, "2027-02").private;
    d.Packages!.push({ id: 2, client_id: 2, date: "2027-01-05", lessons: 5, price: 200, method: "twint", receipt: "pending" },
                     { id: 3, client_id: 1, date: "2027-01-01", lessons: 1, price: 200, method: "twint", receipt: "none" });
    d.Lessons!.push(lesson(6, 2, "2027-01-15"), lesson(7, 2, "2027-02-20", { kind: "spot", price: 240, method: "twint", receipt: "none" }));
    expect(calc.twint(d, ["2027-01"])).toEqual({ earned: 400, received: 1200 });
    expect(calc.twint(d, ["2027-02"])).toEqual({ earned: 240, received: 240 });
    expect(calc.earned(d, "2027-01").private).toBe(450); // Dana's first lesson came from her TWINT package
    expect(calc.earned(d, "2027-02").private).toBe(150);
    expect([calc.threshold(d, "2027-02").received, calc.businessPayments(d).length]).toEqual([before, receipts]);
    expect(calc.prepaid(d, "2027-02").private).toBe(prepaid + 150);
  });
});

describe("threshold", () => {
  it("counts declared payments only: cash only once its receipt is issued", () => {
    const data = { ...g, Packages: d.Packages };
    expect(calc.threshold(data, "2026-11").received).toBe(600); // Noa's ₪400 cash, no receipt
    g.Enrollments![1].receipt = "pending";
    expect(calc.threshold(data, "2026-11").received).toBe(600); // pending: not declared yet
    g.Enrollments![1].receipt = "issued";
    expect(calc.threshold(data, "2026-11").received).toBe(1000);
  });

  it("splits money in into declared and not declared", () => {
    const data = { ...g, Packages: d.Packages, Lessons: d.Lessons };
    expect(calc.moneyIn(data, ["2026-09", "2026-10", "2026-11"])).toEqual({ total: 1000, declared: 600, undeclared: 400, private: 0, classes: 1000 });
    expect(calc.moneyIn(data, ["2027-01", "2027-02"])).toEqual({ total: 1650, declared: 1500, undeclared: 150, private: 1650, classes: 0 });
    expect(calc.cumulativeDeclared(data, 2026).slice(8)).toEqual([600, 600, 600, 600]);
  });

  it("gives room left and a safe monthly figure", () => {
    const data = empty();
    data.Enrollments = [enrollment(1, 96_000, { payDate: "2026-03-01", method: "transfer", receipt: "issued" })];
    expect(calc.threshold(data, "2026-11")).toEqual({ received: 96_000, limit: 120_000, percent: 80, room_left: 24_000,
                                                     months_left: 2, safe_monthly: 12_000, level: "orange" });
  });

  it.each([[95_000, "green"], [114_000, "red"], [130_000, "red"]])("is %s -> %s, with no room over the limit", (amount, level) => {
    const data = empty();
    data.Enrollments = [enrollment(1, amount, { payDate: "2026-01-01", method: "bit", receipt: "issued" })];
    const status = calc.threshold(data, "2026-12");
    expect(status.level).toBe(level);
    expect(status.room_left).toBe(Math.max(0, 120_000 - amount));
  });
});

describe("expenses", () => {
  it("spreads a yearly subscription over twelve months", () => {
    const data = empty();
    data.Expenses = [{ id: 1, date: "2026-10-10", amount: 1200, months: 12 }, { id: 2, date: "2026-10-20", amount: 50, months: 1 }];
    expect(calc.expensesMonth(data, "2026-10")).toEqual({ cost: 150, paid: 1250 });
    expect(calc.expensesMonth(data, "2027-09")).toEqual({ cost: 100, paid: 0 });
    expect(calc.expensesMonth(data, "2027-10")).toEqual({ cost: 0, paid: 0 });
    expect(calc.expenseMonths(data.Expenses[1])).toEqual(["2026-10"]);
  });
});

describe("Python rounding", () => {
  it("rounds exact ties to even, like Python's round()", () => {
    expect(calc.pyRound(0.125, 2)).toBe(0.12);
    expect(calc.pyRound(0.375, 2)).toBe(0.38);
    expect(calc.pyRound(2.5)).toBe(2);
    expect(calc.pyRound(3.5)).toBe(4);
    expect(calc.pyRound(2.675, 2)).toBe(2.67); // 2.675 is really 2.67499…
    expect(calc.pyRound(-0.001, 2)).toBe(0);
  });
});
