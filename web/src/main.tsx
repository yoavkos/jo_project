// The web app's entry point. For now: the sidebar of the Python app, a working EN/FR switch, and a
// "coming soon" page for every section. Screens, data and sign-in come in the next tasks.
import "flatpickr/dist/flatpickr.min.css";
import "../../static/style.css";
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { type Lang, translate } from "./i18n";
import { Icon, type IconName } from "./ui/Icon";
import { Logo } from "./ui/Logo";

// link, text key, icon — the same order as the Python app's sidebar
const SECTIONS: [string, string, IconName][] = [
  ["/", "dashboard", "home"],
  ["/lessons", "lessons", "lesson"],
  ["/classes", "classes", "classes"],
  ["/salary", "salary", "salary"],
  ["/expenses", "expenses", "expense"],
  ["/summary", "summaries", "chart"],
  ["/report", "accountant_report", "report"],
];

function savedLang(): Lang {
  try {
    return localStorage.getItem("lang") === "fr" ? "fr" : "en";
  } catch {
    return "en";
  }
}

/** The page shown is the part of the address after "#" ("#/lessons"), so it works on any static host. */
function currentPath(): string {
  return location.hash.slice(1) || "/";
}

function App() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const [path, setPath] = useState(currentPath);
  const t = (key: string) => translate(lang, key);

  useEffect(() => {
    const follow = () => setPath(currentPath());
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  function choose(next: Lang) {
    setLang(next);
    try {
      localStorage.setItem("lang", next);
    } catch {
      // private mode: the choice lasts until the page closes
    }
  }

  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const section = SECTIONS.find(([href]) => isActive(href)) ?? SECTIONS[0];
  document.documentElement.lang = lang;
  document.title = t("app_name");

  return (
    <>
      <aside class="sidebar">
        <a href="#/" class="brand"><Logo size={96} /><span>{t("app_name")}</span></a>
        <nav class="nav">
          {SECTIONS.map(([href, key, icon]) => (
            <a href={"#" + href} class={isActive(href) ? "active" : ""}><Icon name={icon} /><span>{t(key)}</span></a>
          ))}
        </nav>
        <div class="sidebar-bottom">
          <a href="#/settings" class={"nav-link " + (path.startsWith("/settings") ? "active" : "")}>
            <Icon name="settings" /><span>{t("settings")}</span>
          </a>
          <div class="language">
            {(["en", "fr"] as Lang[]).map((code) => (
              <a href={location.hash || "#/"} class={lang === code ? "current" : ""}
                 onClick={(event) => { event.preventDefault(); choose(code); }}>{code.toUpperCase()}</a>
            ))}
          </div>
        </div>
      </aside>
      <div class="page">
        <main>
          <h1>{t(path.startsWith("/settings") ? "settings" : section[1])}</h1>
          <div class="empty"><p>{t("coming_soon")}</p></div>
        </main>
      </div>
    </>
  );
}

render(<App />, document.getElementById("app")!);
