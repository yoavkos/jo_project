"""Read and write income.xlsx: one sheet per kind of record, one row per record."""
import calendar
import os
import shutil
from contextlib import contextmanager
from datetime import datetime

from openpyxl import Workbook, load_workbook

from paths import data_dir

SCHEMA = {
    "Clients": ["id", "name", "parent", "phone", "email", "address", "price", "note", "active"],
    "Packages": ["id", "client_id", "date", "lessons", "price", "method", "receipt", "receipt_no", "note"],
    # kind: "package" (taken from the client's packages) or "spot" (paid on the spot: price, method, receipt)
    "Lessons": ["id", "client_id", "date", "count", "kind", "price", "method", "receipt", "receipt_no", "note"],
    # Classes (SPEC 5): school -> group -> its semesters; a child belongs to a group and is
    # enrolled per semester; payments belong to one enrollment (child + semester).
    "Schools": ["id", "name", "note"],
    "Groups": ["id", "school_id", "grades", "day", "start_time", "end_time", "active", "note"],
    "Semesters": ["id", "group_id", "name", "start", "end", "lessons", "price"],
    "Children": ["id", "name", "parent", "phone", "group_id", "note"],
    "Enrollments": ["id", "child_id", "semester_id", "start", "price", "note"],
    "ClassPayments": ["id", "enrollment_id", "date", "amount", "method", "receipt", "receipt_no", "note"],
    "Salary": ["id", "month", "net", "note"],
    "Settings": ["key", "value"],
}
BACKUPS_KEPT = 30
_batch_workbook = None  # the workbook held open while inside batch()


class FileOpenError(Exception):
    """income.xlsx is open in Excel, so the app must not write to it."""


def workbook_path():
    """Return the path of income.xlsx."""
    return data_dir() / "income.xlsx"


def read(sheet):
    """Return all rows of a sheet as a list of dicts."""
    return _rows(_open(), sheet)


def read_all():
    """Return every sheet at once: {sheet name: list of rows}."""
    workbook = _open()
    return {sheet: _rows(workbook, sheet) for sheet in SCHEMA}


@contextmanager
def batch():
    """Group several writes into one save and one backup; if anything fails, nothing is saved."""
    global _batch_workbook
    _batch_workbook = _open()
    try:
        yield
        workbook, _batch_workbook = _batch_workbook, None
        _save(workbook)
    finally:
        _batch_workbook = None


def _rows(workbook, sheet):
    """Return the rows of one sheet of an open workbook as dicts."""
    columns = SCHEMA[sheet]
    return [dict(zip(columns, row)) for row in workbook[sheet].iter_rows(min_row=2, values_only=True)]


def add(sheet, row):
    """Add a row with the next free id and return that id."""
    workbook = _open()
    worksheet = workbook[sheet]
    ids = [cells[0] for cells in worksheet.iter_rows(min_row=2, values_only=True)]
    new_id = max(ids, default=0) + 1
    worksheet.append([new_id if column == "id" else row.get(column) for column in SCHEMA[sheet]])
    _save(workbook)
    return new_id


def update(sheet, row_id, changes):
    """Change the given fields of the row with this id."""
    workbook = _open()
    cells = _find(workbook[sheet], row_id)
    for cell, column in zip(cells, SCHEMA[sheet]):
        if column in changes and column != "id":
            cell.value = changes[column]
    _save(workbook)


def delete(sheet, row_id):
    """Delete the row with this id."""
    workbook = _open()
    worksheet = workbook[sheet]
    worksheet.delete_rows(_find(worksheet, row_id)[0].row)
    _save(workbook)


def get_setting(key, default=None):
    """Return a value from the Settings sheet, or default if it is not set."""
    for row in read("Settings"):
        if row["key"] == key:
            return row["value"]
    return default


def set_setting(key, value):
    """Save a value in the Settings sheet."""
    workbook = _open()
    worksheet = workbook["Settings"]
    for cells in worksheet.iter_rows(min_row=2):
        if cells[0].value == key:
            cells[1].value = value
            break
    else:
        worksheet.append([key, value])
    _save(workbook)


def _open():
    """Open the workbook, creating it with all sheets and headers on first use."""
    if _batch_workbook is not None:
        return _batch_workbook
    path = workbook_path()
    if not path.exists():
        workbook = Workbook()
        workbook.remove(workbook.active)
        for sheet, columns in SCHEMA.items():
            workbook.create_sheet(sheet).append(columns)
        workbook.save(path)
    workbook = load_workbook(path)
    _upgrade(workbook)
    return workbook


