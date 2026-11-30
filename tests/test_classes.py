"""Tests for the classes pop-ups: a group with its first semester, enrolling, carrying over, paying."""
import pytest

import storage
from app import app


@pytest.fixture(autouse=True)
def data_folder(tmp_path, monkeypatch):
    """Point the app at an empty temp folder instead of Documents."""
    monkeypatch.setenv("INCOME_TRACKER_DATA", str(tmp_path))
    return tmp_path


@pytest.fixture
def client():
    return app.test_client()


GROUP = {"school": "Ha-Ela", "grades": "1st–3rd", "day": "sun", "start_time": "16:00", "end_time": "17:00",
         "active": "on", "semester_name": "Sem 1", "start": "2026-09-01", "end": "2027-01-31",
         "lessons": "18", "price": "1000"}


def test_new_group_comes_with_its_first_semester_and_school(client):
    """Saving a new group adds the school, the group and its semester, and answers what to pick."""
    answer = client.post("/classes/group/save", data=GROUP).get_json()
    assert answer["ok"]
    assert [p["name"] for p in answer["pick"]] == ["group_id", "semester_id"]
    data = storage.read_all()
    assert data["Schools"][0]["name"] == "Ha-Ela"
    assert data["Groups"][0]["grades"] == "1st–3rd"
    assert data["Semesters"][0] == {"id": 1, "group_id": 1, "name": "Sem 1", "start": "2026-09-01",
                                    "end": "2027-01-31", "lessons": 18, "price": 1000}
    client.post("/classes/group/save", data={**GROUP, "school": "ha-ela", "grades": "4th–6th"})
    assert len(storage.read("Schools")) == 1  # the same school, whatever the capitals


def test_group_end_time_must_be_after_start(client):
    """16:00 to 15:00 is refused and nothing is saved."""
    answer = client.post("/classes/group/save", data={**GROUP, "end_time": "15:00"})
    assert answer.status_code == 400
    assert storage.read("Groups") == []


def test_enroll_late_child_with_first_payment(client):
    """SPEC 5.2: joining 1 Nov with no price typed costs ₪601; the first payment is saved with it."""
    client.post("/classes/group/save", data=GROUP)
    answer = client.post("/classes/enroll/save", data={
        "semester_id": "1", "name": "Adi", "parent": "Michal", "start": "2026-11-01", "price": "",
        "paid_now": "on", "pay_date": "2026-11-03", "amount": "300", "method": "bit", "receipt": "pending"})
    assert answer.get_json()["ok"]
    data = storage.read_all()
    assert data["Children"][0]["group_id"] == 1
    assert data["Enrollments"][0] == {"id": 1, "child_id": 1, "semester_id": 1, "start": "2026-11-01",
                                      "price": 601, "note": None}
    assert data["ClassPayments"][0]["amount"] == 300


def test_enroll_start_outside_semester_is_refused(client):
    """A start date after the semester ends saves nothing at all."""
    client.post("/classes/group/save", data=GROUP)
    answer = client.post("/classes/enroll/save", data={"semester_id": "1", "name": "Adi", "start": "2027-03-01",
                                                       "price": "500"})
    assert answer.status_code == 400
    assert storage.read("Children") == []


def test_new_semester_carries_over_ticked_children(client):
    """Children ticked from the last semester are enrolled in the new one at its full price."""
    client.post("/classes/group/save", data=GROUP)
    for name in ("Adi", "Lior"):
        client.post("/classes/enroll/save", data={"semester_id": "1", "name": name, "start": "2026-09-01"})
    answer = client.post("/classes/semester/save", data={
        "group_id": "1", "semester_name": "Sem 2", "start": "2027-02-01", "end": "2027-06-30",
        "lessons": "17", "price": "1100", "carry": ["2"]}).get_json()
    assert answer["redirect"] == "/classes/group/1?semester=2"
    new = [e for e in storage.read("Enrollments") if e["semester_id"] == 2]
    assert [(e["child_id"], e["price"]) for e in new] == [(2, 1100)]


def test_pages_open(client):
    """Every classes page and pop-up opens once there is data."""
    client.post("/classes/group/save", data=GROUP)
    client.post("/classes/enroll/save", data={"semester_id": "1", "name": "Adi", "start": "2026-09-01"})
    client.post("/classes/payment/save", data={"enrollment_id": "1", "pay_date": "2026-09-05", "amount": "400",
                                               "method": "cash", "receipt": "none"})
    for url in ["/classes/", "/classes/owing", "/classes/payments?month=2026-09", "/classes/group/1",
                "/classes/child/1", "/classes/dialog/enroll", "/classes/dialog/group?id=1",
                "/classes/dialog/semester?group_id=1", "/classes/dialog/child?id=1",
                "/classes/dialog/enrollment?id=1", "/classes/dialog/payment?enrollment_id=1", "/receipts"]:
        assert client.get(url).status_code == 200, url
    assert "₪600" in client.get("/classes/owing").get_data(as_text=True)
