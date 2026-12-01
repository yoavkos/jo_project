// The whole demo (90 students, 10 clients, expenses, salary) through both apps: calc.ts must give
// exactly what calc.py gave. Regenerate the answers with web/tests/fixtures/make_demo_calc.py.
import { describe, expect, it } from "vitest";
import * as calc from "../src/calc";
import fixture from "./fixtures/demo-calc.json";

const data = fixture.data as unknown as calc.CalcData;
const answers = fixture.answers as any;

describe("same answers as the Python app on the demo data", () => {
  for (const [month, want] of Object.entries<any>(answers.months)) {
    it(month, () => {
      expect(calc.earned(data, month)).toEqual(want.earned);
      expect(calc.received(data, month)).toEqual(want.received);
      expect(calc.received(data, month, false)).toEqual(want.received_no_cash);
      expect(calc.prepaid(data, month)).toEqual(want.prepaid);
      expect(calc.monthTotals(data, month)).toEqual(want.totals);
      expect(calc.receivedByMethod(data, month)).toEqual(want.by_method);
      expect(calc.expensesMonth(data, month)).toEqual(want.expenses);
      // declared = what calc.py counted (no cash) + cash with an issued receipt (SPEC 7a, v1.0)
      const cashIssued = answers.payments.filter((p: calc.Payment) => p.method === "cash" && p.receipt === "issued"
        && p.date.slice(0, 4) === month.slice(0, 4)).reduce((sum: number, p: calc.Payment) => sum + p.amount, 0);
      expect(calc.threshold(data, month).received).toBe(calc.pyRound(want.threshold.received + cashIssued, 2));
      for (const [group, answer] of Object.entries<any>(want.groups)) {
        expect(calc.groupMonth(data, Number(group), month)).toEqual(answer.month);
        expect(calc.groupPaidStatus(data, Number(group), month)).toEqual(answer.paid);
      }
      for (const [client, answer] of Object.entries<any>(want.clients)) {
        expect(calc.clientMonth(data, Number(client), month)).toEqual(answer);
      }
    });
  }

  it("owed, years, running totals and lessons left", () => {
    expect(calc.owed(data)).toEqual(answers.owed);
    for (const year of ["2026", "2027"]) {
      expect(calc.yearTotals(data, year)).toEqual(answers.years[year]);
      expect(calc.cumulativeReceived(data, year)).toEqual(answers.cumulative[year]);
    }
    for (const [client, left] of Object.entries(answers.lessons_left)) expect(calc.lessonsLeft(data, Number(client))).toBe(left);
  });

  it("allocations, payments and pro rata prices", () => {
    expect(calc.allocateLessons(data)).toEqual(answers.allocations);
    expect(calc.businessPayments(data)).toEqual(answers.payments);
    const prices = data.Semesters!.flatMap((s) => [950, 1100, 1234].flatMap((p) =>
      ["2026-09-01", "2026-10-17", "2026-11-03", "2026-12-25", "2027-01-31", "2027-03-15"].map((day) => calc.proportionalPrice(p, s, day))));
    expect(prices).toEqual(answers.pro_rata);
  });
});
