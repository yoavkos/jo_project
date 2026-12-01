// The accountant report (report.py), with the declared rule (SPEC 7a): only declared payments —
// every business payment except cash without an issued receipt — go into the table, the list and
// the Excel file. The ones left out are counted on screen only, so nothing is missed by accident.
import * as calc from "./calc";
import type { CalcData, Payment } from "./calc";
import { METHODS, RECEIPTS, describePayments } from "./common";

export const KINDS = ["month", "quarter", "year"] as const;
export type Kind = (typeof KINDS)[number];
export type ReportPeriod = { kind: Kind; year: number; number: number; months: string[]; label: string };

/** ?kind=&year=&number= with safe defaults (this month). */
export function readPeriod(query: URLSearchParams, today: string): ReportPeriod {
  const kind = (KINDS as readonly string[]).includes(query.get("kind") ?? "") ? (query.get("kind") as Kind) : "month";
  const yearRaw = query.get("year") ?? "";
  const year = /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : Number(today.slice(0, 4));
  const monthNow = Number(today.slice(5, 7));
  const limit = { month: 12, quarter: 4, year: 1 }[kind];
  const fallback = { month: monthNow, quarter: Math.floor((monthNow - 1) / 3) + 1, year: 1 }[kind];
  const raw = Number(query.get("number"));
  const number = Number.isInteger(raw) && raw >= 1 && raw <= limit ? raw : fallback;
  const months = calc.periodMonths(kind, year, number);
  const label = { month: months[0], quarter: `${year}-Q${number}`, year: String(year) }[kind];
  return { kind, year, number, months, label };
}

export function buildReport(data: CalcData, months: string[]) {
  const inPeriod = calc.businessPayments(data).filter((p) => months.includes(p.date.slice(0, 7)))
    .sort((a, b) => a.date.localeCompare(b.date));
  const declared = inPeriod.filter(calc.isDeclared);
  const leftOut = inPeriod.filter((p) => !calc.isDeclared(p));
  return {
    payments: describePayments(data, declared),
    table: calc.receiptTable(declared, METHODS, RECEIPTS),
    leftOut: { count: leftOut.length, total: calc.pyRound(leftOut.reduce((sum, p) => sum + p.amount, 0), 2) },
  };
}

type Described = Payment & { payer: string };

/** The report as an Excel file (two sheets: totals and payments), downloaded by the browser. */
export async function downloadExcel(report: ReturnType<typeof buildReport>, t: (key: string) => string, label: string) {
  const { default: ExcelJS } = await import("exceljs"); // loaded only when exporting
  const workbook = new ExcelJS.Workbook();
  const summary = workbook.addWorksheet(t("report_summary_sheet"));
  summary.addRow([t("method"), ...RECEIPTS.map((r) => t(`receipt_${r}`)), t("total")]);
  for (const row of report.table.rows) summary.addRow([t(`method_${row.method}`), ...row.cells, row.total]);
  summary.addRow([t("total"), ...report.table.columns, report.table.total]).font = { bold: true };

  const payments = workbook.addWorksheet(t("payments"));
  payments.addRow([t("date"), t("payer"), t("source"), t("amount"), t("method"), t("receipt"), t("receipt_no")]);
  for (const p of report.payments as Described[]) {
    const [y, m, d] = p.date.split("-").map(Number);
    const row = payments.addRow([new Date(Date.UTC(y, m - 1, d)), p.payer, t(p.source === "private" ? "lessons" : "classes"),
      p.amount, t(`method_${p.method}`), t(`receipt_${p.receipt}`), p.receipt_no ?? ""]);
    row.getCell(1).numFmt = "dd/mm/yyyy";
  }
  for (const sheet of [summary, payments]) {
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach((column) => (column.width = 18));
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  link.download = `report-${label}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
