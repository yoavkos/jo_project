// The Summaries tab's numbers for a period (one month, or the months of a year) — SPEC 7a.
// Part 1, the business: money in (declared / not), the threshold, work done, expenses, profit,
// owed and prepaid. Part 2, overall: estimated income = work done + school salary.
import * as calc from "./calc";
import type { CalcData, Rec } from "./calc";
import * as classes from "./classes";

const sum = (values: number[]) => calc.pyRound(values.reduce((total, value) => total + value, 0), 2);

export type Period = { kind: "month" | "year"; value: string; months: string[] };

/** The period asked for in the address (?month=2026-11 or ?year=2026), or the given month. */
export function periodOf(query: URLSearchParams, fallbackMonth: string): Period {
  const year = query.get("year") ?? "";
  if (/^\d{4}$/.test(year)) return { kind: "year", value: year, months: calc.periodMonths("year", Number(year)) };
  const month = query.get("month") ?? "";
  const value = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : fallbackMonth;
  return { kind: "month", value, months: [value] };
}

export function summarize(data: CalcData, period: Period, limit: number) {
  const { months } = period;
  const last = months[months.length - 1];
  const earnedByMonth = months.map((m) => calc.earned(data, m));
  const salaryByMonth = months.map((m) => sum((data.Salary ?? []).filter((row) => row.month === m).map((row) => Number(row.net))));
  const expensesByMonth = months.map((m) => calc.expensesMonth(data, m));

  const earned = { private: sum(earnedByMonth.map((e) => e.private)), classes: sum(earnedByMonth.map((e) => e.classes)),
                   total: sum(earnedByMonth.map((e) => e.total)) };
  const salary = sum(salaryByMonth);
  const expenses = { cost: sum(expensesByMonth.map((e) => e.cost)), paid: sum(expensesByMonth.map((e) => e.paid)) };
  const moneyIn = calc.moneyIn(data, months);
  const twint = calc.twint(data, months);
  const estimated = calc.pyRound(earned.total + salary + twint.earned, 2);
  // for a year: the average over the months that had any work or salary
  const activeMonths = months.filter((_, i) => earnedByMonth[i].total || salaryByMonth[i] || calc.twint(data, [months[i]]).earned).length;

  // private lessons by client
  const given = calc.splitAllocations(data).business.filter((a) => months.includes(a.month));
  const clients = [...new Set(given.map((a) => a.client_id))].map((id) => {
    const rows = given.filter((a) => a.client_id === id);
    return { client: (data.Clients ?? []).find((c) => c.id === id)!, count: rows.reduce((n, a) => n + a.count, 0),
             amount: sum(rows.map((a) => a.count * a.price)), left: calc.lessonsLeft(data, id, last),
             unpaid: rows.filter((a) => a.package_id === null && !a.spot).reduce((n, a) => n + a.count, 0) };
  }).sort((a, b) => String(a.client.name).toLowerCase().localeCompare(String(b.client.name).toLowerCase()));

  // classes by group (school, then grades)
  const groups = (data.Groups ?? []).flatMap((group) => {
    const rows = months.map((m) => calc.groupMonth(data, group.id, m));
    const enrolled = (data.Enrollments ?? []).filter((e) => e.group_id === group.id && months.some((m) => calc.inClass(data, e, m)));
    const received = sum(rows.map((r) => r.received));
    if (!enrolled.length && !received) return [];
    const school = (data.Schools ?? []).find((s) => s.id === group.school_id)!;
    return [{ group, school, label: classes.groupLabel(group), students: enrolled.length, earned: sum(rows.map((r) => r.earned)), received,
              paid: period.kind === "month" ? calc.groupPaidStatus(data, group.id, period.value) : null }];
  }).sort((a, b) => String(a.school.name).toLowerCase().localeCompare(String(b.school.name).toLowerCase())
    || String(a.group.grades).toLowerCase().localeCompare(String(b.group.grades).toLowerCase()));

  const unpaid = (data.Enrollments ?? []).filter((e) => !e.paid).map((e) => classes.enrollmentRow(data, e))
    .sort((a: Rec, b: Rec) => String(a.student.name).toLowerCase().localeCompare(String(b.student.name).toLowerCase()));

  return {
    moneyIn, salary, earned, expenses, clients, groups, unpaid, estimated, twint,
    businessProfit: calc.pyRound(earned.total - expenses.cost, 2),
    afterExpenses: calc.pyRound(estimated - expenses.cost, 2),
    average: activeMonths ? calc.pyRound(estimated / activeMonths, 2) : 0,
    threshold: calc.threshold(data, last, limit),
    owed: calc.owed(data),
    prepaid: calc.prepaid(data, last).total,
  };
}

/** The year's twelve months for the charts: work done by source, money in, and the declared running total. */
export function yearCharts(data: CalcData, year: string) {
  const months = calc.periodMonths("year", Number(year));
  const earned = months.map((m) => calc.earned(data, m));
  const worked = earned.map((e) => e.total).filter(Boolean);
  return {
    months,
    private: earned.map((e) => e.private),
    classes: earned.map((e) => e.classes),
    moneyIn: months.map((m) => calc.moneyIn(data, [m]).total),
    average: worked.length ? calc.pyRound(worked.reduce((a, b) => a + b, 0) / worked.length, 2) : 0,
    declared: calc.cumulativeDeclared(data, year),
  };
}
