// A store that keeps the data in memory — for the tests, and for trying screens without Google
// (optionally kept in the browser between reloads).
import type { Store } from "./data";
import { type DB, SHEETS, emptyDb } from "./schema";

export class MemoryStore implements Store {
  saves = 0;
  private db: DB;

  constructor(start: Partial<DB> = {}, private browserKey: string | null = null) {
    this.db = { ...emptyDb(), ...start, ...this.fromBrowser() };
  }

  async load(): Promise<DB> {
    return structuredClone(this.db);
  }

  async save(_before: DB, after: DB): Promise<void> {
    this.saves += 1;
    this.db = structuredClone(after);
    if (!this.browserKey) return;
    try {
      localStorage.setItem(this.browserKey, JSON.stringify(this.db));
    } catch {
      // no browser storage (private mode): the data lasts until the page closes
    }
  }

  private fromBrowser(): Partial<DB> {
    if (!this.browserKey) return {};
    try {
      const saved = JSON.parse(localStorage.getItem(this.browserKey) ?? "{}");
      return Object.fromEntries(SHEETS.filter((sheet) => Array.isArray(saved[sheet])).map((sheet) => [sheet, saved[sheet]]));
    } catch {
      return {};
    }
  }
}
