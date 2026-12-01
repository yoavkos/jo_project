// The accountant report: declared payments only, the period from the address, and what is left out.
import { describe, expect, it } from "vitest";
import type { CalcData } from "../src/calc";
import { buildReport, readPeriod } from "../src/report";

const data: CalcData = {
  Clients: [{ id: 1, name: "Dana" }],
  Packages: [{ id: 1, client_id: 1, date: "2027-01-03", lessons: 10, price: 150, method: "bit", receipt: "pending" }],
  Lessons: [
    { id: 1, client_id: 1, date: "2027-01-10", count: 1, kind: "spot", price: 150, method: "cash", receipt: "none" },
    { id: 2, client_id: 1, date: "2027-01-17", count: 1, kind: "spot", price: 150, method: "cash", receipt: "pending" },
    { id: 3, client_id: 1, date: "2027-01-24", count: 1, kind: "spot", price: 150, method: "cash", receipt: "issued", receipt_no: "12" },
  ],
  Enrollments: [], Students: [], Semesters: [], Groups: [], Schools: [],
};

describe("accountant report", () => {
  it("keeps declared payments and counts the ones left out", () => {
    const report = buildReport(data, ["2027-01"]);
    expect(report.payments.map((p) => [p.sheet, p.id, p.method, p.receipt])).toEqual([
      ["Packages", 1, "bit", "pending"], ["Lessons", 3, "cash", "issued"]]);
    expect(report.leftOut).toEqual({ count: 2, total: 300 });
    expect(report.table.total).toBe(1650);
    expect(report.table.rows.find((r) => r.method === "cash")!.cells).toEqual([0, 150, 0]); // pending, issued, none
  });

  it("reads the period from the address, with this month as the default", () => {
    expect(readPeriod(new URLSearchParams(""), "2027-05-20")).toMatchObject({ kind: "month", year: 2027, number: 5, label: "2027-05" });
    expect(readPeriod(new URLSearchParams("kind=quarter&year=2027&number=2"), "2027-05-20").months).toEqual(["2027-04", "2027-05", "2027-06"]);
    expect(readPeriod(new URLSearchParams("kind=quarter&number=9"), "2027-11-02")).toMatchObject({ number: 4, label: "2027-Q4" });
    expect(readPeriod(new URLSearchParams("kind=year&year=2026"), "2027-05-20").months).toHaveLength(12);
  });
});
