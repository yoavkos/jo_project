// The store that keeps the data in one Google Sheet in the user's Drive: one tab per sheet of SCHEMA,
// a header row, one row per record. The app finds its sheet by a private mark on the file (so renaming
// or moving it in Drive is fine), and creates it on first use.
//
// Saving sends only what changed — new rows, changed rows, deleted rows — in one batchUpdate, which
// Google applies all together or not at all. Row positions are read fresh just before, because the
// other device may have added or deleted rows since this one loaded.
import type { Api } from "../google";
import type { Store } from "./data";
import { type DB, type Row, SCHEMA, SHEETS, type Sheet, type Value, cellsOf, emptyDb, keyColumn, rowFromCells } from "./schema";

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE_API = "https://www.googleapis.com/drive/v3/files";
const MARK = { key: "incomeTracker", value: "data" };
export const TITLE = "Income Tracker";

/** Another device deleted a row this one is changing; reloading shows the current data. */
export class ChangedElsewhere extends Error {}

const quoted = (sheet: string) => `'${sheet}'`;

function cell(value: Value) {
  if (value === null) return {};
  if (typeof value === "number") return { userEnteredValue: { numberValue: value } };
  if (typeof value === "boolean") return { userEnteredValue: { boolValue: value } };
  return { userEnteredValue: { stringValue: value } };
}

const rowData = (sheet: Sheet, row: Row) => ({ values: cellsOf(sheet, row).map(cell) });

type Layout = { sheetIds: Record<string, number>; keysInSheet: Partial<Record<Sheet, unknown[]>> };

/** The batchUpdate requests that turn `before` into `after`. keysInSheet holds, for each tab that
 *  changed, its first column as the sheet has it now (header first), to find each row's position. */
export function planSave(before: DB, after: DB, layout: Layout): object[] {
  const updates: object[] = [];
  const appends: object[] = [];
  const deletes: { sheetId: number; index: number }[] = [];
  for (const sheet of SHEETS) {
    if (before[sheet] === after[sheet]) continue;
    const key = keyColumn(sheet);
    const sheetId = layout.sheetIds[sheet];
    const keys = layout.keysInSheet[sheet] ?? [];
    const position = (value: Value) => {
      const index = keys.indexOf(value, 1);
      if (index < 0) throw new ChangedElsewhere(`${sheet} ${value}`);
      return index;
    };
    const old = new Map(before[sheet].map((row) => [row[key], row]));
    const kept = new Set(after[sheet].map((row) => row[key]));
    for (const row of after[sheet]) {
      const previous = old.get(row[key]);
      if (!previous) {
        appends.push({ appendCells: { sheetId, rows: [rowData(sheet, row)], fields: "userEnteredValue" } });
      } else if (SCHEMA[sheet].some((column) => previous[column] !== row[column])) {
        updates.push({ updateCells: { start: { sheetId, rowIndex: position(row[key]), columnIndex: 0 },
                                      rows: [rowData(sheet, row)], fields: "userEnteredValue" } });
      }
    }
    for (const row of before[sheet]) {
      if (!kept.has(row[key])) deletes.push({ sheetId, index: position(row[key]) });
    }
  }
  // deletions last, from the bottom up, so the positions used above (and by the next deletion) stay right
  deletes.sort((a, b) => b.index - a.index);
  const removals = deletes.map(({ sheetId, index }) => ({
    deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: index, endIndex: index + 1 } },
  }));
  return [...updates, ...appends, ...removals];
}

export class SheetsStore implements Store {
  id = "";
  url = "";
  private sheetIds: Record<string, number> = {};

  constructor(private api: Api) {}

  /** Find the app's sheet in Drive, or create it; add any tab or column a newer version needs. */
  async open(): Promise<{ created: boolean }> {
    const query = `appProperties has { key='${MARK.key}' and value='${MARK.value}' } and trashed=false`;
    const found = await this.api(`${DRIVE_API}?${new URLSearchParams({ q: query, fields: "files(id)" })}`);
    const created = !found.files.length;
    this.id = created ? await this.create() : found.files[0].id;
    this.url = `https://docs.google.com/spreadsheets/d/${this.id}/edit`;
    await this.readTabs();
    return { created };
  }

