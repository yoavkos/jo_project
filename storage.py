"""Read and write income.xlsx: one sheet per kind of record, one row per record."""
import os
import shutil
from datetime import datetime

from openpyxl import Workbook, load_workbook

from paths import data_dir

SCHEMA = {
    "Clients": ["id", "name", "phone", "note", "active"],
    "Packages": ["id", "client_id", "date", "lessons", "price", "method", "receipt", "receipt_no", "note"],
    "Lessons": ["id", "client_id", "month", "count", "note"],
    "Semesters": ["id", "name", "start", "end"],
    "Schools": ["id", "name", "note"],
    "Groups": ["id", "semester_id", "school_id", "name", "day", "time", "hours", "lessons", "price"],
    "Enrollments": ["id", "group_id", "child", "parent", "phone", "start", "price", "note"],
    "ClassPayments": ["id", "enrollment_id", "date", "amount", "method", "receipt", "receipt_no", "note"],
    "Salary": ["id", "month", "net", "note"],
    "Settings": ["key", "value"],
}
BACKUPS_KEPT = 30


class FileOpenError(Exception):
    """income.xlsx is open in Excel, so the app must not write to it."""


def workbook_path():
    """Return the path of income.xlsx."""
    return data_dir() / "income.xlsx"


def read(sheet):
    """Return all rows of a sheet as a list of dicts."""
    columns = SCHEMA[sheet]
    rows = _open()[sheet].iter_rows(min_row=2, values_only=True)
    return [dict(zip(columns, row)) for row in rows]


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
    path = workbook_path()
    if not path.exists():
        workbook = Workbook()
        workbook.remove(workbook.active)
        for sheet, columns in SCHEMA.items():
            workbook.create_sheet(sheet).append(columns)
        workbook.save(path)
    return load_workbook(path)


def _find(worksheet, row_id):
    """Return the cells of the row with this id."""
    for cells in worksheet.iter_rows(min_row=2):
        if cells[0].value == row_id:
            return cells
    raise KeyError(f"No row with id {row_id} in {worksheet.title}")


def _save(workbook):
    """Back up the file, then save through a temp file so a failed save loses nothing."""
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
