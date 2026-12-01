"""Tests for the classes pop-ups and pages: schools, groups, students with semesters, payments."""
from datetime import date

import pytest

import calc
import classes
import storage
from app import app


@pytest.fixture(autouse=True)
def data_folder(tmp_path, monkeypatch):
    """Point the app at an empty temp folder, and fix 'today' to 15 Oct 2026 (in S1 2026-27)."""
    monkeypatch.setenv("INCOME_TRACKER_DATA", str(tmp_path))
    monkeypatch.setattr(classes, "today", lambda: "2026-10-15")
    return tmp_path


@pytest.fixture
def client():
    return app.test_client()


GROUP = {"school_id": "1", "grades": "1st–3rd", "level": "Module 1", "day": "sun", "start_time_h": "16",
         "start_time_m": "00", "end_time_h": "16", "end_time_m": "45", "price": "1000", "active": "on"}


@pytest.fixture(autouse=True)
def school(data_folder):
    """Groups need a school from the list: Ha-Ela, id 1."""
    storage.add("Schools", {"name": "Ha-Ela"})
STUDENT = {"name": "Adi", "parent": "Michal", "phone": "050", "group_id": "1", "active": "on",
           "semesters": ["2026-S1", "2026-S2"]}


def test_group_school_must_be_from_the_list(client):
    """A group of school 1 is saved with its times; an unknown school is refused."""
    answer = client.post("/classes/groups/save", data=GROUP).get_json()
    assert [p["name"] for p in answer["pick"]] == ["school_id", "group_id"]
    group = storage.read("Groups")[0]
    assert (group["school_id"], group["level"], group["start_time"], group["end_time"]) == (1, "Module 1", "16:00", "16:45")
    assert client.post("/classes/groups/save", data={**GROUP, "school_id": "9"}).status_code == 400
    assert client.post("/classes/groups/save", data={**GROUP, "school_id": ""}).status_code == 400
    assert len(storage.read("Groups")) == 1


def test_group_end_time_must_be_after_start(client):
    """16:00 to 15:00 is refused and nothing is saved."""
    assert client.post("/classes/groups/save", data={**GROUP, "end_time_h": "15"}).status_code == 400
    assert storage.read("Groups") == []


def test_school_names_are_unique(client):
    assert client.post("/classes/schools/save", data={"name": "Rimon"}).get_json()["pick"][0]["value"] == 2
    assert client.post("/classes/schools/save", data={"name": "rimon"}).status_code == 400


def test_student_ticks_semesters_which_are_made_with_default_dates(client):
    """Ticking S1 and S2 of 2026-27 makes both semesters and enrolls the student at the group price."""
    client.post("/classes/groups/save", data=GROUP)
    assert client.post("/classes/students/save", data=STUDENT).get_json()["ok"]
    data = storage.read_all()
    assert [(s["term"], s["start"], s["end"]) for s in data["Semesters"]] == [
        ("S1", "2026-09-01", "2027-01-31"), ("S2", "2027-02-01", "2027-06-30")]
    assert [(e["semester_id"], e["group_id"], e["price"], e["paid"]) for e in data["Enrollments"]] == [
        (1, 1, 1000, False), (2, 1, 1000, False)]


def test_unticking_removes_an_unpaid_semester_but_not_a_paid_one(client):
    client.post("/classes/groups/save", data=GROUP)
    client.post("/classes/students/save", data=STUDENT)
    client.post("/classes/enrollment/save", data={"id": "1", "start": "2026-09-01", "price": "1000", "paid": "on",
                                                  "pay_date": "2026-09-05", "method": "bit", "receipt": "issued"})
    client.post("/classes/students/save", data={**STUDENT, "id": "1", "semesters": ["2026-S1"]})
    assert [e["semester_id"] for e in storage.read("Enrollments")] == [1]
    answer = client.post("/classes/students/save", data={**STUDENT, "id": "1", "semesters": []})
    assert answer.status_code == 400
    assert len(storage.read("Enrollments")) == 1


