"""Tests for storage.py, each in its own empty data folder."""
import pytest
from openpyxl import load_workbook

import storage


@pytest.fixture(autouse=True)
def data_folder(tmp_path, monkeypatch):
    """Point the app at an empty temp folder instead of Documents."""
    monkeypatch.setenv("INCOME_TRACKER_DATA", str(tmp_path))
    return tmp_path


def test_first_use_creates_all_sheets_with_headers():
    """Reading an empty sheet creates income.xlsx with every sheet and its header row."""
    assert storage.read("Salary") == []
    workbook = load_workbook(storage.workbook_path())
    assert workbook.sheetnames == list(storage.SCHEMA)
    for sheet, columns in storage.SCHEMA.items():
        assert [cell.value for cell in workbook[sheet][1]] == columns


def test_add_gives_next_id_and_read_returns_rows():
    """Each new row gets the next id; missing fields are empty."""
    assert storage.add("Salary", {"month": "2026-10", "net": 9000}) == 1
    assert storage.add("Salary", {"month": "2026-11", "net": 9500}) == 2
    assert storage.read("Salary") == [
        {"id": 1, "month": "2026-10", "net": 9000, "note": None},
        {"id": 2, "month": "2026-11", "net": 9500, "note": None},
    ]


def test_update_changes_only_given_fields():
    """Update changes the given fields and never the id."""
    row_id = storage.add("Salary", {"month": "2026-10", "net": 9000})
    storage.update("Salary", row_id, {"net": 9100, "id": 99})
    assert storage.read("Salary") == [{"id": 1, "month": "2026-10", "net": 9100, "note": None}]


def test_delete_removes_the_row():
    """Delete removes only the row with that id."""
    storage.add("Salary", {"month": "2026-10"})
    storage.add("Salary", {"month": "2026-11"})
    storage.delete("Salary", 1)
    assert [row["id"] for row in storage.read("Salary")] == [2]


def test_unknown_id_raises():
    """Updating or deleting a missing id is an error, not a silent no-op."""
    with pytest.raises(KeyError):
        storage.update("Salary", 7, {"net": 1})
    with pytest.raises(KeyError):
        storage.delete("Salary", 7)


def test_settings_default_set_and_overwrite():
    """A setting returns the default until set, and keeps one row per key."""
    assert storage.get_setting("language", "en") == "en"
    storage.set_setting("language", "fr")
    storage.set_setting("language", "en")
    assert storage.get_setting("language") == "en"
    assert len(storage.read("Settings")) == 1


def test_no_write_while_open_in_excel(data_folder):
    """With Excel's ~$ marker present, writes fail and the file stays unchanged."""
    storage.add("Salary", {"month": "2026-10"})
    (data_folder / "~$income.xlsx").touch()
    with pytest.raises(storage.FileOpenError):
        storage.add("Salary", {"month": "2026-11"})
    (data_folder / "~$income.xlsx").unlink()
    assert len(storage.read("Salary")) == 1


def test_backup_before_each_write_keeps_newest(data_folder, monkeypatch):
    """Every write makes a backup, and only the newest copies are kept."""
    monkeypatch.setattr(storage, "BACKUPS_KEPT", 3)
    for month in range(1, 6):
        storage.add("Salary", {"month": f"2026-{month:02}"})
    backups = sorted((data_folder / "backups").glob("income-*.xlsx"))
    assert len(backups) == 3
    assert len(storage.read("Salary")) == 5
    newest = load_workbook(backups[-1])["Salary"]
    assert newest.max_row == 5  # header + 4 rows: the state just before the 5th write
