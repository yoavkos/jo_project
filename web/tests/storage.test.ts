// Port of tests/test_storage.py for the web app's data layer, plus the Google Sheets save plan.
import { describe, expect, it } from "vitest";
import { Data, NotFound, idMaker } from "../src/storage/data";
import { MemoryStore } from "../src/storage/memory";
import { type DB, SCHEMA, SHEETS, emptyDb, rowFromCells } from "../src/storage/schema";
import { ChangedElsewhere, planSave } from "../src/storage/sheets";

/** Data on an empty memory store, with a clock that only moves when told (ids 1, 2, 3 …). */
async function fresh() {
  const store = new MemoryStore();
  const data = new Data(store, () => 0);
  await data.load();
  return { store, data };
}

describe("data", () => {
  it("starts with every sheet empty", async () => {
    const { data } = await fresh();
    expect(Object.keys(data.readAll())).toEqual(SHEETS);
    expect(data.read("Salary")).toEqual([]);
  });

  it("gives each new row the next id; missing fields are empty", async () => {
    const { data } = await fresh();
    expect(await data.add("Salary", { month: "2026-10", net: 9000 })).toBe(1);
    expect(await data.add("Salary", { month: "2026-11", net: 9500 })).toBe(2);
    expect(data.read("Salary")).toEqual([
      { id: 1, month: "2026-10", net: 9000, note: null },
      { id: 2, month: "2026-11", net: 9500, note: null },
    ]);
  });

  it("changes only the given fields, and never the id", async () => {
    const { data } = await fresh();
    const id = await data.add("Salary", { month: "2026-10", net: 9000 });
    await data.update("Salary", id, { net: 9100, id: 99 });
    expect(data.read("Salary")).toEqual([{ id: 1, month: "2026-10", net: 9100, note: null }]);
  });

  it("deletes only the row with that id", async () => {
    const { data } = await fresh();
    await data.add("Salary", { month: "2026-10" });
    await data.add("Salary", { month: "2026-11" });
    await data.delete("Salary", 1);
    expect(data.read("Salary").map((row) => row.id)).toEqual([2]);
  });

  it("fails on an unknown id instead of doing nothing", async () => {
    const { data } = await fresh();
    await expect(data.update("Salary", 7, { net: 1 })).rejects.toThrow(NotFound);
    await expect(data.delete("Salary", 7)).rejects.toThrow(NotFound);
  });

  it("returns a setting's default until set, and keeps one row per key", async () => {
    const { data } = await fresh();
    expect(data.getSetting("language", "en")).toBe("en");
    await data.setSetting("language", "fr");
    await data.setSetting("language", "en");
    expect(data.getSetting("language")).toBe("en");
    expect(data.read("Settings")).toHaveLength(1);
  });

  it("saves the writes of a batch together, once", async () => {
    const { store, data } = await fresh();
    await data.add("Salary", { month: "2026-01" });
    await data.batch((b) => {
      b.add("Salary", { month: "2026-02" });
      b.update("Salary", 1, { net: 5 });
      b.delete("Salary", 2);
      b.add("Salary", { month: "2026-03" });
    });
    expect(store.saves).toBe(2); // one for the first add, one for the batch
    expect(data.read("Salary").map((row) => [row.id, row.month, row.net])).toEqual([[1, "2026-01", 5], [3, "2026-03", null]]);
    expect((await store.load()).Salary).toEqual(data.read("Salary"));
  });

  it("saves nothing of a batch that fails, and works normally after", async () => {
    const { store, data } = await fresh();
    await data.add("Salary", { month: "2026-01" });
    await expect(data.batch((b) => {
      b.add("Salary", { month: "2026-02" });
      b.delete("Salary", 99);
    })).rejects.toThrow(NotFound);
    expect(data.read("Salary")).toHaveLength(1);
    expect((await store.load()).Salary).toHaveLength(1);
    await data.add("Salary", { month: "2026-03" });
    expect(data.read("Salary")).toHaveLength(2);
  });

  it("says when a save starts and ends, also when it fails", async () => {
    const { store, data } = await fresh();
    const said: boolean[] = [];
    data.onSaving = (saving) => said.push(saving);
    const adding = data.add("Salary", { month: "2026-10" });
    expect(said).toEqual([true]); // at once, before a second click can come
    await adding;
    store.save = () => Promise.reject(new Error("offline"));
    await expect(data.add("Salary", { month: "2026-11" })).rejects.toThrow("offline");
    expect(said).toEqual([true, false, true, false]);
  });

  it("does not save a batch that changes nothing", async () => {
    const { store, data } = await fresh();
    await data.batch(() => undefined);
    expect(store.saves).toBe(0);
  });
});

