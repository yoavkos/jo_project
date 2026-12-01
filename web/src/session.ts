// Getting to the data: sign in with Google (or renew the sign-in silently), find or create the sheet,
// and load it. In development, "?store=memory" uses a store kept in this browser instead of Google.
import { signIn, token } from "./auth";
import { google } from "./google";
import { Data } from "./storage/data";
import { MemoryStore } from "./storage/memory";
import type { DB } from "./storage/schema";
import { SheetsStore } from "./storage/sheets";

const SIGNED_IN_BEFORE = "signed_in_before";
const DEV_DATA = "dev_data";

/** Test mode: drop what was saved in this browser, so the demo data comes back. */
export function resetTestData(): void {
  try {
    localStorage.removeItem(DEV_DATA);
  } catch {
    // nothing saved
  }
  location.reload();
}

export type Connection = { data: Data; sheetUrl: string | null };

export function memoryMode(): boolean {
  return import.meta.env.DEV && new URLSearchParams(location.search).get("store") === "memory";
}

export function hasToken(): boolean {
  return token() !== null;
}

/** Find (or create) the sheet and load everything from it. */
export async function connect(): Promise<Connection> {
  if (memoryMode()) {
    // the Python demo (90 students, 10 clients, expenses…), until something is saved in this browser;
    // only in development, so the demo never ships with the app
    const demo = import.meta.env.DEV ? (await import("../tests/fixtures/demo-calc.json")).default.data : {};
    const data = new Data(new MemoryStore(demo as Partial<DB>, DEV_DATA));
    await data.load();
    return { data, sheetUrl: null };
  }
  const store = new SheetsStore(google);
  await store.open();
  const data = new Data(store);
  await data.load();
  remember(SIGNED_IN_BEFORE, "1");
  return { data, sheetUrl: store.url };
}

/** After an hour the sign-in ends. If she signed in on this device before, ask Google again without
 *  showing anything (it answers at once while her Google session is on); returns false when it can't. */
export function renewSilently(signInError: string | null): boolean {
  if (signInError || memoryMode() || !recall(SIGNED_IN_BEFORE)) return false;
  signIn(true);
  return true;
}

export function forgetSignIn(): void {
  try {
    localStorage.removeItem(SIGNED_IN_BEFORE);
  } catch {
    // nothing to forget
  }
}

// Errors Google gives a silent renewal when it needs her to click: not worth showing as a problem.
export const QUIET_ERRORS = ["interaction_required", "login_required", "consent_required", "access_denied"];

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private mode: she signs in each time
  }
}

function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
