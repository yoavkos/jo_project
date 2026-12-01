// Small helpers shared by the screens — a port of common.py.
import type { CalcData } from "./calc";

export const METHODS = ["bit", "paybox", "transfer", "cheque", "cash"];
export const RECEIPTS = ["pending", "issued", "none"];
/** The app tracks from 2027; 2026 entries only feed earned and prepaid (SPEC 12a). */
export const FIRST_MONTH = "2027-01";

/** Today as "YYYY-MM-DD", in her own time zone. */
export function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** The current month as "YYYY-MM". */
export function thisMonth(): string {
  return today().slice(0, 7);
}

/** The month to show by default: this month, but never before January 2027. */
export function trackedMonth(): string {
  const month = thisMonth();
  return month > FIRST_MONTH ? month : FIRST_MONTH;
}

/** A setting from already-read data, or the fallback. */
export function setting<T>(data: CalcData, key: string, fallback: T): T {
  const row = (data.Settings ?? []).find((r) => r.key === key);
  return row && row.value !== null ? (row.value as T) : fallback;
}
