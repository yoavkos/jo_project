// Read and check form fields — a port of forms.py. Each function returns a clean value or throws a
// FormError whose key is the translation key of the message.
export class FormError extends Error {
  constructor(public key: string) {
    super(key);
  }
}

export type Fields = Record<string, string | undefined>;

/** The fields of a submitted form, by name. */
export function fieldsOf(form: HTMLFormElement): Fields {
  const fields: Fields = {};
  new FormData(form).forEach((value, name) => (fields[name] = String(value)));
  return fields;
}

/** Trimmed text, or null when empty (an error when required). */
export function text(form: Fields, name: string, required = false, error = "error_name"): string | null {
  const value = (form[name] ?? "").trim();
  if (required && !value) throw new FormError(error);
  return value || null;
}

/** A "YYYY-MM" month. */
export function month(form: Fields, name = "month"): string {
  const value = form[name] ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new FormError("error_month");
  return value;
}

/** A real "YYYY-MM-DD" date (no 30 February). */
export function date(form: Fields, name = "date"): string {
  const value = form[name] ?? "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new FormError("error_date");
  const [year, monthNumber, day] = match.slice(1).map(Number);
  const real = new Date(Date.UTC(year, monthNumber - 1, day));
  if (real.getUTCFullYear() !== year || real.getUTCMonth() !== monthNumber - 1 || real.getUTCDate() !== day) {
    throw new FormError("error_date");
  }
  return value;
}

export const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
export const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

/** An "HH:MM" time from two drop-downs: <name>_h (00-23) and <name>_m (00-55, every 5 minutes). */
export function time(form: Fields, name = "time"): string {
  const hour = form[`${name}_h`] ?? "";
  const minute = form[`${name}_m`] ?? "";
  if (!HOURS.includes(hour) || !MINUTES.includes(minute)) throw new FormError("error_time");
  return `${hour}:${minute}`;
}

/** A positive shekel amount (whole numbers stay whole, otherwise 2 decimals). whole: only whole shekels. */
export function amount(form: Fields, name: string, whole = false): number {
  const raw = (form[name] ?? "").trim();
  const value = raw === "" ? NaN : Number(raw);
  if (!Number.isFinite(value) || value <= 0) throw new FormError("error_amount");
  if (whole && !Number.isInteger(value)) throw new FormError("error_whole_amount");
  return Number.isInteger(value) ? value : Math.round(value * 100) / 100;
}

/** A whole number of lessons; an empty field is 0 when zero is allowed. */
export function count(form: Fields, name: string, allowZero = false): number {
  const value = (form[name] ?? "").trim();
  if (!value && allowZero) return 0;
  if (!/^\d+$/.test(value) || (Number(value) === 0 && !allowZero)) throw new FormError("error_count");
  return Number(value);
}

/** One of the allowed options. */
export function choice(form: Fields, name: string, options: string[], error = "error_choice"): string {
  const value = form[name] ?? "";
  if (!options.includes(value)) throw new FormError(error);
  return value;
}

/** An email address (something@something.something), or null when empty. */
export function email(form: Fields, name = "email"): string | null {
  const value = (form[name] ?? "").trim();
  if (value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) throw new FormError("error_email");
  return value || null;
}
