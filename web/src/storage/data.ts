// The app's data: every tab held in memory, with the same calls as storage.py — read, add, update, delete,
// settings and batch. Each write is checked here first (an unknown id fails before anything is sent),
// then the whole change is handed to the store (Google Sheets, or memory) in one save.
import { type DB, type Row, type Sheet, SCHEMA, type Value, emptyDb, keyColumn } from "./schema";

/** Where the data lives. save() gets the data before and after the change, and stores the difference. */
export interface Store {
  load(): Promise<DB>;
  save(before: DB, after: DB): Promise<void>;
}

export class NotFound extends Error {}

/** Changes made inside one batch: they see each other, and are saved together or not at all. */
export class Batch {
  constructor(public db: DB, private newId: (db: DB, sheet: Sheet) => number) {}

  read(sheet: Sheet): Row[] {
    return this.db[sheet];
  }

  /** Add a row with a new id and return that id. Columns not given are empty. */
  add(sheet: Sheet, row: Row): number {
    const id = this.newId(this.db, sheet);
    const full: Row = Object.fromEntries(SCHEMA[sheet].map((column) => [column, column === "id" ? id : row[column] ?? null]));
    this.db = { ...this.db, [sheet]: [...this.db[sheet], full] };
    return id;
  }

  /** Change the given fields of the row with this id; the id itself never changes. */
  update(sheet: Sheet, id: number, changes: Row): void {
    const at = this.find(sheet, id);
    const row = { ...this.db[sheet][at] };
    for (const column of SCHEMA[sheet]) {
      if (column !== "id" && column in changes) row[column] = changes[column] ?? null;
    }
    this.replace(sheet, at, row);
  }

  delete(sheet: Sheet, id: number): void {
    const at = this.find(sheet, id);
    this.db = { ...this.db, [sheet]: this.db[sheet].filter((_, i) => i !== at) };
  }

  setSetting(key: string, value: Value): void {
    const at = this.db.Settings.findIndex((row) => row.key === key);
    if (at >= 0) this.replace("Settings", at, { key, value });
    else this.db = { ...this.db, Settings: [...this.db.Settings, { key, value }] };
  }

  private find(sheet: Sheet, id: number): number {
    const at = this.db[sheet].findIndex((row) => row[keyColumn(sheet)] === id);
    if (at < 0) throw new NotFound(`No row with id ${id} in ${sheet}`);
    return at;
  }

  private replace(sheet: Sheet, at: number, row: Row): void {
    this.db = { ...this.db, [sheet]: this.db[sheet].map((old, i) => (i === at ? row : old)) };
  }
}

/** A new id: larger than every id in the tab, and based on the clock, so two devices adding a row at
 *  the same moment don't pick the same id (as "the largest id + 1" would). */
export function idMaker(clock: () => number = Date.now) {
  let last = 0;
  return (db: DB, sheet: Sheet): number => {
    const largest = Math.max(0, ...db[sheet].map((row) => Number(row.id) || 0));
    last = Math.max(clock(), largest + 1, last + 1);
    return last;
  };
}

export class Data {
  private db: DB = emptyDb();
  private newId = idMaker();
  /** Told when a save starts and ends, so the app can ignore a second click meanwhile. */
  onSaving?: (saving: boolean) => void;

  constructor(private store: Store, clock?: () => number) {
    if (clock) this.newId = idMaker(clock);
  }

  /** Read everything from the store again (on start, and when the app comes back to the front). */
  async load(): Promise<void> {
    this.db = await this.store.load();
  }

  read(sheet: Sheet): Row[] {
    return this.db[sheet];
  }

  readAll(): DB {
    return this.db;
  }

  /** Run several writes as one: they are saved together, or — if anything fails — not at all. */
  async batch<T>(writes: (batch: Batch) => T): Promise<T> {
    const batch = new Batch(this.db, this.newId);
    const result = writes(batch);
    if (batch.db !== this.db) {
      this.onSaving?.(true);
      try {
        await this.store.save(this.db, batch.db);
        this.db = batch.db;
      } finally {
        this.onSaving?.(false);
      }
    }
    return result;
  }

  add(sheet: Sheet, row: Row): Promise<number> {
    return this.batch((b) => b.add(sheet, row));
  }

  update(sheet: Sheet, id: number, changes: Row): Promise<void> {
    return this.batch((b) => b.update(sheet, id, changes));
  }

  delete(sheet: Sheet, id: number): Promise<void> {
    return this.batch((b) => b.delete(sheet, id));
  }

  getSetting(key: string, fallback: Value = null): Value {
    return this.db.Settings.find((row) => row.key === key)?.value ?? fallback;
  }

  setSetting(key: string, value: Value): Promise<void> {
    return this.batch((b) => b.setSetting(key, value));
  }
}