def _upgrade(workbook):
    """Bring a file made by an older version up to SCHEMA, matching columns by their header name.

    Missing sheets are added, new columns start empty, removed columns are dropped. The change is
    made in memory and saved with the next write, so just opening the app never writes the file.
    """
    if "Groups" in workbook.sheetnames and "semester_id" in [cell.value for cell in workbook["Groups"][1]]:
        _upgrade_classes(workbook)
    for sheet, columns in SCHEMA.items():
        if sheet not in workbook.sheetnames:
            workbook.create_sheet(sheet).append(columns)
            continue
        worksheet = workbook[sheet]
        headers = [cell.value for cell in worksheet[1]]
        if headers == columns:
            continue
        rows = [dict(zip(headers, values)) for values in worksheet.iter_rows(min_row=2, values_only=True)]
        if sheet == "Lessons" and "month" in headers:  # before v0.4: one row per client per month
            for row in rows:
                row["date"], row["kind"] = f"{row['month']}-01", "package"
        worksheet.delete_rows(1, worksheet.max_row)
        worksheet.append(columns)
        for row in rows:
            worksheet.append([row.get(column) for column in columns])


def _upgrade_classes(workbook):
    """Before v0.5 a group belonged to one global semester and a row of Enrollments was the child.

    Now each old group becomes a group with one semester of its own (same id), each old
    enrollment becomes a child and their enrollment in that semester (same id, so class payments
    still point to it). Months become dates: first day of the first month, last day of the last.
    """
    def rows(sheet):
        worksheet = workbook[sheet]
        headers = [cell.value for cell in worksheet[1]]
        return [dict(zip(headers, values)) for values in worksheet.iter_rows(min_row=2, values_only=True)]

    def write(sheet, new_rows):
        if sheet not in workbook.sheetnames:
            workbook.create_sheet(sheet)
        worksheet = workbook[sheet]
        worksheet.delete_rows(1, worksheet.max_row)
        worksheet.append(SCHEMA[sheet])
        for row in new_rows:
            worksheet.append([row.get(column) for column in SCHEMA[sheet]])

    def end_of(month):
        year, number = map(int, month.split("-"))
        return f"{month}-{calendar.monthrange(year, number)[1]:02}"

    def add_hours(time, hours):
        minutes = int(time[:2]) * 60 + int(time[3:]) + round(float(hours or 1) * 60)
        return f"{minutes // 60 % 24:02}:{minutes % 60:02}"

    semesters = {s["id"]: s for s in rows("Semesters")}
    old_groups = rows("Groups")
    old_enrollments = rows("Enrollments")
    write("Groups", [{"id": g["id"], "school_id": g["school_id"], "grades": g["name"], "day": g["day"],
                      "start_time": g["time"], "end_time": add_hours(g["time"], g["hours"]), "active": True}
                     for g in old_groups])
    write("Semesters", [{"id": g["id"], "group_id": g["id"], "name": semesters[g["semester_id"]]["name"],
                         "start": f"{semesters[g['semester_id']]['start']}-01",
                         "end": end_of(semesters[g["semester_id"]]["end"]),
                         "lessons": g["lessons"], "price": g["price"]} for g in old_groups])
    write("Children", [{"id": e["id"], "name": e["child"], "parent": e["parent"], "phone": e["phone"],
                        "group_id": e["group_id"], "note": e["note"]} for e in old_enrollments])
    write("Enrollments", [{"id": e["id"], "child_id": e["id"], "semester_id": e["group_id"],
                           "start": f"{e['start']}-01" if e["start"] else None, "price": e["price"]}
                          for e in old_enrollments])


def _find(worksheet, row_id):
    """Return the cells of the row with this id."""
    for cells in worksheet.iter_rows(min_row=2):
        if cells[0].value == row_id:
            return cells
    raise KeyError(f"No row with id {row_id} in {worksheet.title}")


def _save(workbook):
    """Back up the file, then save through a temp file so a failed save loses nothing."""
    if _batch_workbook is not None:  # inside batch(): saved once at the end
        return
    path = workbook_path()
    if (path.parent / f"~${path.name}").exists():  # Excel's marker while the file is open
        raise FileOpenError
    _backup(path)
    temp = path.with_name("income.tmp.xlsx")
    workbook.save(temp)
    try:
        os.replace(temp, path)
    except PermissionError:  # Windows: Excel locks the file
        temp.unlink()
        raise FileOpenError


def _backup(path):
    """Copy the file to backups/ and keep only the newest copies."""
    folder = path.parent / "backups"
    folder.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    shutil.copy2(path, folder / f"income-{stamp}.xlsx")
    for old in sorted(folder.glob("income-*.xlsx"))[:-BACKUPS_KEPT]:
        old.unlink()