  async load(): Promise<DB> {
    const ranges = SHEETS.map((sheet) => `ranges=${encodeURIComponent(quoted(sheet))}`).join("&");
    const answer = await this.api(`${SHEETS_API}/${this.id}/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE`);
    const db = emptyDb();
    const outdated: Sheet[] = [];
    SHEETS.forEach((sheet, i) => {
      const [headers = [], ...rows] = answer.valueRanges[i].values ?? [];
      if (SCHEMA[sheet].some((column, at) => headers[at] !== column) || headers.length !== SCHEMA[sheet].length) outdated.push(sheet);
      db[sheet] = rows.filter((cells: unknown[]) => cells.some((c) => c !== "")).map((cells: unknown[]) => rowFromCells(sheet, headers, cells));
    });
    if (outdated.length) await this.rewrite(db, outdated);
    return db;
  }

  async save(before: DB, after: DB): Promise<void> {
    const changed = SHEETS.filter((sheet) => before[sheet] !== after[sheet]);
    if (!changed.length) return;
    const ranges = changed.map((sheet) => `ranges=${encodeURIComponent(quoted(sheet) + "!A:A")}`).join("&");
    const answer = await this.api(`${SHEETS_API}/${this.id}/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE`);
    const keysInSheet: Layout["keysInSheet"] = {};
    changed.forEach((sheet, i) => (keysInSheet[sheet] = (answer.valueRanges[i].values ?? []).map((cells: unknown[]) => cells[0])));
    const requests = planSave(before, after, { sheetIds: this.sheetIds, keysInSheet });
    if (requests.length) await this.batchUpdate(requests);
  }

  private async create(): Promise<string> {
    const sheet = await this.api(SHEETS_API, {
      method: "POST",
      body: JSON.stringify({
        properties: { title: TITLE },
        sheets: SHEETS.map((name) => ({
          properties: { title: name, gridProperties: { frozenRowCount: 1 } },
          data: [{ startRow: 0, startColumn: 0, rowData: [{ values: SCHEMA[name].map((column) => cell(column)) }] }],
        })),
      }),
    });
    await this.api(`${DRIVE_API}/${sheet.spreadsheetId}`, {
      method: "PATCH",
      body: JSON.stringify({ appProperties: { [MARK.key]: MARK.value } }),
    });
    return sheet.spreadsheetId;
  }

  /** Learn each tab's numeric id, adding the tabs that are missing. */
  private async readTabs(): Promise<void> {
    const answer = await this.api(`${SHEETS_API}/${this.id}?fields=sheets.properties(sheetId,title)`);
    this.sheetIds = Object.fromEntries(answer.sheets.map((s: any) => [s.properties.title, s.properties.sheetId]));
    const missing = SHEETS.filter((sheet) => !(sheet in this.sheetIds));
    if (!missing.length) return;
    const added = await this.batchUpdate(missing.map((title) => ({
      addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } },
    })));
    added.replies.forEach((reply: any) => (this.sheetIds[reply.addSheet.properties.title] = reply.addSheet.properties.sheetId));
  }

  /** Rewrite tabs whose columns differ from SCHEMA (made by an older version), keeping the data by column name. */
  private async rewrite(db: DB, sheets: Sheet[]): Promise<void> {
    await this.batchUpdate(sheets.flatMap((sheet) => [
      { updateCells: { range: { sheetId: this.sheetIds[sheet] }, fields: "userEnteredValue" } },
      { updateCells: { start: { sheetId: this.sheetIds[sheet], rowIndex: 0, columnIndex: 0 }, fields: "userEnteredValue",
                       rows: [{ values: SCHEMA[sheet].map((column) => cell(column)) }, ...db[sheet].map((row) => rowData(sheet, row))] } },
    ]));
  }

  private batchUpdate(requests: object[]): Promise<any> {
    return this.api(`${SHEETS_API}/${this.id}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests }) });
  }
}
