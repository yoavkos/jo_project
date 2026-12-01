// Home: where the year stands against the threshold, and how this month looks — as in templates/dashboard.html.
import { useApp } from "../app/context";
import * as calc from "../calc";
import { setting, trackedMonth } from "../common";

export function Dashboard() {
  const { data, t, money, month: monthName, percent } = useApp();
  const all = data.readAll();
  const month = trackedMonth();
  const limit = Number(setting(all, "threshold", calc.THRESHOLD));
  const threshold = calc.threshold(all, month, limit); // declared payments only
  const totals = calc.monthTotals(all, month);
  const earned = calc.earned(all, month);
  const expenses = calc.expensesMonth(all, month);
  const prepaid = calc.prepaid(all, month);
  const owed = calc.owed(all);
  const waiting = calc.businessPayments(all).filter((p) => p.receipt === "pending").length;
  const level = threshold.level;

  return (
    <>
      <div class="dash-head">
        <h1>{t("dashboard")}</h1>
        <span class="muted">{monthName(month)}</span>
      </div>

      <div class="dash">
        <section class="card dash-threshold">
          <div class="hero-top">
            <p class="label">{t("threshold_title")} {month.slice(0, 4)}</p>
            <span class={`pill ${level}`}>{t("level_" + level)}</span>
          </div>
          <p class="dash-big">{money(threshold.received)}<span class="of"> / {money(threshold.limit)}</span></p>
          <div class="progress" role="img" aria-label={percent(threshold.percent)}>
            <div class={`progress-fill ${level}`} style={{ width: `${Math.min(threshold.percent, 100)}%` }} />
            <span class="progress-mark" style={{ left: "80%" }} />
          </div>
          <p class="progress-legend">
            <span>{percent(threshold.percent)} {t("of_the_limit")}</span>
            <span>{t("declared_only")}</span>
          </p>
          <div class="dash-pair">
            <div><span class="label">{t("room_left")}</span><strong>{money(threshold.room_left)}</strong></div>
            <div><span class="label">{t("safe_monthly")}</span><strong>{money(threshold.safe_monthly)}</strong>
              <small>{threshold.months_left} {t("months_left")}</small></div>
          </div>
        </section>

        <section class="card dash-month">
          <p class="label">{t("this_month")}</p>
          <div class="dash-grid">
            <div><span class="label">{t("work_this_month")}</span><strong>{money(totals.earned)}</strong>
              <small>{t("lessons")} {money(earned.private)} · {t("classes")} {money(earned.classes)}</small></div>
            <div><span class="label">{t("in_this_month")}</span><strong>{money(totals.received)}</strong>
              <small>{t("of_which_cash")} {money(totals.cash)}</small></div>
            <div><span class="label">{t("salary")}</span><strong>{money(totals.salary)}</strong></div>
            <div><span class="label">{t("expenses")}</span><strong>{money(expenses.cost)}</strong></div>
          </div>
          <div class="dash-total">
            <span>{t("total_in")}<small>{t("total_in_hint")}</small></span>
            <strong>{money(totals.total)}</strong>
          </div>
        </section>
      </div>

      <div class="dash-tiles">
        <a href={`#/summary?month=${month}`} class="dash-tile">
          <span class="label">{t("paid_in_advance")}</span><strong>{money(prepaid.total)}</strong></a>
        <a href="#/classes" class={`dash-tile ${owed ? "warn" : ""}`}>
          <span class="label">{t("owed")}</span><strong>{money(owed)}</strong></a>
        <a href="#/receipts" class={`dash-tile ${waiting ? "warn" : ""}`}>
          <span class="label">{t("waiting_receipt_short")}</span><strong>{waiting}</strong></a>
      </div>
    </>
  );
}
