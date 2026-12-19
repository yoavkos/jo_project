// Money logic — a line-by-line port of calc.py. Pure functions: they get rows and return numbers.
// Dates are "YYYY-MM-DD" strings and months "YYYY-MM" strings. `data` maps a sheet name to its rows.
// Rounding follows Python's round() (see pyRound), so both apps give the same numbers to the agora.

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Rec = Record<string, any>;
export type CalcData = Record<string, Rec[] | undefined>;

export const THRESHOLD = 120_000;

const rows = (data: CalcData, sheet: string): Rec[] => data[sheet] ?? [];
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const two = (n: number) => String(n).padStart(2, "0");
const maxText = (a: string, b: string) => (a > b ? a : b);
const minText = (a: string, b: string) => (a < b ? a : b);
const byDateThenId = (a: Rec, b: Rec) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id);

/** Python's round(x, digits): the nearest value, and on an exact tie the even one (round(0.125, 2) is 0.12). */
export function pyRound(x: number, digits = 0): number {
  // A true tie is a number whose exact decimal value ends in 5 right after the kept digits. Checked on
  // the exact digits (toFixed with many places), not on x * 10**digits, which can round 2.67499… to 267.5.
  const exact = Math.abs(x).toFixed(Math.min(100, digits + 40));
  const rest = exact.slice(exact.indexOf(".") + 1 + digits);
  let result: number;
  if (/^50*$/.test(rest)) {
    const kept = Number(exact.slice(0, exact.indexOf(".") + 1 + digits).replace(/\.$/, ""));
    const lastDigit = Math.round(kept * 10 ** digits) % 10;
    const away = lastDigit % 2 === 1; // round to the even neighbour
    result = Math.sign(x) * Number((kept + (away ? 10 ** -digits : 0)).toFixed(digits));
  } else {
    result = Number(x.toFixed(digits)); // toFixed rounds the exact value of x, as Python does
  }
  return result === 0 ? 0 : result; // never -0
}

// --- Months -------------------------------------------------------------------

/** Every month from start to end, both included: ["2026-09", …, "2027-01"]. */
export function monthsBetween(start: string, end: string): string[] {
  let [year, month] = start.split("-").map(Number);
  const months: string[] = [];
  while (`${year}-${two(month)}` <= end) {
    months.push(`${year}-${two(month)}`);
    [year, month] = month === 12 ? [year + 1, 1] : [year, month + 1];
  }
  return months;
}

/** Move a month forward (or back): addMonths("2026-12", 1) === "2027-01". */
export function addMonths(month: string, count: number): string {
  const [year, number] = month.split("-").map(Number);
  const total = year * 12 + number - 1 + count;
  return `${Math.floor(total / 12)}-${two((total % 12) + 1)}`;
}

// --- Private lessons ----------------------------------------------------------

export type Allocation = { month: string; client_id: number; lesson_id: number; package_id: number | null;
                           count: number; price: number; spot: boolean };

/** What each lesson was worth, in date order. Lessons paid on the spot keep their own price (spot);
 *  package lessons are taken from the client's packages, oldest first; lessons with no package left
 *  get package_id null and price 0. */
export function allocateLessons(data: CalcData): Allocation[] {
  const left = new Map<number, number>();
  const packagesOf = new Map<number, Rec[]>();
  for (const pack of [...rows(data, "Packages")].sort(byDateThenId)) {
    left.set(pack.id, pack.lessons);
    packagesOf.set(pack.client_id, [...(packagesOf.get(pack.client_id) ?? []), pack]);
  }
  const allocations: Allocation[] = [];
  for (const lesson of [...rows(data, "Lessons")].sort(byDateThenId)) {
    if (lesson.kind === "spot") {
      allocations.push(allocation(lesson, null, lesson.count, lesson.price, true));
      continue;
    }
    let toPlace = lesson.count;
    for (const pack of packagesOf.get(lesson.client_id) ?? []) {
      const used = Math.min(toPlace, left.get(pack.id)!);
      if (used) {
        left.set(pack.id, left.get(pack.id)! - used);
        toPlace -= used;
        allocations.push(allocation(lesson, pack.id, used, pack.price));
      }
    }
    if (toPlace) allocations.push(allocation(lesson, null, toPlace, 0));
  }
  return allocations;
}

function allocation(lesson: Rec, packageId: number | null, count: number, price: number, spot = false): Allocation {
  return { month: lesson.date.slice(0, 7), client_id: lesson.client_id, lesson_id: lesson.id, package_id: packageId, count, price, spot };
}

