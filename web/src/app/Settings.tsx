// Settings: the yearly threshold, whether cash counts toward it, the language — as in the Python app —
// plus where the data is kept and signing out.
import { useState } from "preact/hooks";
import { THRESHOLD } from "../calc";
import { resetTestData } from "../session";
import type { Lang } from "../i18n";
import { useApp } from "./context";

export function Settings() {
  const { data, sheetUrl, t, lang, setLang, changed, signOut, failed } = useApp();
  const [threshold, setThreshold] = useState(String(data.getSetting("threshold", THRESHOLD)));
  const [includeCash, setIncludeCash] = useState(Boolean(data.getSetting("include_cash", false)));
  const [language, setLanguage] = useState<Lang>(lang);
  const [message, setMessage] = useState<{ ok: boolean; key: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(event: Event) {
    event.preventDefault();
    const amount = Number(threshold);
    if (!threshold.trim() || !Number.isFinite(amount) || amount <= 0) {
      setMessage({ ok: false, key: "error_amount" });
      return;
    }
    setSaving(true);
    try {
      await data.batch((b) => {
        b.setSetting("threshold", Number.isInteger(amount) ? amount : Math.round(amount * 100) / 100);
        b.setSetting("include_cash", includeCash);
        b.setSetting("language", language);
      });
      setLang(language);
      changed();
      setMessage({ ok: true, key: "saved" });
    } catch (problem) {
      setMessage({ ok: false, key: failed(problem) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <h1>{t("settings")}</h1>
      {message && <p class={message.ok ? "success" : "error"}>{t(message.key)}</p>}
      <form class="settings-form" onSubmit={save}>
        <label>{t("threshold_amount")} ₪
          <input type="number" min="1" step="1" required value={threshold} onInput={(e) => setThreshold(e.currentTarget.value)} />
        </label>
        <label class="checkbox">
          <input type="checkbox" checked={includeCash} onChange={(e) => setIncludeCash(e.currentTarget.checked)} />
          {t("include_cash")}
        </label>
        <p class="hint">{t("include_cash_hint")}</p>
        <label>{t("language")}
          <select value={language} onChange={(e) => setLanguage(e.currentTarget.value as Lang)}>
            <option value="en">English</option>
            <option value="fr">Français</option>
          </select>
        </label>
        <p><button class="btn primary" disabled={saving}>{t("save")}</button></p>
      </form>
      {sheetUrl
        ? <p class="hint">{t("google_sheet_note")} <a href={sheetUrl} target="_blank">{t("open_sheet")}</a></p>
        : <p class="hint">{t("memory_mode")} <button class="link" onClick={resetTestData}>{t("reset_test_data")}</button></p>}
      <p><button class="link" onClick={signOut}>{t("sign_out")}</button></p>
    </>
  );
}
