"""Read and write income.xlsx: one sheet per kind of record, one row per record."""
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
    # Classes (SPEC 5): schools, groups (with a price per semester) and students are the database;
    # semesters are S1/S2 of a school year; an enrollment is one student in one semester, with
    # its group, price and payment (paid yes/no + date, method, receipt).
    "Schools": ["id", "name", "address", "note"],
    "Groups": ["id", "school_id", "grades", "level", "day", "start_time", "end_time", "price", "note", "active"],
    "Semesters": ["id", "year", "term", "start", "end"],
    "Students": ["id", "name", "parent", "phone", "email", "address", "group_id", "note", "active"],
    "Enrollments": ["id", "student_id", "semester_id", "group_id", "start", "price", "paid", "pay_date", "method",
                    "receipt", "receipt_no", "note"],
    "Salary": ["id", "month", "net", "note"],
    # months: 1 = counted in the month paid; 12 = spread over a year from that month (a yearly subscription)
    "Expenses": ["id", "date", "name", "description", "category", "amount", "months", "method", "invoice"],
    "Settings": ["key", "value"],
}
CLASS_SHEETS = ["Schools", "Groups", "Semesters", "Students", "Enrollments"]
OLD_CLASS_SHEETS = ["Children", "ClassPayments"]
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
    if any(sheet in workbook.sheetnames and [c.value for c in workbook[sheet][1]] != SCHEMA[sheet]
           for sheet in CLASS_SHEETS):
        _clear_old_classes(workbook)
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


def _clear_old_classes(workbook):
    """Classes from before v0.6 had another layout and are not converted (there was no real data):
    their sheets start empty, and the sheets that no longer exist are removed."""
    for sheet in CLASS_SHEETS + OLD_CLASS_SHEETS:
        if sheet in workbook.sheetnames:
            workbook.remove(workbook[sheet])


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