/** Lessons left at the end of untilMonth in the client's packages bought by then. */
export function lessonsLeft(data: CalcData, clientId: number, untilMonth = "9999-12"): number {
  const used = usedPerPackage(data, untilMonth);
  return sum(packagesBy(data, untilMonth).filter((p) => p.client_id === clientId).map((p) => p.lessons - (used.get(p.id) ?? 0)));
}

/** One client's month: lessons, their value, lessons with no package, and lessons left after it. */
export function clientMonth(data: CalcData, clientId: number, month: string) {
  const found = allocateLessons(data).filter((a) => a.client_id === clientId && a.month === month);
  return {
    count: sum(found.map((a) => a.count)),
    amount: pyRound(sum(found.map((a) => a.count * a.price)), 2),
    unpaid: sum(found.filter((a) => a.package_id === null && !a.spot).map((a) => a.count)),
    left: lessonsLeft(data, clientId, month),
  };
}

/** Package id -> lessons used up to and including untilMonth. */
export function usedPerPackage(data: CalcData, untilMonth = "9999-12"): Map<number, number> {
  const used = new Map<number, number>();
  for (const row of allocateLessons(data)) {
    if (row.package_id && row.month <= untilMonth) used.set(row.package_id, (used.get(row.package_id) ?? 0) + row.count);
  }
  return used;
}

function packagesBy(data: CalcData, untilMonth: string): Rec[] {
  return rows(data, "Packages").filter((p) => p.date.slice(0, 7) <= untilMonth);
}

// --- Classes ------------------------------------------------------------------
// A school year has S1 (1 Sep - 31 Jan) and S2 (1 Feb - 30 Jun). An enrollment is one student in one
// semester; its price is spread over the student's days in class, from their start date (the semester
// start by default) to the semester end, both included.

export const TERMS = ["S1", "S2"] as const;

/** The school year a date falls in, named by the year it starts: "2027-01-15" -> 2026. */
export function schoolYear(day: string): number {
  const year = Number(day.slice(0, 4));
  return Number(day.slice(5, 7)) >= 8 ? year : year - 1;
}

/** Default dates of a semester of the school year starting in `year`. */
export function defaultSemester(year: number, term: string) {
  if (term === "S1") return { year, term, start: `${year}-09-01`, end: `${year + 1}-01-31` };
  return { year, term, start: `${year + 1}-02-01`, end: `${year + 1}-06-30` };
}

/** "S1 2026–27". */
export function semesterName(semester: { year: number; term: string }): string {
  return `${semester.term} ${semester.year}–${String(semester.year + 1).slice(2)}`;
}

const dayNumber = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))) / 86_400_000;

/** Days from start to end, both included: daysBetween("2026-09-01", "2026-09-30") === 30. */
export function daysBetween(start: string, end: string): number {
  return dayNumber(end) - dayNumber(start) + 1;
}

/** First and last day of a month: ["2027-02-01", "2027-02-28"]. */
export function monthBounds(month: string): [string, string] {
  const [year, number] = month.split("-").map(Number);
  return [`${month}-01`, `${month}-${two(new Date(Date.UTC(year, number, 0)).getUTCDate())}`];
}

/** Price for a student starting on `start`: the price times the share of semester days left, to ₪1. */
export function proportionalPrice(price: number, semester: Rec, start: string): number {
  start = maxText(start, semester.start);
  if (start > semester.end) return 0;
  return pyRound((price * daysBetween(start, semester.end)) / daysBetween(semester.start, semester.end));
}

/** First and last day a student is in class for this enrollment. */
export function classPeriod(data: CalcData, enrollment: Rec): [string, string] {
  const semester = byId(rows(data, "Semesters"), enrollment.semester_id);
  return [enrollment.start || semester.start, semester.end];
}

function classEarnedBetween(data: CalcData, enrollment: Rec, first: string, last: string): number {
  const [start, end] = classPeriod(data, enrollment);
  const from = maxText(start, first);
  const to = minText(end, last);
  if (from > to) return 0;
  return (enrollment.price * daysBetween(from, to)) / daysBetween(start, end);
}

/** What an enrollment earned in one month. */
export function classEarned(data: CalcData, enrollment: Rec, month: string): number {
  return classEarnedBetween(data, enrollment, ...monthBounds(month));
}

/** True if the student is in class on at least one day of the month. */
export function inClass(data: CalcData, enrollment: Rec, month: string): boolean {
  const [start, end] = classPeriod(data, enrollment);
  const [first, last] = monthBounds(month);
  return start <= last && end >= first;
}

