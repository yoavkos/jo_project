// The first screen: the logo, one button to sign in with Google, and what the app can see.
import { signIn } from "../auth";
import { type Lang, translate } from "../i18n";
import { Logo } from "../ui/Logo";

export function SignIn({ lang, setLang, problem }: { lang: Lang; setLang: (lang: Lang) => void; problem: string | null }) {
  const t = (key: string) => translate(lang, key);
  return (
    <div class="signin">
      <div class="signin-card">
        <Logo size={140} />
        <h1>{t("app_name")}</h1>
        <p>{t("sign_in_intro")}</p>
        {problem && <p class="error">{t("sign_in_failed")} {problem}</p>}
        <button class="btn primary" onClick={() => signIn()}>{t("sign_in_button")}</button>
        <p class="hint">{t("sign_in_note")} <a href="privacy.html" target="_blank">{t("privacy_policy")}</a></p>
        <div class="language">
          {(["en", "fr"] as Lang[]).map((code) => (
            <a href="#" class={lang === code ? "current" : ""} onClick={(e) => { e.preventDefault(); setLang(code); }}>
              {code.toUpperCase()}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A full-page message: loading, or a problem with a button to try again. */
export function Message({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <div class="signin">
      <div class="signin-card">
        <Logo size={96} />
        <p>{text}</p>
        {action && <button class="btn primary" onClick={onAction}>{action}</button>}
      </div>
    </div>
  );
}