describe("ids", () => {
  it("follow the clock, stay above every id in the tab, and never repeat", () => {
    let now = 1000;
    const newId = idMaker(() => now);
    const db = emptyDb();
    expect(newId(db, "Salary")).toBe(1000);
    expect(newId(db, "Salary")).toBe(1001); // same moment: still a new id
    now = 5000;
    expect(newId(db, "Salary")).toBe(5000);
    db.Salary = [{ id: 9000, month: null, net: null, note: null }];
    expect(newId(db, "Salary")).toBe(9001);
  });
});

describe("reading cells", () => {
  it("matches columns by header name, so an older layout keeps its data", () => {
    const row = rowFromCells("Clients", ["id", "name", "phone", "note", "active", "old_column"], [1, "Dana", "050", "", true, "x"]);
    expect(row).toEqual({ id: 1, name: "Dana", parent: null, phone: "050", email: null, address: null, price: null, note: null, active: true });
  });
});

describe("Google Sheets save plan", () => {
  const sheetIds = Object.fromEntries(SHEETS.map((sheet, i) => [sheet, i * 10]));
  const salary = (id: number, net: number | null = null) => ({ id, month: "2026-01", net, note: null });
  function dbWith(rows: ReturnType<typeof salary>[]): DB {
    return { ...emptyDb(), Salary: rows };
  }

  it("updates changed rows where the sheet has them now, appends new ones, deletes bottom-up last", () => {
    const before = dbWith([salary(1), salary(2), salary(3), salary(4)]);
    const after = dbWith([salary(1, 500), salary(3), salary(7)]);
    // the other device added a row at the top since: everything moved down by one
    const keysInSheet = { Salary: ["id", 99, 1, 2, 3, 4] };
    const requests = planSave(before, after, { sheetIds, keysInSheet }) as any[];
    expect(requests.map((r) => Object.keys(r)[0])).toEqual(["updateCells", "appendCells", "deleteDimension", "deleteDimension"]);
    expect(requests[0].updateCells.start).toEqual({ sheetId: sheetIds.Salary, rowIndex: 2, columnIndex: 0 });
    expect(requests[0].updateCells.rows[0].values.map((v: any) => v.userEnteredValue?.numberValue ?? v.userEnteredValue?.stringValue ?? null))
      .toEqual([1, "2026-01", 500, null]);
    expect(requests[1].appendCells.rows[0].values[0]).toEqual({ userEnteredValue: { numberValue: 7 } });
    expect(requests.slice(2).map((r) => r.deleteDimension.range.startIndex)).toEqual([5, 3]);
  });

  it("sends nothing for tabs that did not change", () => {
    const db = dbWith([salary(1)]);
    expect(planSave(db, { ...db }, { sheetIds, keysInSheet: {} })).toEqual([]);
  });

  it("stops when the other device deleted a row this one changes", () => {
    const before = dbWith([salary(1), salary(2)]);
    const after = dbWith([salary(1), salary(2, 10)]);
    expect(() => planSave(before, after, { sheetIds, keysInSheet: { Salary: ["id", 1] } })).toThrow(ChangedElsewhere);
  });

  it("finds settings by key", () => {
    const before = { ...emptyDb(), Settings: [{ key: "language", value: "en" }] };
    const after = { ...emptyDb(), Settings: [{ key: "language", value: "fr" }] };
    const [request] = planSave(before, after, { sheetIds, keysInSheet: { Settings: ["key", "language"] } }) as any[];
    expect(request.updateCells.start.rowIndex).toBe(1);
    expect(request.updateCells.rows[0].values).toEqual([
      { userEnteredValue: { stringValue: "language" } }, { userEnteredValue: { stringValue: "fr" } }]);
  });

  it("writes a cell per SCHEMA column, empty cells as {}", () => {
    const after = dbWith([{ id: 1, month: "2026-01", net: null, note: null }]);
    const [request] = planSave(emptyDb(), after, { sheetIds, keysInSheet: { Salary: ["id"] } }) as any[];
    expect(request.appendCells.rows[0].values).toHaveLength(SCHEMA.Salary.length);
    expect(request.appendCells.rows[0].values[2]).toEqual({});
  });
});