/** The amount paid for an enrollment by the end of untilMonth: its price, or 0. */
export function paidBy(enrollment: Rec, untilMonth = "9999-12"): number {
  return enrollment.paid && enrollment.pay_date.slice(0, 7) <= untilMonth ? enrollment.price : 0;
}

function byId(list: Rec[], id: unknown): Rec {
  const found = list.find((row) => row.id === id);
  if (!found) throw new Error(`No row with id ${id}`);
  return found;
}

// --- Earned, received, prepaid, owed -------------------------------------------

export type Split = { private: number; classes: number; total: number };

function split(privatePart: number, classes: number): Split {
  const p = pyRound(privatePart, 2);
  const c = pyRound(classes, 2);
  return { private: p, classes: c, total: pyRound(p + c, 2) };
}

// TWINT is money from abroad (SPEC 3): entered in francs, kept in shekels, and no part of the business —
// not its income, the threshold or the accountant report. It counts only in her personal picture.
// shortcut: one fixed rate, also used to show a saved price in francs again; a new rate needs the rate kept per row
export const CHF_RATE = 4;
const isTwint = (row: Rec) => row.method === "twint";

/** allocateLessons, apart: the business's lessons, and those paid by TWINT. */
export function splitAllocations(data: CalcData) {
  const ids = (sheet: string) => new Set(rows(data, sheet).filter(isTwint).map((row) => row.id));
  const packages = ids("Packages");
  const lessons = ids("Lessons");
  const abroad = (a: Allocation) => (a.spot ? lessons.has(a.lesson_id) : packages.has(a.package_id));
  const all = allocateLessons(data);
  return { business: all.filter((a) => !abroad(a)), twint: all.filter(abroad) };
}

/** TWINT in the given months, in shekels: the lessons given, and the money that came in. */
export function twint(data: CalcData, months: string[]) {
  const within = (date: string) => months.includes(date.slice(0, 7));
  return {
    earned: pyRound(sum(splitAllocations(data).twint.filter((a) => within(a.month)).map((a) => a.count * a.price)), 2),
    received: pyRound(sum([...rows(data, "Packages").filter(isTwint).filter((p) => within(p.date)).map((p) => p.lessons * p.price),
                           ...rows(data, "Lessons").filter(isTwint).filter((l) => within(l.date)).map((l) => l.count * l.price)]), 2),
  };
}

/** Value of the work done in a month. */
export function earned(data: CalcData, month: string): Split {
  const privatePart = sum(splitAllocations(data).business.filter((row) => row.month === month).map((row) => row.count * row.price));
  const classes = sum(rows(data, "Enrollments").map((e) => classEarned(data, e, month)));
  return split(privatePart, classes);
}

export type Payment = { date: string; amount: number; method: string; receipt: string; receipt_no: string | null;
                        source: "private" | "classes"; sheet: "Packages" | "Lessons" | "Enrollments"; id: number };

/** Every business payment: packages, lessons paid on the spot, and paid class semesters — each with
 *  the sheet and id of the row it came from, so pages can link back to it. */
export function businessPayments(data: CalcData): Payment[] {
  const packages = rows(data, "Packages").filter((p) => !isTwint(p)).map((p): Payment => ({
    date: p.date, amount: p.lessons * p.price, method: p.method, receipt: p.receipt, receipt_no: p.receipt_no ?? null,
    source: "private", sheet: "Packages", id: p.id }));
  const spot = rows(data, "Lessons").filter((l) => l.kind === "spot" && !isTwint(l)).map((l): Payment => ({
    date: l.date, amount: l.count * l.price, method: l.method, receipt: l.receipt, receipt_no: l.receipt_no ?? null,
    source: "private", sheet: "Lessons", id: l.id }));
  const classes = rows(data, "Enrollments").filter((e) => e.paid).map((e): Payment => ({
    date: e.pay_date, amount: e.price, method: e.method, receipt: e.receipt, receipt_no: e.receipt_no ?? null,
    source: "classes", sheet: "Enrollments", id: e.id }));
  return [...packages, ...spot, ...classes];
}

/** Money that came in during a month. */
export function received(data: CalcData, month: string, includeCash = true): Split {
  const totals = { private: 0, classes: 0 };
  for (const payment of businessPayments(data)) {
    if (payment.date.slice(0, 7) === month && (includeCash || payment.method !== "cash")) totals[payment.source] += payment.amount;
  }
  return split(totals.private, totals.classes);
}

