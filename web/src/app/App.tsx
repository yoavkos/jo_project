// The app: sign in → load the sheet → the sidebar and the chosen screen. Screens get the data and the
// language through AppContext. Data is read again whenever the app comes back to the front, so what
// was entered on the other device shows up.
import { useEffect, useRef, useState } from "preact/hooks";
import { signOut as dropToken } from "../auth";
import { SignedOut } from "../google";
import { type Lang, translate } from "../i18n";
import { type Connection, QUIET_ERRORS, connect, forgetSignIn, hasToken, memoryMode, renewSilently } from "../session";
import { ChangedElsewhere } from "../storage/sheets";
import { Icon, type IconName } from "../ui/Icon";
import type { CalcData } from "../calc";
import { waiting } from "../registrations";
import { Registrations } from "../screens/Registrations";
import { labelTables } from "../ui/cards";
import { Logo } from "../ui/Logo";
import { type App as AppValue, AppContext } from "./context";
import { Dashboard } from "../screens/Dashboard";
import { Groups, Schools, Students } from "../screens/ClassesData";
import { ClassesManage } from "../screens/ClassesManage";
import { Expenses } from "../screens/Expenses";
import { Report } from "../screens/Report";
import { Summaries } from "../screens/Summaries";
import { Client, Clients, Lessons, Packages, Receipts } from "../screens/Private";
import { Salary } from "../screens/Salary";
import { More } from "./More";
import { Settings } from "./Settings";
import { Message, SignIn } from "./SignIn";

// link, text key, icon — the same order as the Python app's sidebar
const SECTIONS: [string, string, IconName][] = [
  ["/", "dashboard", "home"],
  ["/lessons", "lessons", "lesson"],
  ["/classes", "classes", "classes"],
  ["/registrations", "registrations", "inbox"],
  ["/salary", "salary", "salary"],
  ["/expenses", "expenses", "expense"],
  ["/summary", "summaries", "chart"],
  ["/report", "accountant_report", "report"],
];
const RELOAD_AFTER_MS = 20_000;
// the phone's bottom bar: the four most used screens, and "More" for the rest
const TABBAR: [string, string, IconName][] = [
  ["/", "dashboard", "home"],
  ["/lessons", "lessons_tab", "lesson"],
  ["/classes", "classes", "classes"],
  ["/summary", "summaries", "chart"],
  ["/more", "more", "more"],
];
const UNDER_MORE = ["/more", "/salary", "/expenses", "/report", "/settings", "/registrations"];

type State = { step: "signin" | "loading" | "failed" } | { step: "ready"; connection: Connection };

function savedLang(): Lang {
  try {
    return localStorage.getItem("lang") === "fr" ? "fr" : "en";
  } catch {
    return "en";
  }
}

function currentPath(): string {
  return location.hash.slice(1) || "/";
}

/** The screen for an address; screens not built yet say so. */
function Screen({ path, title, soon }: { path: string; title: string; soon: string }) {
  const [page, search = ""] = path.split("?");
  const query = new URLSearchParams(search);
  if (page === "/") return <Dashboard />;
  if (page.startsWith("/settings")) return <Settings />;
  if (page === "/more") return <More />;
  if (page === "/registrations") return <Registrations />;
  if (page === "/expenses") return <Expenses query={query} />;
  if (page === "/lessons") return <Lessons query={query} />;
  if (page === "/lessons/packages") return <Packages />;
  if (page === "/clients") return <Clients />;
  const client = /^\/clients\/(\d+)$/.exec(page);
  if (client) return <Client id={Number(client[1])} key={page} />;
  if (page === "/receipts") return <Receipts />;
  if (page === "/classes/schools") return <Schools />;
  if (page === "/classes/groups") return <Groups />;
  if (page === "/classes/students") return <Students />;
  if (page === "/classes") return <ClassesManage query={query} />;
  if (page === "/summary") return <Summaries query={query} />;
  if (page === "/report") return <Report query={query} />;
  const salary = /^\/salary(?:\/(\d+))?$/.exec(page);
  if (salary) return <Salary id={salary[1] ? Number(salary[1]) : undefined} key={page} />;
  return <><h1>{title}</h1><div class="empty"><p>{soon}</p></div></>;
}

