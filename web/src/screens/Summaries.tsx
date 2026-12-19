// The Summaries tab (SPEC 7a): a month or a year; part 1 the business, part 2 the overall picture,
// then the year's charts.
import { Chart, registerables } from "chart.js";
import { useEffect, useRef } from "preact/hooks";
import { useApp } from "../app/context";
import * as calc from "../calc";
import type { Rec } from "../calc";
import { setting, thisMonth } from "../common";
import { periodOf, summarize, yearCharts } from "../summaries";

Chart.register(...registerables);

export function Summaries({ query }: { query: URLSearchParams }) {
  const { data, t, money, month: monthName, day, percent } = useApp();
  const all = data.readAll() as unknown as calc.CalcData;
  const period = periodOf(query, thisMonth());
  const limit = Number(setting(all, "threshold", calc.THRESHOLD));
  const s = summarize(all, period, limit);
  const year = period.value.slice(0, 4);
  const isYear = period.kind === "year";
  const step = (by: number) => (isYear ? `#/summary?year=${Number(year) + by}` : `#/summary?month=${calc.addMonths(period.value, by)}`);

  return (
    <>
      <div class="page-head split">
        <h1>{t("summaries")}</h1>
        <div class="segmented period-switch">
          <a href={`#/summary?month=${isYear ? (thisMonth().startsWith(year) ? thisMonth() : `${year}-01`) : period.value}`}
             class={isYear ? "" : "current"}>{t("period_month")}</a>
          <a href={`#/summary?year=${year}`} class={isYear ? "current" : ""}>{t("period_year")}</a>
        </div>
      </div>
      <div class="toolbar">
        <div class="month-nav">
          <a href={step(-1)} class="icon-button" aria-label="←">‹</a>
          <strong>{isYear ? year : monthName(period.value)}</strong>
          <a href={step(1)} class="icon-button" aria-label="→">›</a>
        </div>
      </div>

      {/* --- Part 1: the business --- */}
      <section class="card summary-part part-business">
        <h2 class="card-title"><span class="part-tag">{t("part_business_tag")}</span>{t("business_part_hint")}</h2>
        <div class="stats four">
          <div class="stat"><small>{t("business_money_in")}</small><strong>{money(s.moneyIn.total)}</strong>
            <small>{t("declared")} {money(s.moneyIn.declared)} · {t("not_declared")} {money(s.moneyIn.undeclared)}</small></div>
          <div class="stat"><small>{t("business_work_done")}</small><strong>{money(s.earned.total)}</strong>
            <small>{t("lessons")} {money(s.earned.private)} · {t("classes")} {money(s.earned.classes)}</small></div>
          <div class="stat"><small>{t("business_expenses")}</small><strong>{money(s.expenses.cost)}</strong>
            <small>{t("expenses_period_hint")}</small></div>
          <div class="stat highlight"><small>{t("business_profit")}</small><strong>{money(s.businessProfit)}</strong>
            <small>{t("business_profit_hint")}</small></div>
        </div>
        <p class="hint">{t("money_in_hint")}. {t("not_declared")}: {t("not_declared_hint")}.</p>

        <div class="summary-threshold">
          <div class="hero-top">
            <span class="label">{t("threshold_title")} {year}</span>
            <span class={`pill ${s.threshold.level}`}>{t("level_" + s.threshold.level)}</span>
          </div>
          <p><strong>{money(s.threshold.received)}</strong> / {money(s.threshold.limit)} · {percent(s.threshold.percent)} · {t("declared_only")}</p>
          <div class="progress"><div class={`progress-fill ${s.threshold.level}`} style={{ width: `${Math.min(s.threshold.percent, 100)}%` }} /></div>
        </div>

        <h3>{t("lessons")}</h3>
        {s.clients.length ? (
          <table><tbody>
            <tr><th>{t("name")}</th><th class="number">{t("lesson_count")}</th><th class="number">{t("work_done")}</th><th class="number">{t("left_after")}</th></tr>
            {s.clients.map((row) => (
              <tr>
                <td><a href={`#/clients/${row.client.id}`}>{row.client.name}</a></td>
                <td class="number">{row.count}{row.unpaid ? <> <span class="warning">({row.unpaid} {t("without_package")})</span></> : null}</td>
                <td class="number">{money(row.amount)}</td>
                <td class="number">{row.left}</td>
              </tr>
            ))}
            <tr class="sum"><td>{t("total")}</td><td></td><td class="number">{money(s.earned.private)}</td><td></td></tr>
          </tbody></table>
        ) : <p class="muted">{t("no_rows")}</p>}

        <h3>{t("classes")}</h3>
        {s.groups.length ? (
          <table><tbody>
            <tr><th>{t("school")}</th><th>{t("group_name")}</th><th class="number">{t("students")}</th>
              <th class="number">{t("work_done")}</th><th class="number">{t("money_in")}</th>{!isYear && <th>{t("paid_question")}</th>}</tr>
            {s.groups.map((row) => (
              <tr>
                <td>{row.school.name}</td>
                <td>{row.label}</td>
                <td class="number">{row.students}</td>
                <td class="number">{money(row.earned)}</td>
                <td class="number">{money(row.received)}</td>
                {!isYear && <td>{row.paid && (row.paid.status === "unpaid"
                  ? <span class="chip warn">{row.paid.unpaid} {t("not_paid_short")} · {money(row.paid.unpaid_work)}</span>
                  : row.paid.status === "advance" ? <span class="chip ok">✓ {t("paid_in_advance")}</span>
                  : row.students ? <span class="chip ok">✓ {t("paid")}</span> : null)}</td>}
              </tr>
            ))}
            <tr class="sum"><td>{t("total")}</td><td></td><td></td><td class="number">{money(s.earned.classes)}</td>
              <td class="number">{money(s.moneyIn.classes)}</td>{!isYear && <td></td>}</tr>
          </tbody></table>
        ) : <p class="muted">{t("no_rows")}</p>}

        <h3>{t("owed_and_prepaid")}</h3>
        <div class="stats two">
          <div class={"stat " + (s.owed ? "warn" : "")}><small>{t("owed")}</small><strong>{money(s.owed)}</strong><small>{t("owed_hint")}</small></div>
          <div class="stat"><small>{t("paid_in_advance")}</small><strong>{money(s.prepaid)}</strong><small>{t("prepaid_end_hint")}</small></div>
        </div>
        {s.unpaid.length > 0 && (
          <details class="fold">
            <summary><span class="fold-title">{t("semesters_not_paid")}</span><span class="muted">{s.unpaid.length}</span></summary>
            <table><tbody>
              <tr><th>{t("student")}</th><th>{t("semester")}</th><th>{t("group_name")}</th><th class="number">{t("price")}</th></tr>
              {s.unpaid.map((r: Rec) => (
                <tr>
                  <td><a href={`#/classes?semester=${r.semester_id}`}>{r.student.name}</a>{r.start && <><br /><small class="muted">{day(r.start)}</small></>}</td>
                  <td>{r.semester.name}</td>
                  <td>{r.group.label}<br /><small class="muted">{r.group.school}</small></td>
                  <td class="number">{money(Number(r.price))}</td>
                </tr>
              ))}
            </tbody></table>
          </details>
        )}
      </section>

      {/* --- Part 2: overall --- */}
      <section class="card summary-part part-personal">
        <h2 class="card-title"><span class="part-tag">{t("part_personal_tag")}</span>{t("overall_part_hint")}</h2>
        <div class="stats four">
          <div class="stat highlight"><small>{t("estimated_income")}</small><strong>{money(s.estimated)}</strong>
            <small>{isYear ? `${money(s.average)} ${t("per_month_average")}` : t(s.twint.earned ? "estimated_income_twint_hint" : "estimated_income_hint")}</small></div>
          <div class="stat"><small>{t("all_money_in")}</small><strong>{money(calc.pyRound(s.moneyIn.total + s.salary + s.twint.received, 2))}</strong>
            <small>{t("from_business")} {money(s.moneyIn.total)} · {t("salary")} {money(s.salary)}{s.twint.received > 0 && ` · TWINT ${money(s.twint.received)}`}</small></div>
          <div class="stat"><small>{t("business_expenses")}</small><strong>{money(s.expenses.cost)}</strong></div>
          <div class="stat"><small>{t("after_expenses")}</small><strong>{money(s.afterExpenses)}</strong>
            <small>{t("after_expenses_hint")}</small></div>
        </div>
      </section>

      <Charts year={year} />
    </>
  );
}

