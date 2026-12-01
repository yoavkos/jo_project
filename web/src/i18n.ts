// Translations and number/month formatting for English and French — a port of i18n.py.
// The texts are the same files the Python app uses (translations/en.json, fr.json).
import en from "../../translations/en.json";
import fr from "../../translations/fr.json";

export type Lang = "en" | "fr";
export const LANGS: Lang[] = ["en", "fr"];

const TEXTS: Record<Lang, Record<string, string>> = { en, fr };
const MONTHS: Record<Lang, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  fr: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
};

/** The short month names, January first. */
export function monthNames(lang: Lang): string[] {
  return MONTHS[lang];
}

/** The text for key in the given language (the key itself when missing, so a gap shows instead of breaking). */
export function translate(lang: Lang, key: string): string {
  return TEXTS[lang][key] ?? key;
}

/** Group the digits by thousands: "1234567.50" -> "1,234,567.50". */
function withThousands(fixed: string): string {
  const [whole, decimals] = fixed.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + decimals;
}

/** A shekel amount: EN ₪1,234.50, FR 1 234,50 ₪ (no decimals when whole). */
export function formatMoney(lang: Lang, amount: number): string {
  let text = withThousands(amount.toFixed(2));
  if (text.endsWith(".00")) text = text.slice(0, -3);
  if (lang === "en") return `₪${text}`;
  return `${text.replace(/,/g, " ").replace(".", ",")} ₪`;
}

/** A percentage: EN 80.8%, FR 80,8 % (no decimal when whole). */
export function formatPercent(lang: Lang, value: number): string {
  let text = value.toFixed(1);
  if (text.endsWith(".0")) text = text.slice(0, -2);
  return lang === "en" ? `${text}%` : `${text.replace(".", ",")} %`;
}

/** "2026-11" -> "Nov 2026" (EN) or "nov. 2026" (FR). */
export function formatMonth(lang: Lang, month: string): string {
  const [year, number] = month.split("-");
  return `${MONTHS[lang][Number(number) - 1]} ${year}`;
}

/** "2026-11-03" -> "3 Nov 2026" (EN) or "3 nov. 2026" (FR). */
export function formatDate(lang: Lang, date: string): string {
  return `${Number(date.slice(8, 10))} ${formatMonth(lang, date.slice(0, 7))}`;
}