/** Money received for work not done yet, at the end of untilMonth. */
export function prepaid(data: CalcData, untilMonth: string): Split {
  const used = usedPerPackage(data, untilMonth);
  const privatePart = sum(packagesBy(data, untilMonth).filter((p) => !isTwint(p)).map((p) => (p.lessons - (used.get(p.id) ?? 0)) * p.price));
  const lastDay = monthBounds(untilMonth)[1];
  const classes = sum(rows(data, "Enrollments").map((e) =>
    Math.max(0, paidBy(e, untilMonth) - classEarnedBetween(data, e, "0000-01-01", lastDay))));
  return split(privatePart, classes);
}

/** What parents still owe for classes: the semesters not paid yet. */
export function owed(data: CalcData): number {
  return pyRound(sum(rows(data, "Enrollments").filter((e) => !e.paid).map((e) => e.price)), 2);
}

/** One group's month: students in class, value earned, and money received from its parents. */
export function groupMonth(data: CalcData, groupId: number, month: string) {
  const enrollments = rows(data, "Enrollments").filter((e) => e.group_id === groupId);
  return {
    children: enrollments.filter((e) => inClass(data, e, month)).length,
    earned: pyRound(sum(enrollments.map((e) => classEarned(data, e, month))), 2),
    received: pyRound(sum(enrollments.filter((e) => e.paid && e.pay_date.slice(0, 7) === month).map((e) => e.price)), 2),
  };
}

/** Is this month's work in a group paid for? Looks at the students in class this month:
 *  "paid" — every one had paid by the end of the month (some or all this month);
 *  "advance" — every one had paid before this month (nothing new was due now);
 *  "unpaid" — `unpaid` students had not paid by the end of the month; their share of the month's work is `unpaid_work`. */
export function groupPaidStatus(data: CalcData, groupId: number, month: string) {
  const inMonth = rows(data, "Enrollments").filter((e) => e.group_id === groupId && inClass(data, e, month));
  const unpaid = inMonth.filter((e) => !paidBy(e, month));
  if (unpaid.length) {
    return { status: "unpaid", unpaid: unpaid.length, unpaid_work: pyRound(sum(unpaid.map((e) => classEarned(data, e, month))), 2) };
  }
  const advance = inMonth.length > 0 && inMonth.every((e) => e.pay_date.slice(0, 7) < month);
  return { status: advance ? "advance" : "paid", unpaid: 0, unpaid_work: 0 };
}

/** Money received in a month per payment method: { bit: 600, … }. */
export function receivedByMethod(data: CalcData, month: string): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const payment of businessPayments(data)) {
    if (payment.date.slice(0, 7) === month) totals[payment.method] = pyRound((totals[payment.method] ?? 0) + payment.amount, 2);
  }
  return totals;
}

export type MonthTotals = { month: string; earned: number; received: number; cash: number; salary: number; total: number };

/** A month in one row: business earned and received, cash part, salary, and everything received. */
export function monthTotals(data: CalcData, month: string): MonthTotals {
  const receivedAll = received(data, month).total;
  const salary = sum(rows(data, "Salary").filter((row) => row.month === month).map((row) => row.net));
  return {
    month,
    earned: earned(data, month).total,
    received: receivedAll,
    cash: pyRound(receivedAll - received(data, month, false).total, 2),
    salary,
    total: pyRound(receivedAll + salary, 2),
  };
}

const MONTH_NUMBERS = Array.from({ length: 12 }, (_, i) => two(i + 1));

/** Twelve month rows of a year and their sum. */
export function yearTotals(data: CalcData, year: number | string): [MonthTotals[], Omit<MonthTotals, "month">] {
  const months = MONTH_NUMBERS.map((number) => monthTotals(data, `${year}-${number}`));
  const add = (key: Exclude<keyof MonthTotals, "month">) => pyRound(sum(months.map((row) => row[key])), 2);
  return [months, { earned: add("earned"), received: add("received"), cash: add("cash"), salary: add("salary"), total: add("total") }];
}

/** Money received from January up to each month of the year (the threshold line). */
export function cumulativeReceived(data: CalcData, year: number | string, includeCash = false): number[] {
  let running = 0;
  return MONTH_NUMBERS.map((number) => {
    running += received(data, `${year}-${number}`, includeCash).total;
    return pyRound(running, 2);
  });
}

/** Months of a period: ("month", 2026, 11), ("quarter", 2026, 4) or ("year", 2026). */
export function periodMonths(kind: "month" | "quarter" | "year", year: number, number = 1): string[] {
  const [first, length] = kind === "month" ? [number, 1] : kind === "quarter" ? [(number - 1) * 3 + 1, 3] : [1, 12];
  return Array.from({ length }, (_, i) => `${year}-${two(first + i)}`);
}