/** The year's charts: work done (bars) against money in (line), and the declared running total against the limit. */
function Charts({ year }: { year: string }) {
  const { data, t, lang, month: monthName } = useApp();
  const stability = useRef<HTMLCanvasElement>(null);
  const limitChart = useRef<HTMLCanvasElement>(null);
  const all = data.readAll() as unknown as calc.CalcData;
  const c = yearCharts(all, year);
  const limit = Number(setting(all, "threshold", calc.THRESHOLD));
  const key = JSON.stringify([c, limit, lang]);

  useEffect(() => {
    const shekels = (value: number | string) => "₪" + Number(value).toLocaleString(lang === "fr" ? "fr-FR" : "en-US");
    const labels = c.months.map(monthName);
    const axis = { ticks: { callback: shekels }, beginAtZero: true };
    const charts = [
      new Chart(stability.current!, {
        data: { labels, datasets: [
          // the bars overlap: the back one is lessons + classes, the front one lessons, so the top part is the classes
          { type: "bar", label: t("lessons"), data: c.private, backgroundColor: "#60a5fa", grouped: false, order: 3 },
          { type: "bar", label: t("classes"), data: c.private.map((p, i) => p + c.classes[i]), backgroundColor: "#a78bfa", grouped: false, order: 4 },
          { type: "line", label: t("money_in"), data: c.moneyIn, borderColor: "#f59e0b", backgroundColor: "#f59e0b", tension: 0, order: 1 },
          { type: "line", label: t("average_earned"), data: Array(12).fill(c.average), borderColor: "#6b7280", borderDash: [6, 6], pointRadius: 0, order: 2 },
        ] },
        options: { maintainAspectRatio: false, scales: { y: axis }, plugins: { tooltip: { callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${shekels(ctx.datasetIndex === 1 ? c.classes[ctx.dataIndex] : Number(ctx.parsed.y))}` } } } },
      }),
      new Chart(limitChart.current!, {
        type: "line",
        data: { labels, datasets: [
          { label: t("declared"), data: c.declared, borderColor: "#2563eb", backgroundColor: "rgba(37, 99, 235, 0.12)", fill: true, tension: 0 },
          { label: t("threshold_title"), data: Array(12).fill(limit), borderColor: "#ef4444", borderDash: [8, 4], pointRadius: 0 },
        ] },
        options: { maintainAspectRatio: false, scales: { y: axis } },
      }),
    ];
    return () => charts.forEach((chart) => chart.destroy());
  }, [key]);

  return (
    <>
      <section class="panel">
        <h2>{t("stability_chart")} {year}</h2>
        <p class="hint-inline">{t("stability_hint")}</p>
        <div class="chart"><canvas ref={stability} /></div>
      </section>
      <section class="panel">
        <h2>{t("threshold_chart")} {year}</h2>
        <p class="hint-inline">{t("threshold_declared_hint")}</p>
        <div class="chart"><canvas ref={limitChart} /></div>
      </section>
    </>
  );
}
