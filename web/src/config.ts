// The OAuth client ID from Google Cloud (see GOOGLE_SETUP.md). It is public by design: it only names the app,
// and Google accepts it only from the addresses listed in the project. It lives in web/.env (VITE_GOOGLE_CLIENT_ID).
export const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";

// drive.file: the app sees only the files it created, or that the user opened with it — nothing else in Drive.
export const SCOPE = "https://www.googleapis.com/auth/drive.file";

export const SPIKE_SHEET_TITLE = "Income Tracker (spike test)";
