// The phone's "More" page: the screens that don't fit in the bottom bar, and the language.
import type { Lang } from "../i18n";
import { memoryMode } from "../session";
import { Icon, type IconName } from "../ui/Icon";
import { Logo } from "../ui/Logo";
import { useApp } from "./context";

const ITEMS: [string, string, IconName][] = [
  ["/salary", "salary", "salary"],
  ["/expenses", "expenses", "expense"],
  ["/clients", "client_database", "lesson"],
  ["/receipts", "payments_waiting_receipt_title", "report"],
  ["/report", "accountant_report", "report"],
  ["/settings", "settings", "settings"],
];

export function More() {
  const { t, lang, setLang } = useApp();
  return (
    <>
      <div class="more-brand"><Logo size={72} /><strong>{t("app_name")}</strong>
        {memoryMode() && <span class="chip warn">{t("test_mode")}</span>}</div>
      <nav class="more-list">
        {ITEMS.map(([href, key, icon]) => <a href={"#" + href}><Icon name={icon} /><span>{t(key)}</span><span class="more-arrow">›</span></a>)}
      </nav>
      <div class="language">
        {(["en", "fr"] as Lang[]).map((code) => (
          <a href="#/more" class={lang === code ? "current" : ""} onClick={(e) => { e.preventDefault(); setLang(code); }}>
            {code === "en" ? "English" : "Français"}</a>
        ))}
      </div>
    </>
  );
}
