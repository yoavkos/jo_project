// Form fields that work the same on the Mac and the iPhone.
import flatpickr from "flatpickr";
import { French } from "flatpickr/dist/l10n/fr.js";
import { useEffect, useRef, useState } from "preact/hooks";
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

/** A date: a calendar showing 31/12/2027 on the computer (the phone's own date wheel on the iPhone),
 *  sent as "2027-12-31" — as data-date in the Python app. */
export function DateField({ name = "date", value, required = false, onChange, min, max }:
  { name?: string; value?: string | null; required?: boolean; onChange?: (date: string) => void; min?: string; max?: string }) {
  const { lang } = useApp();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const picker = flatpickr(input.current!, {
      dateFormat: "Y-m-d", altInput: true, altFormat: "d/m/Y", allowInput: true,
      static: Boolean(input.current!.closest("dialog")), // stay inside a pop-up, not behind it
      locale: lang === "fr" ? French : "default",
      minDate: min, maxDate: max, // a class start date stays inside its semester
      onChange: (_, text) => onChange?.(text),
    });
    return () => picker.destroy();
  }, [lang]);
  return <input ref={input} type="text" name={name} defaultValue={value ?? ""} required={required} />;
}

/** A 24-hour time as two drop-downs: hours 00–23 and minutes every 5 — sends <name>_h and <name>_m.
 *  Controlled: the group form sets the end to start + 45 minutes. */
export function TimeSelect({ name, value, onChange }: { name: string; value: string; onChange: (time: string) => void }) {
  const [hour = "", minute = ""] = value ? value.split(":") : [];
  const rounded = minute ? String(Math.floor(Number(minute) / 5) * 5).padStart(2, "0") : "";
  const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
  const minutes = Array.from({ length: 12 }, (_, m) => String(m * 5).padStart(2, "0"));
  return (
    <span class="time-pick">
      <select name={`${name}_h`} required aria-label="hour" value={hour} onChange={(e) => onChange(`${e.currentTarget.value}:${rounded}`)}>
        <option value=""></option>
        {hours.map((h) => <option value={h}>{h}</option>)}
      </select>
      <span>:</span>
      <select name={`${name}_m`} required aria-label="minutes" value={rounded} onChange={(e) => onChange(`${hour}:${e.currentTarget.value}`)}>
        <option value=""></option>
        {minutes.map((m) => <option value={m}>{m}</option>)}
      </select>
    </span>
  );
}