export function App({ signInError }: { signInError: string | null }) {
  const [lang, setLangState] = useState<Lang>(savedLang);
  const [state, setState] = useState<State>({ step: "loading" });
  const [path, setPath] = useState(currentPath);
  const [, setVersion] = useState(0);
  const loadedAt = useRef(0);
  const mainRef = useRef<HTMLElement>(null);
  const t = (key: string) => translate(lang, key);
  const problem = signInError && !QUIET_ERRORS.includes(signInError) ? signInError : null;

  function setLang(next: Lang) {
    setLangState(next);
    try {
      localStorage.setItem("lang", next);
    } catch {
      // private mode: the choice lasts until the page closes
    }
  }

  async function start() {
    if (!memoryMode() && !hasToken()) {
      if (!renewSilently(signInError)) setState({ step: "signin" });
      return; // renewing goes to Google and comes back to this page
    }
    setState({ step: "loading" });
    try {
      const connection = await connect();
      loadedAt.current = Date.now();
      const stored = connection.data.getSetting("language");
      if (stored === "en" || stored === "fr") setLang(stored);
      setState({ step: "ready", connection });
    } catch (error) {
      if (error instanceof SignedOut) start();
      else setState({ step: "failed" });
    }
  }

  useEffect(() => {
    start();
    const follow = () => setPath(currentPath());
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  // phone: tables become cards, with each cell's column name
  useEffect(() => (mainRef.current ? labelTables(mainRef.current) : undefined), [state.step]);

  // while a save is on its way to Google, buttons do nothing: a second click would save a second copy
  useEffect(() => {
    if (state.step !== "ready") return;
    const body = document.body.classList;
    state.connection.data.onSaving = (saving) => body.toggle("saving", saving);
    const ignore = (event: Event) => {
      if (!body.contains("saving") || (event.type === "click" && !(event.target as Element).closest("button"))) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("click", ignore, true);
    document.addEventListener("submit", ignore, true);
    return () => {
      document.removeEventListener("click", ignore, true);
      document.removeEventListener("submit", ignore, true);
    };
  }, [state]);

  // back to the front after a while: read the sheet again
  useEffect(() => {
    if (state.step !== "ready") return;
    const { data } = state.connection;
    const refresh = async () => {
      if (document.visibilityState !== "visible" || Date.now() - loadedAt.current < RELOAD_AFTER_MS) return;
      try {
        await data.load();
        loadedAt.current = Date.now();
        setVersion((v) => v + 1);
      } catch (error) {
        if (error instanceof SignedOut) start();
      }
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [state]);

  if (state.step !== "ready") {
    if (state.step === "signin") return <SignIn lang={lang} setLang={setLang} problem={problem} />;
    if (state.step === "failed") return <Message text={t("connect_failed")} action={t("try_again")} onAction={start} />;
    return <Message text={t("loading")} />;
  }

  const { data } = state.connection;
  const app: AppValue = {
    ...state.connection,
    lang,
    setLang: (next) => {
      setLang(next);
      data.setSetting("language", next).catch(() => undefined); // only a preference: a failed save is fine
    },
    changed: () => setVersion((v) => v + 1),
    signOut: () => {
      dropToken();
      forgetSignIn();
      setState({ step: "signin" });
    },
    failed: (error) => {
      if (error instanceof SignedOut) {
        start();
        return "loading";
      }
      if (error instanceof ChangedElsewhere) {
        data.load().then(() => setVersion((v) => v + 1));
        return "changed_elsewhere";
      }
      return "connect_failed";
    },
  };

  const newRegistrations = waiting(data.readAll() as unknown as CalcData).length;
  const isActive = (href: string) => (href === "/" ? ["/", "/receipts"].includes(path.split("?")[0])
    : path.startsWith(href) || (href === "/lessons" && path.startsWith("/clients")));
  const section = SECTIONS.find(([href]) => isActive(href)) ?? SECTIONS[0];
  document.documentElement.lang = lang;
  document.title = t("app_name");

  return (
    <AppContext.Provider value={app}>
      <aside class="sidebar">
        <a href="#/" class="brand"><Logo size={96} /><span>{t("app_name")}</span></a>
        {memoryMode() && <span class="chip warn test-mode">{t("test_mode")}</span>}
        <nav class="nav">
          {SECTIONS.map(([href, key, icon]) => (
            <a href={"#" + href} class={isActive(href) ? "active" : ""}><Icon name={icon} /><span class="nav-name">{t(key)}</span>
              {href === "/registrations" && newRegistrations > 0 && <span class="nav-count">{newRegistrations}</span>}</a>
          ))}
        </nav>
        <div class="sidebar-bottom">
          <a href="#/settings" class={"nav-link " + (path.startsWith("/settings") ? "active" : "")}>
            <Icon name="settings" /><span class="nav-name">{t("settings")}</span>
          </a>
          <div class="language">
            {(["en", "fr"] as Lang[]).map((code) => (
              <a href={location.hash || "#/"} class={lang === code ? "current" : ""}
                 onClick={(event) => { event.preventDefault(); app.setLang(code); }}>{code.toUpperCase()}</a>
            ))}
          </div>
        </div>
      </aside>
      <div class="page">
        <main ref={mainRef}>
          <Screen path={path} title={t(section[1])} soon={t("coming_soon")} />
        </main>
      </div>
      <nav class="tabbar">
        {TABBAR.map(([href, key, icon]) => {
          const active = href === "/more" ? UNDER_MORE.some((p) => path.startsWith(p)) : isActive(href);
          return <a href={"#" + href} class={active ? "active" : ""}><Icon name={icon} size={22} /><span class="nav-name">{t(key)}</span>
            {href === "/more" && newRegistrations > 0 && <span class="nav-count">{newRegistrations}</span>}</a>;
        })}
      </nav>
    </AppContext.Provider>
  );
}
