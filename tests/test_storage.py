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


def test_batch_saves_once(data_folder):
    """Writes inside batch() are saved together with a single backup."""
    storage.add("Salary", {"month": "2026-01"})
    with storage.batch():
        storage.add("Salary", {"month": "2026-02"})
        storage.update("Salary", 1, {"net": 5})
        storage.delete("Salary", 2)
        storage.add("Salary", {"month": "2026-03"})
    assert len(list((data_folder / "backups").glob("*.xlsx"))) == 2  # one for the first add, one for the batch
    assert [(row["id"], row["month"], row["net"]) for row in storage.read("Salary")] == [
        (1, "2026-01", 5), (2, "2026-03", None)]


def test_batch_saves_nothing_on_error():
    """If something fails inside batch(), none of its writes are saved."""
    storage.add("Salary", {"month": "2026-01"})
    with pytest.raises(KeyError):
        with storage.batch():
            storage.add("Salary", {"month": "2026-02"})
            storage.delete("Salary", 99)
    assert len(storage.read("Salary")) == 1
    storage.add("Salary", {"month": "2026-03"})  # normal writes work again after the batch
    assert len(storage.read("Salary")) == 2


def test_read_all_returns_every_sheet():
    """read_all() returns every sheet, with its rows."""
    storage.add("Clients", {"name": "Dana"})
    data = storage.read_all()
    assert list(data) == list(storage.SCHEMA)
    assert data["Clients"][0]["name"] == "Dana"


def test_old_file_is_upgraded_by_column_name(data_folder):
    """A file from an older version keeps its data under the new columns; old monthly lessons get a date."""
    from openpyxl import Workbook
    old = Workbook()
    old.active.title = "Clients"
    old["Clients"].append(["id", "name", "phone", "note", "active"])
    old["Clients"].append([1, "Dana", "050", None, True])
    old.create_sheet("Lessons").append(["id", "client_id", "month", "count", "note"])
    old["Lessons"].append([1, 1, "2027-01", 4, None])
    old.save(data_folder / "income.xlsx")

    data = storage.read_all()
    assert data["Clients"] == [{"id": 1, "name": "Dana", "parent": None, "phone": "050", "email": None,
                                "address": None, "price": None, "note": None, "active": True}]
    assert data["Lessons"][0] == {"id": 1, "client_id": 1, "date": "2027-01-01", "count": 4, "kind": "package",
                                       "price": None, "method": None, "receipt": None, "receipt_no": None, "note": None}
    assert data["Salary"] == []  # a sheet the old file didn't have
    assert not (data_folder / "backups").exists()  # reading alone never writes


def test_old_classes_become_groups_with_their_own_semester(data_folder):
    """Before v0.5: global semesters by month, a group per semester, a child per enrollment row."""
    from openpyxl import Workbook
    old = Workbook()
    old.active.title = "Semesters"
    old["Semesters"].append(["id", "name", "start", "end"])
    old["Semesters"].append([1, "Sem 1", "2026-09", "2027-02"])
    old.create_sheet("Groups").append(["id", "semester_id", "school_id", "name", "day", "time", "hours", "lessons", "price"])
    old["Groups"].append([4, 1, 1, "Grades 1-2", "sun", "14:00", 1.5, 18, 950])
    old.create_sheet("Enrollments").append(["id", "group_id", "child", "parent", "phone", "start", "price", "note"])
    old["Enrollments"].append([7, 4, "Adi", "Michal", "050", "2026-11", 600, None])
    old.create_sheet("ClassPayments").append(["id", "enrollment_id", "date", "amount", "method", "receipt", "receipt_no", "note"])
    old["ClassPayments"].append([1, 7, "2026-11-03", 600, "bit", "issued", None, None])
    old.save(data_folder / "income.xlsx")

    data = storage.read_all()
    assert data["Groups"] == [{"id": 4, "school_id": 1, "grades": "Grades 1-2", "day": "sun", "start_time": "14:00",
                               "end_time": "15:30", "active": True, "note": None}]
    assert data["Semesters"] == [{"id": 4, "group_id": 4, "name": "Sem 1", "start": "2026-09-01", "end": "2027-02-28",
                                  "lessons": 18, "price": 950}]
    assert data["Children"] == [{"id": 7, "name": "Adi", "parent": "Michal", "phone": "050", "group_id": 4, "note": None}]
    assert data["Enrollments"] == [{"id": 7, "child_id": 7, "semester_id": 4, "start": "2026-11-01", "price": 600,
                                    "note": None}]
    assert data["ClassPayments"][0]["enrollment_id"] == 7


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