/** Totals per payment method (rows) and receipt status (columns), with row, column and grand totals. */
export function receiptTable(payments: Payment[], methods: string[], receipts: string[]) {
  const cells = new Map<string, number>();
  for (const m of methods) for (const r of receipts) cells.set(`${m}|${r}`, 0);
  for (const p of payments) {
    const key = `${p.method}|${p.receipt}`;
    if (!cells.has(key)) throw new Error(`Unknown method or receipt: ${key}`);
    cells.set(key, cells.get(key)! + p.amount);
  }
  const at = (m: string, r: string) => cells.get(`${m}|${r}`)!;
  const tableRows = methods.map((m) => ({ method: m, cells: receipts.map((r) => pyRound(at(m, r), 2)),
                                          total: pyRound(sum(receipts.map((r) => at(m, r))), 2) }));
  const columns = receipts.map((r) => pyRound(sum(methods.map((m) => at(m, r))), 2));
  return { rows: tableRows, columns, total: pyRound(sum(columns), 2) };
}

// --- Expenses -------------------------------------------------------------------
// An expense is paid on one date. It costs its whole amount in that month or, spread over N months
// (a yearly Zoom subscription: 12), amount / N in each month from that month on.

/** The months an expense is counted in. */
export function expenseMonths(expense: Rec): string[] {
  const first = expense.date.slice(0, 7);
  return monthsBetween(first, addMonths(first, (expense.months || 1) - 1));
}

/** What an expense costs in one month (0 outside its months). */
export function expenseShare(expense: Rec, month: string): number {
  const months = expenseMonths(expense);
  return months.includes(month) ? expense.amount / months.length : 0;
}

/** { cost: cost counted in the month (spread), paid: money that went out in the month }. */
export function expensesMonth(data: CalcData, month: string) {
  const expenses = rows(data, "Expenses");
  return { cost: pyRound(sum(expenses.map((e) => expenseShare(e, month))), 2),
           paid: pyRound(sum(expenses.filter((e) => e.date.slice(0, 7) === month).map((e) => e.amount)), 2) };
}

// --- Declared, threshold ----------------------------------------------------------
// SPEC 3 / 7a (v1.0): a business payment is declared — for the accountant and the yearly threshold —
// unless it is cash without an issued receipt ("pending" counts as not declared until it is issued).
// The school salary is never business money.

export function isDeclared(payment: Payment): boolean {
  return payment.method !== "cash" || payment.receipt === "issued";
}

/** Business money that came in during the given months: declared, not declared, and by source. */
export function moneyIn(data: CalcData, months: string[]) {
  const inPeriod = businessPayments(data).filter((p) => months.includes(p.date.slice(0, 7)));
  const add = (list: Payment[]) => pyRound(sum(list.map((p) => p.amount)), 2);
  return { total: add(inPeriod), declared: add(inPeriod.filter(isDeclared)), undeclared: add(inPeriod.filter((p) => !isDeclared(p))),
           private: add(inPeriod.filter((p) => p.source === "private")), classes: add(inPeriod.filter((p) => p.source === "classes")) };
}

/** Declared money from January up to each month of the year (the threshold line). */
export function cumulativeDeclared(data: CalcData, year: number | string): number[] {
  let running = 0;
  return MONTH_NUMBERS.map((number) => {
    running += moneyIn(data, [`${year}-${number}`]).declared;
    return pyRound(running, 2);
  });
}

/** Where the year stands against the yearly limit, as of currentMonth — declared payments only. */
export function threshold(data: CalcData, currentMonth: string, limit = THRESHOLD) {
  const year = currentMonth.slice(0, 4);
  const total = pyRound(sum(businessPayments(data)
    .filter((p) => p.date.slice(0, 4) === year && isDeclared(p)).map((p) => p.amount)), 2);
  const percent = (total / limit) * 100;
  const roomLeft = Math.max(0, limit - total);
  const monthsLeft = 12 - Number(currentMonth.slice(5)) + 1; // this month counts as left
  return {
    received: total,
    limit,
    percent: pyRound(percent, 1),
    room_left: pyRound(roomLeft, 2),
    months_left: monthsLeft,
    safe_monthly: pyRound(roomLeft / monthsLeft), // a guide figure: whole shekels
    level: percent < 80 ? "green" : percent < 95 ? "orange" : "red",
  };
}
