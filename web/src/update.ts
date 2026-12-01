// New versions arrive by themselves. GitHub Pages lets phones keep the start page for up to 10
// minutes, so a home-screen app can open an old version. On start, and each time the app comes back
// to the front, ask the server for the start page (skipping the phone's copy, and refreshing it):
// if it names a different app file than the one running, reload — the fresh page is then used.
const CHECK_EVERY_MS = 60_000;
let lastCheck = 0;

function runningScript(): string | null {
  const script = [...document.scripts].find((s) => /assets\/index-[^/]+\.js$/.test(s.src));
  return script ? new URL(script.src).pathname.split("/").pop()! : null;
}

async function check(): Promise<void> {
  const running = runningScript();
  if (!running || Date.now() - lastCheck < CHECK_EVERY_MS) return; // development has no built file
  lastCheck = Date.now();
  try {
    const page = await (await fetch("./", { cache: "reload" })).text();
    const latest = /assets\/(index-[^"']+\.js)/.exec(page)?.[1];
    if (latest && latest !== running) location.reload();
  } catch {
    // offline: try again next time
  }
}

export function keepUpToDate(): void {
  check();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
}