def test_moving_group_moves_current_and_coming_semesters_only(client):
    """Today is in S1 2026-27: S1 and S2 move to the new group; last year's S2 stays."""
    client.post("/classes/groups/save", data=GROUP)
    client.post("/classes/groups/save", data={**GROUP, "grades": "4th–6th"})
    client.post("/classes/students/save", data={**STUDENT, "semesters": ["2025-S2", "2026-S1", "2026-S2"]})
    client.post("/classes/students/save", data={**STUDENT, "id": "1", "group_id": "2",
                                                "semesters": ["2025-S2", "2026-S1", "2026-S2"]})
    groups = {calc.semester_name(s): None for s in storage.read("Semesters")}
    data = storage.read_all()
    for e in data["Enrollments"]:
        groups[calc.semester_name(next(s for s in data["Semesters"] if s["id"] == e["semester_id"]))] = e["group_id"]
    assert groups == {"S2 2025–26": 1, "S1 2026–27": 2, "S2 2026–27": 2}


def test_mark_paid_late_start_and_payment_details(client):
    """Starting 1 Nov at ₪601 (pro rata), paid in cash: it counts as received in November."""
    client.post("/classes/groups/save", data=GROUP)
    client.post("/classes/students/save", data=STUDENT)
    answer = client.post("/classes/enrollment/save", data={
        "id": "1", "start": "2026-11-01", "price": "601", "paid": "on", "pay_date": "2026-11-03",
        "method": "cash", "receipt": "none", "receipt_no": ""})
    assert answer.get_json()["ok"]
    enrollment = storage.read("Enrollments")[0]
    assert (enrollment["start"], enrollment["price"], enrollment["paid"], enrollment["method"]) == ("2026-11-01", 601, True, "cash")
    assert calc.received(storage.read_all(), "2026-11")["classes"] == 601
    client.post("/classes/enrollment/save", data={"id": "1", "start": "2026-11-01", "price": "601"})  # unticked
    assert storage.read("Enrollments")[0]["pay_date"] is None


def test_start_date_outside_semester_is_refused(client):
    client.post("/classes/groups/save", data=GROUP)
    client.post("/classes/students/save", data=STUDENT)
    answer = client.post("/classes/enrollment/save", data={"id": "1", "start": "2027-03-01", "price": "500"})
    assert answer.status_code == 400


def test_add_school_year(client):
    """'+ School year' adds S1 and S2 with their default dates, once."""
    client.post("/classes/year/add", data={"year": "2027"})
    client.post("/classes/year/add", data={"year": "2027"})
    assert [(s["year"], s["term"]) for s in storage.read("Semesters")] == [(2027, "S1"), (2027, "S2")]


def test_pages_open(client):
    """Every classes page and pop-up opens, empty and with data."""
    urls = ["/classes/", "/classes/schools", "/classes/groups", "/classes/students", "/classes/dialog/school",
            "/classes/dialog/group", "/classes/dialog/student", "/classes/dialog/enrollment"]
    for url in urls:
        assert client.get(url).status_code == 200, url
    client.post("/classes/groups/save", data=GROUP)
    client.post("/classes/students/save", data=STUDENT)
    client.post("/classes/enrollment/save", data={"id": "1", "start": "2026-09-01", "price": "1000", "paid": "on",
                                                  "pay_date": "2026-09-05", "method": "bit", "receipt": "pending"})
    urls += ["/classes/?semester=2", "/classes/dialog/school?id=1", "/classes/dialog/group?id=1",
             "/classes/dialog/student?id=1", "/classes/dialog/enrollment?id=2&pay=1", "/classes/dialog/semester?id=1",
             "/receipts", "/summary/month?month=2026-09", "/report/"]
    for url in urls:
        assert client.get(url).status_code == 200, url
    page = client.get("/classes/").get_data(as_text=True)
    assert "Ha-Ela" in page and "Adi" in page


def test_expense_pages_and_saving(client):
    """An expense spread over 12 months is saved; pages and the dashboard open."""
    answer = client.post("/expenses/save", data={"name": "Zoom", "date": "2026-10-03", "amount": "600",
                                                 "category": "software", "method": "card", "spread": "on",
                                                 "months": "12", "invoice": "on"})
    assert answer.get_json()["ok"]
    assert storage.read("Expenses")[0]["months"] == 12
    one_time = client.post("/expenses/save", data={"name": "Print", "date": "2026-10-04", "amount": "40",
                                                   "category": "materials", "method": "cash", "months": "12"})
    assert one_time.get_json()["ok"] and storage.read("Expenses")[1]["months"] == 1  # not ticked: one month
    for url in ["/", "/expenses/?month=2026-10", "/expenses/dialog", "/expenses/dialog?id=1"]:
        assert client.get(url).status_code == 200, url
    assert "₪50" in client.get("/expenses/?month=2027-02").get_data(as_text=True)
