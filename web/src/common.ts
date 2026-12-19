// Small helpers shared by the screens — a port of common.py.
import type { CalcData, Payment } from "./calc";

export const METHODS = ["bit", "paybox", "transfer", "cheque", "cash"];
export const PRIVATE_METHODS = [...METHODS, "twint"]; // private lessons only (see calc.CHF_RATE)
export const RECEIPTS = ["pending", "issued", "none"];

/** Today as "YYYY-MM-DD", in her own time zone. */
export function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** The current month as "YYYY-MM". */
export function thisMonth(): string {
  return today().slice(0, 7);
}

/** Add who paid and a link to where each payment is kept (payments from calc.businessPayments). */
export function describePayments(data: CalcData, payments: Payment[]) {
  const byId = (sheet: string, id: unknown) => (data[sheet] ?? []).find((row) => row.id === id)!;
  return payments.map((p) => {
    if (p.sheet === "Packages" || p.sheet === "Lessons") {
      const clientId = byId(p.sheet, p.id).client_id;
      return { ...p, payer: String(byId("Clients", clientId).name), link: `#/clients/${clientId}` };
    }
    const enrollment = byId("Enrollments", p.id);
    return { ...p, payer: String(byId("Students", enrollment.student_id).name), link: `#/classes?semester=${enrollment.semester_id}` };
  });
}

/** A setting from already-read data, or the fallback. */
export function setting<T>(data: CalcData, key: string, fallback: T): T {
  const row = (data.Settings ?? []).find((r) => r.key === key);
  return row && row.value !== null ? (row.value as T) : fallback;
}
