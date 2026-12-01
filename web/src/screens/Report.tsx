// The accountant report screen, as templates/report.html: a period (month, quarter or year), the
// declared payments by method × receipt status, the list, and an Excel file to send.
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import type { CalcData } from "../calc";
import { RECEIPTS, today } from "../common";
import { buildReport, downloadExcel, KINDS, readPeriod } from "../report";

/** 2026 (the first year) up to this year, plus the year shown. */
function years(shown: number): number[] {
  const now = Number(today().slice(0, 4));
  const list = Array.from({ length: Math.max(1, now - 2025) }, (_, i) => 2026 + i);
  return [...new Set([...list, shown])].sort();
}

export function Report({ query }: { query: URLSearchParams }) {
  const { data, t, money, month, day } = useApp();
  const [busy, setBusy] = useState(false);
  const period = readPeriod(query, today());
  const report = buildReport(data.readAll() as unknown as CalcData, period.months);
  const go = (changes: Record<string, string | number>) => {
    const next = { kind: period.kind, year: period.year, number: period.number, ...changes };
    location.hash = `#/report?kind=${next.kind}&year=${next.year}&number=${next.number}`;
  };

  async function exportExcel() {
    setBusy(true);
    try {
      await downloadExcel(report, t, period.label);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{t("accountant_report")}</h1>
      <div class="row-form">
        <label>{t("period")}
          <select value={period.kind} onChange={(e) => go({ kind: e.currentTarget.value, number: "" })}>
            {KINDS.map((k) => <option value={k}>{t("period_" + k)}</option>)}
          </select>
        </label>
        {period.kind === "month" && (
          <label>{t("month")}
            <select value={String(period.number)} onChange={(e) => go({ number: e.currentTarget.value })}>
              {Array.from({ length: 12 }, (_, i) => <option value={String(i + 1)}>{month(`${period.year}-${String(i + 1).padStart(2, "0")}`)}</option>)}
            </select>
          </label>
        )}
        {period.kind === "quarter" && (
          <label>{t("quarter")}
            <select value={String(period.number)} onChange={(e) => go({ number: e.currentTarget.value })}>
              {[1, 2, 3, 4].map((n) => <option value={String(n)}>{t("quarter_short")}{n}</option>)}
            </select>
          </label>
        )}
        <label>{t("year")}
          <select value={String(period.year)} onChange={(e) => go({ year: e.currentTarget.value })}>
            {years(period.year).map((y) => <option value={String(y)}>{y}</option>)}
          </select>
        </label>
      </div>

      <p><strong>{month(period.months[0])}{period.months.length > 1 && ` – ${month(period.months[period.months.length - 1])}`}</strong></p>
      <p class="hint">{t("report_declared_hint")}</p>

      <table>
        <tbody>
          <tr><th>{t("method")}</th>{RECEIPTS.map((r) => <th class="number">{t("receipt_" + r)}</th>)}<th class="number">{t("total")}</th></tr>
          {report.table.rows.map((row) => (
            <tr>
              <td>{t("method_" + row.method)}</td>
              {row.cells.map((cell) => <td class="number">{money(cell)}</td>)}
              <td class="number"><strong>{money(row.total)}</strong></td>
            </tr>
          ))}
          <tr class="sum"><td>{t("total")}</td>{report.table.columns.map((c) => <td class="number">{money(c)}</td>)}
            <td class="number">{money(report.table.total)}</td></tr>
        </tbody>
      </table>

      {report.leftOut.count > 0 && (
        <p class="notice">{t("report_left_out")}: <strong>{report.leftOut.count}</strong> · {money(report.leftOut.total)}.{" "}
          <span class="muted">{t("report_left_out_hint")}</span></p>
      )}

      <p class="export"><button class="btn primary" onClick={exportExcel} disabled={busy}>{t("export_excel")}</button></p>

      <h2>{t("payments")} ({report.payments.length})</h2>
      {report.payments.length ? (
        <table>
          <tbody>
            <tr><th>{t("date")}</th><th>{t("payer")}</th><th>{t("source")}</th><th class="number">{t("amount")}</th>
              <th>{t("method")}</th><th>{t("receipt")}</th><th>{t("receipt_no")}</th></tr>
            {report.payments.map((p) => (
              <tr>
                <td>{day(p.date)}</td>
                <td><a href={p.link}>{p.payer}</a></td>
                <td>{t(p.source === "private" ? "lessons" : "classes")}</td>
                <td class="number">{money(p.amount)}</td>
                <td>{t("method_" + p.method)}</td>
                <td>{t("receipt_" + p.receipt)}</td>
                <td>{p.receipt_no ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p>{t("no_rows")}</p>}
    </>
  );
}
