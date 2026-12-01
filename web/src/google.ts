// The few Google Drive / Sheets calls the spike needs: find or create the sheet, add a row, read the rows.
import { signOut, token } from "./auth";

export class SignedOut extends Error {}

async function call(url: string, init: RequestInit = {}): Promise<any> {
  const access = token();
  if (!access) throw new SignedOut();
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (response.status === 401) {
    signOut();
    throw new SignedOut();
  }
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response.json();
}

/** The sheet with this title that the app created before (on any device), or a new one. */
export async function findOrCreateSheet(title: string): Promise<{ id: string; url: string; created: boolean }> {
  const query = `name='${title.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
  const found = await call(
    "https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({ q: query, fields: "files(id)" }),
  );
  if (found.files.length) {
    const id = found.files[0].id;
    return { id, url: `https://docs.google.com/spreadsheets/d/${id}/edit`, created: false };
  }
  const sheet = await call("https://sheets.googleapis.com/v4/spreadsheets", {
    method: "POST",
    body: JSON.stringify({ properties: { title }, sheets: [{ properties: { title: "Test" } }] }),
  });
  await appendRow(sheet.spreadsheetId, ["when", "device", "text"]);
  return { id: sheet.spreadsheetId, url: sheet.spreadsheetUrl, created: true };
}

export async function appendRow(sheetId: string, row: string[]): Promise<void> {
  await call(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/Test!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: [row] }) },
  );
}

export async function readRows(sheetId: string): Promise<string[][]> {
  const answer = await call(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/Test!A1:C1000`);
  return answer.values ?? [];
}
