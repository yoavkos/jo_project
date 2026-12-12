// The tabs and columns of the data — the same as SCHEMA in storage.py, so an Excel file from the Python
// app and the Google Sheet hold the same thing. Rows are plain objects; an empty cell is null.
export const SCHEMA = {
  Clients: ["id", "name", "parent", "phone", "email", "address", "price", "note", "active"],
  Packages: ["id", "client_id", "date", "lessons", "price", "method", "receipt", "receipt_no", "note"],
  // kind: "package" (taken from the client's packages) or "spot" (paid on the spot: price, method, receipt)
  Lessons: ["id", "client_id", "date", "count", "kind", "price", "method", "receipt", "receipt_no", "note"],
  // Classes: schools, groups (with a price per semester) and students are the database; semesters are
  // S1/S2 of a school year; an enrollment is one student in one semester, with its group, price and payment.
  Schools: ["id", "name", "address", "note"],
  Groups: ["id", "school_id", "grades", "level", "day", "start_time", "end_time", "price", "note", "active"],
  Semesters: ["id", "year", "term", "start", "end"],
  Students: ["id", "name", "parent", "phone", "email", "address", "group_id", "note", "active"],
  Enrollments: ["id", "student_id", "semester_id", "group_id", "start", "price", "paid", "pay_date", "method",
                "receipt", "receipt_no", "note"],
  Salary: ["id", "month", "net", "note"],
  // months: 1 = counted in the month paid; 12 = spread over a year from that month (a yearly subscription)
  Expenses: ["id", "date", "name", "description", "category", "amount", "months", "method", "invoice"],
  Settings: ["key", "value"],
  // Answers of the registration form, copied here by the form's script (forms/registration-form.gs).
  // status: "new" until she adds the child ("added", record_id = the student or client) or dismisses it.
  Registrations: ["id", "received", "email", "child", "birth", "parent", "phone", "address", "kind", "school", "grade",
                  "payment", "private_when", "private_level", "notes", "status", "record_id"],
} as const;

export type Sheet = keyof typeof SCHEMA;
export type Value = string | number | boolean | null;
export type Row = Record<string, Value>;
export type DB = Record<Sheet, Row[]>;

export const SHEETS = Object.keys(SCHEMA) as Sheet[];

/** Every tab, with no rows. */
export function emptyDb(): DB {
  return Object.fromEntries(SHEETS.map((sheet) => [sheet, []])) as unknown as DB;
}

/** The key that tells rows apart: "key" for Settings, "id" everywhere else. */
export function keyColumn(sheet: Sheet): string {
  return sheet === "Settings" ? "key" : "id";
}

/** A row from cells read under the given header row, matched by column name: columns the sheet
 *  doesn't have are null, columns SCHEMA doesn't know are dropped, and empty cells are null. */
export function rowFromCells(sheet: Sheet, headers: unknown[], cells: unknown[]): Row {
  const row: Row = {};
  for (const column of SCHEMA[sheet]) {
    const at = headers.indexOf(column);
    const value = at >= 0 ? cells[at] : null;
    row[column] = value === undefined || value === "" ? null : (value as Value);
  }
  return row;
}

/** The cells of a row, in SCHEMA order. */
export function cellsOf(sheet: Sheet, row: Row): Value[] {
  return SCHEMA[sheet].map((column) => row[column] ?? null);
}
