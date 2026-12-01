// What every screen needs: the data, the language and its formatters, and a way to redraw after a change.
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import { type Lang, formatDate, formatMoney, formatMonth, formatPercent, translate } from "../i18n";
import type { Data } from "../storage/data";

export type App = {
  data: Data;
  sheetUrl: string | null;
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Redraw the screens after the data changed. */
  changed: () => void;
  signOut: () => void;
  /** After a failed save: renew the sign-in or reload as needed, and return the text key to show. */
  failed: (error: unknown) => string;
};

export const AppContext = createContext<App | null>(null);

export function useApp() {
  const app = useContext(AppContext)!;
  const { lang } = app;
  return {
    ...app,
    t: (key: string) => translate(lang, key),
    money: (amount: number) => formatMoney(lang, amount),
    month: (value: string) => formatMonth(lang, value),
    day: (value: string) => formatDate(lang, value),
    percent: (value: number) => formatPercent(lang, value),
  };
}
