// Form fields that work the same on the Mac and the iPhone.
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import { thisMonth } from "../common";
import { monthNames } from "../i18n";

/** A month as two drop-downs (month, year) — Safari has no month picker — sent as one "YYYY-MM" field. */
export function MonthField({ name = "month", value }: { name?: string; value?: string | null }) {
  const { lang } = useApp();
  const start = value || thisMonth();
  const [year, setYear] = useState(start.slice(0, 4));
  const [number, setNumber] = useState(start.slice(5, 7));
  const current = Number(thisMonth().slice(0, 4));
  const years = Array.from(new Set([2026, ...Array.from({ length: current - 2025 }, (_, i) => 2026 + i), current + 1, Number(year)]))
    .sort();
  return (
    <span class="month-pick">
      <select aria-label="month" value={number} onChange={(e) => setNumber(e.currentTarget.value)}>
        {monthNames(lang).map((label, i) => {
          const code = String(i + 1).padStart(2, "0");
          return <option value={code}>{label}</option>;
        })}
      </select>
      <select aria-label="year" value={year} onChange={(e) => setYear(e.currentTarget.value)}>
        {years.map((y) => <option value={String(y)}>{y}</option>)}
      </select>
      <input type="hidden" name={name} value={`${year}-${number}`} />
    </span>
  );
}
