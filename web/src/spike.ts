// Phase 0 spike: prove that sign-in, creating the sheet, writing and reading work — on the Mac and as an
// iPhone home-screen app — before rewriting the whole app. Replaced by the real app in phase 1.
import { finishSignIn, signIn, signOut, token, tokenMinutesLeft } from "./auth";
import { CLIENT_ID, SPIKE_SHEET_TITLE } from "./config";
import { SignedOut, appendRow, findOrCreateSheet, readRows } from "./google";

const app = document.querySelector<HTMLDivElement>("#app")!;
const standalone = (navigator as any).standalone === true || matchMedia("(display-mode: standalone)").matches;

function device(): string {
  const agent = navigator.userAgent;
  const kind = /iPhone/.test(agent) ? "iPhone" : /Mac/.test(agent) ? "Mac" : /Windows/.test(agent) ? "Windows" : "other";
  return kind + (standalone ? " (home-screen app)" : " (browser)");
}

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

function render(body: string): void {
  app.innerHTML = `<h1>Income Tracker — connection test</h1>
    <p class="muted">This device: <strong>${device()}</strong></p>${body}`;
}

async function showSheet(): Promise<void> {
  render(`<p>Connecting to Google Drive…</p>`);
  try {
    const sheet = await findOrCreateSheet(SPIKE_SHEET_TITLE);
    const rows = await readRows(sheet.id);
    render(`
      <p class="ok">✓ Signed in. Token valid for ${tokenMinutesLeft()} more minutes.</p>
      <p>${sheet.created ? "Created" : "Found"} the sheet <a href="${sheet.url}" target="_blank">${SPIKE_SHEET_TITLE}</a>.</p>
      <form id="add"><input name="text" placeholder="Write something" required><button>Add a row</button></form>
      <table>${rows.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${escape(c)}</td>` : `<th>${escape(c)}</th>`)).join("")}</tr>`).join("")}</table>
      <p><button id="reload" class="link">Reload</button> · <button id="out" class="link">Sign out</button></p>`);
    document.querySelector<HTMLFormElement>("#add")!.onsubmit = async (event) => {
      event.preventDefault();
      const text = new FormData(event.target as HTMLFormElement).get("text") as string;
      await appendRow(sheet.id, [new Date().toLocaleString("en-GB"), device(), text]);
      showSheet();
    };
    document.querySelector<HTMLButtonElement>("#reload")!.onclick = () => showSheet();
    document.querySelector<HTMLButtonElement>("#out")!.onclick = () => { signOut(); start(); };
  } catch (error) {
    if (error instanceof SignedOut) return start();
    render(`<p class="error">Something failed: ${escape(String(error))}</p><p><button id="retry">Try again</button></p>`);
    document.querySelector<HTMLButtonElement>("#retry")!.onclick = () => showSheet();
  }
}

function start(problem: string | null = null): void {
  if (!CLIENT_ID) {
    render(`<p class="error">No Google client ID yet — see GOOGLE_SETUP.md.</p>`);
    return;
  }
  if (token()) {
    showSheet();
    return;
  }
  render(`${problem ? `<p class="error">Google answered: ${escape(problem)}</p>` : ""}
    <p>Sign in with Google. The app will only see the files it creates.</p>
    <p><button id="in">Sign in with Google</button></p>`);
  document.querySelector<HTMLButtonElement>("#in")!.onclick = () => signIn();
}

start(finishSignIn());
