// Google sign-in in the browser, with no server: the OAuth "token" flow by redirect.
// A redirect (not a popup) because popups are unreliable in an iPhone home-screen app.
// The token lasts about an hour; after that a silent redirect (prompt=none) gets a new one.
import { CLIENT_ID, SCOPE } from "./config";

const TOKEN_KEY = "google_token";
const STATE_KEY = "google_state";

type Stored = { token: string; expires: number };

function redirectUri(): string {
  // must match a redirect address registered in Google Cloud exactly, so ".../index.html" counts as ".../"
  return location.origin + location.pathname.replace(/index\.html$/, "");
}

/** Go to Google's sign-in page; it comes back to this page with the token in the address (#access_token=...). */
export function signIn(silent = false): void {
  const state = crypto.randomUUID();
  sessionStorage.setItem(STATE_KEY, state);
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: "token",
    scope: SCOPE,
    include_granted_scopes: "true",
    state,
  });
  if (silent) params.set("prompt", "none");
  location.assign("https://accounts.google.com/o/oauth2/v2/auth?" + params.toString());
}

/** Read the token Google put in the address after sign-in, keep it, and clean the address. Returns an error, if any. */
export function finishSignIn(): string | null {
  if (!location.hash.includes("access_token") && !location.hash.includes("error")) return null;
  const answer = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", redirectUri() + location.search);
  if (answer.get("state") !== sessionStorage.getItem(STATE_KEY)) return "state_mismatch";
  sessionStorage.removeItem(STATE_KEY);
  const error = answer.get("error");
  if (error) return error;
  const stored: Stored = {
    token: answer.get("access_token")!,
    expires: Date.now() + Number(answer.get("expires_in") ?? 3600) * 1000,
  };
  localStorage.setItem(TOKEN_KEY, JSON.stringify(stored));
  return null;
}

/** The current token, or null when there is none or it is about to expire. */
export function token(): string | null {
  try {
    const stored: Stored = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? "null");
    return stored && stored.expires - Date.now() > 60_000 ? stored.token : null;
  } catch {
    return null;
  }
}

export function tokenMinutesLeft(): number {
  try {
    const stored: Stored = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? "null");
    return stored ? Math.max(0, Math.round((stored.expires - Date.now()) / 60_000)) : 0;
  } catch {
    return 0;
  }
}

export function signOut(): void {
  localStorage.removeItem(TOKEN_KEY);
}
