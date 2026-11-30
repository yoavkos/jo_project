"""Tests for calc.py, built on the examples in SPEC.md sections 4.4 and 5.4."""
import pytest

import calc


def empty():
    """Return data with every sheet calc reads, all empty."""
    return {sheet: [] for sheet in ("Packages", "Lessons", "Semesters", "Groups", "Students", "Enrollments", "Salary")}


def lesson(lesson_id, client_id, date, count=1, kind="package", price=None, method=None, receipt=None):
    """One lesson row: from a package, or paid on the spot (kind='spot') with price and method."""
    return {"id": lesson_id, "client_id": client_id, "date": date, "count": count, "kind": kind,
            "price": price, "method": method, "receipt": receipt, "receipt_no": None}


@pytest.fixture
def dana():
    """SPEC 4.5: 10 lessons x ₪150 bought 3 Jan by Bit; 4 package lessons in Jan; 1 cash lesson on 2 Feb."""
    data = empty()
    data["Packages"] = [{"id": 1, "client_id": 1, "date": "2027-01-03", "lessons": 10, "price": 150,
                         "method": "bit", "receipt": "pending"}]
    data["Lessons"] = [lesson(i, 1, f"2027-01-{day:02}") for i, day in enumerate((7, 14, 21, 28), start=1)]
    data["Lessons"].append(lesson(5, 1, "2027-02-02", kind="spot", price=150, method="cash", receipt="none"))
    return data


def enrollment(enrollment_id, price, pay_date=None, method=None, receipt=None, start=None, semester_id=1):
    """One student in one semester of group 1; paid when a pay date is given."""
    return {"id": enrollment_id, "student_id": enrollment_id, "semester_id": semester_id, "group_id": 1,
            "start": start, "price": price, "paid": bool(pay_date), "pay_date": pay_date, "method": method,
            "receipt": receipt, "receipt_no": None}


@pytest.fixture
def group():
    """S1 2026-27 (1 Sep 2026 - 31 Jan 2027): Adi's ₪600 paid by Bit on 5 Sep, Noa's ₪400 in cash on 10 Nov."""
    data = empty()
    data["Semesters"] = [{"id": 1, **calc.default_semester(2026, "S1")}]
    data["Enrollments"] = [enrollment(1, 600, "2026-09-05", "bit", "issued"),
                           enrollment(2, 400, "2026-11-10", "cash", "none")]
    return data


def test_months_between_crosses_the_year():
    """A Sep-Jan semester has five months, across two years."""
    assert calc.months_between("2026-09", "2027-01") == ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]


# --- Private lessons (SPEC 4.4) -----------------------------------------------

def test_dana_received(dana):
    """The package counts in January; the cash lesson counts in February, but not toward the threshold."""
    assert calc.received(dana, "2027-01")["private"] == 1500
    assert calc.received(dana, "2027-02")["private"] == 150
    assert calc.received(dana, "2027-02", include_cash=False)["private"] == 0


def test_dana_earned_by_lessons_given(dana):
    """Earned follows the lessons given: 4 x 150 in Jan, the spot lesson's 150 in Feb."""
    assert calc.earned(dana, "2027-01")["private"] == 600
    assert calc.earned(dana, "2027-02")["private"] == 150


def test_dana_lessons_left_and_prepaid(dana):
    """6 left after Jan; the spot lesson doesn't touch the package, so still 6 after Feb."""
    assert calc.lessons_left(dana, 1, "2027-01") == 6
    assert calc.lessons_left(dana, 1, "2027-02") == 6
    assert calc.prepaid(dana, "2027-01")["private"] == 900


def test_add_months_crosses_years():
    """Moving months forward and back crosses the year correctly."""
    assert calc.add_months("2026-12", 1) == "2027-01"
    assert calc.add_months("2027-01", -1) == "2026-12"
    assert calc.add_months("2026-05", 0) == "2026-05"


def test_dana_client_month_row(dana):
    """Monthly rows: Jan 4 lessons ₪600, 6 left; Feb 1 spot lesson ₪150, still 6 left."""
    assert calc.client_month(dana, 1, "2027-01") == {"count": 4, "amount": 600, "unpaid": 0, "left": 6}
    assert calc.client_month(dana, 1, "2027-02") == {"count": 1, "amount": 150, "unpaid": 0, "left": 6}


def test_lessons_use_oldest_package_first_then_run_out():
    """Lessons fill the oldest package first; lessons beyond all packages have no price."""
    data = empty()
    data["Packages"] = [
        {"id": 1, "client_id": 1, "date": "2027-01-01", "lessons": 2, "price": 100},
        {"id": 2, "client_id": 1, "date": "2027-02-01", "lessons": 2, "price": 120},
    ]
    data["Lessons"] = [lesson(1, 1, "2027-02-10", count=5)]
    assert [(a["package_id"], a["count"], a["price"]) for a in calc.allocate_lessons(data)] == [
        (1, 2, 100), (2, 2, 120), (None, 1, 0)]
    assert calc.earned(data, "2027-02")["private"] == 440
    assert calc.lessons_left(data, 1, "2027-02") == 0
    assert calc.client_month(data, 1, "2027-02")["unpaid"] == 1


def test_lessons_of_one_client_never_use_another_clients_package(dana):
    """A client without a package gets lessons with no price, Dana's package is untouched."""
    dana["Lessons"].append(lesson(6, 2, "2027-01-15"))
    assert calc.lessons_left(dana, 1, "2027-01") == 6
    assert calc.earned(dana, "2027-01")["private"] == 600


# --- Classes (SPEC 5.4) -------------------------------------------------------

def test_group_received_by_payment_month(group):
    """Sep ₪600 counts; Nov ₪400 is cash, so it counts only when cash is included."""
    assert calc.received(group, "2026-09")["classes"] == 600
    assert calc.received(group, "2026-11")["classes"] == 400
    assert calc.received(group, "2026-11", include_cash=False)["classes"] == 0


def test_group_earned_spread_by_days(group):
    """SPEC 5.4: 153 days; Sep and Nov (30 days) ₪196, Oct, Dec, Jan (31 days) ₪203; nothing after."""
    assert calc.days_between("2026-09-01", "2027-01-31") == 153
    expected = {"2026-09": 196.08, "2026-10": 202.61, "2026-11": 196.08, "2026-12": 202.61, "2027-01": 202.61}
    for month, amount in expected.items():
        assert calc.earned(group, month)["classes"] == amount
    assert calc.earned(group, "2027-02")["classes"] == 0
    assert sum(expected.values()) == pytest.approx(1000, abs=0.02)


def test_group_in_october_prepaid_and_owed(group):
    """End of October, before Noa paid: Adi paid 600 and earned 61 of 153 days (₪239.22),
    so ₪360.78 is prepaid; Noa's 400 is still owed."""
    group["Enrollments"][1].update(paid=False, pay_date=None)
    assert calc.prepaid(group, "2026-10")["classes"] == 360.78
    assert calc.owed(group) == 400


def test_school_year_and_default_semesters():
    """S1 runs 1 Sep - 31 Jan, S2 1 Feb - 30 Jun; January still belongs to the year that began in September."""
    assert calc.default_semester(2026, "S1") == {"year": 2026, "term": "S1", "start": "2026-09-01", "end": "2027-01-31"}
    assert calc.default_semester(2026, "S2") == {"year": 2026, "term": "S2", "start": "2027-02-01", "end": "2027-06-30"}
    assert calc.school_year("2027-01-15") == 2026
    assert calc.school_year("2027-09-01") == 2027
    assert calc.semester_name({"year": 2026, "term": "S2"}) == "S2 2026–27"


def test_joining_on_1_november_pays_pro_rata_by_days(group):
    """SPEC 5.4: joining 1 Nov leaves 92 of 153 days, so ₪601; earned only from November."""
    semester = group["Semesters"][0]
    assert calc.proportional_price(1000, semester, "2026-11-01") == 601
    assert calc.proportional_price(1000, semester, "2026-08-15") == 1000  # before the start: the full price
    assert calc.proportional_price(1000, semester, "2027-02-01") == 0  # after the end: nothing
    group["Enrollments"] = [enrollment(3, 601, start="2026-11-01")]
    assert calc.earned(group, "2026-10")["classes"] == 0
    assert calc.earned(group, "2026-11")["classes"] == round(601 * 30 / 92, 2)


def test_joining_mid_month_counts_from_that_day(group):
    """A student starting on 16 Jan is in class only in January."""
    group["Enrollments"] = [enrollment(3, 105, start="2027-01-16")]
    assert calc.earned(group, "2026-12")["classes"] == 0
    assert calc.earned(group, "2027-01")["classes"] == 105
    assert not calc.in_class(group, group["Enrollments"][0], "2026-12")


def test_unpaid_semester_is_earned_but_not_received(group):
    """Work done counts as earned whether paid or not; only a paid semester counts as received."""
    group["Enrollments"].append(enrollment(3, 1000))
    assert calc.earned(group, "2026-09")["classes"] == round(196.08 * 2, 2)
    assert calc.received(group, "2026-09")["classes"] == 600
    assert calc.owed(group) == 1000


def test_business_payments_link_back_to_their_rows(group, dana):
    """Both kinds of payment are listed, each with the sheet and id it came from."""
    data = {**group, "Packages": dana["Packages"]}
    payments = calc.business_payments(data)
    assert [(p["sheet"], p["id"], p["amount"], p["source"]) for p in payments] == [
        ("Packages", 1, 1500, "private"), ("Enrollments", 1, 600, "classes"), ("Enrollments", 2, 400, "classes")]


def test_group_month(group):
    """In November the group has 2 students, earns ₪196.08 and received the ₪400 cash payment."""
    assert calc.group_month(group, 1, "2026-11") == {"children": 2, "earned": 196.08, "received": 400}
    assert calc.group_month(group, 1, "2027-03") == {"children": 0, "earned": 0, "received": 0}


def test_received_by_method(group, dana):
    """Each method adds up its own payments in the month."""
    dana["Packages"][0]["date"] = "2026-09-20"
    data = {**group, "Packages": dana["Packages"]}
    assert calc.received_by_method(data, "2026-09") == {"bit": 2100}
    assert calc.received_by_method(data, "2026-11") == {"cash": 400}


def test_month_and_year_totals(group):
    """November: earned ₪196.08, received 400 all cash, plus salary; the year adds up its months."""
    group["Salary"] = [{"id": 1, "month": "2026-11", "net": 9000}]
    assert calc.month_totals(group, "2026-11") == {"month": "2026-11", "earned": 196.08, "received": 400,
                                                   "cash": 400, "salary": 9000, "total": 9400}
    rows, totals = calc.year_totals(group, "2026")
    assert len(rows) == 12
    assert totals == {"earned": 797.38, "received": 1000, "cash": 400, "salary": 9000, "total": 10000}


def test_cumulative_received(group):
    """Running total over the year: 600 from September; the cash 400 only when cash is included."""
    points = calc.cumulative_received(group, "2026")
    assert points[:8] == [0] * 8 and points[8:] == [600, 600, 600, 600]
    assert calc.cumulative_received(group, "2026", include_cash=True)[10:] == [1000, 1000]


def test_period_months():
    """A month, a quarter and a year give 1, 3 and 12 months."""
    assert calc.period_months("month", 2026, 11) == ["2026-11"]
    assert calc.period_months("quarter", 2026, 4) == ["2026-10", "2026-11", "2026-12"]
    assert len(calc.period_months("year", 2026)) == 12


def test_receipt_table(group, dana):
    """Bit 1,500 pending + 600 issued; cash 400 without receipt; totals add up both ways."""
    data = {**group, "Packages": dana["Packages"]}
    table = calc.receipt_table(calc.business_payments(data), ["bit", "cash"], ["pending", "issued", "none"])
    assert table["rows"] == [{"method": "bit", "cells": [1500, 600, 0], "total": 2100},
                             {"method": "cash", "cells": [0, 0, 400], "total": 400}]
    assert table["columns"] == [1500, 600, 400]
    assert table["total"] == 2500


# --- Threshold ----------------------------------------------------------------

def test_threshold_leaves_out_cash_by_default(group, dana):
    """In 2026 only the ₪600 Bit payment counts; Dana's package is 2027."""
    data = {**group, "Packages": dana["Packages"]}
    status = calc.threshold(data, "2026-11")
    assert status["received"] == 600
    assert calc.threshold(data, "2026-11", include_cash=True)["received"] == 1000


def test_threshold_room_left_and_safe_monthly():
    """₪96,000 in by November: 80%, ₪24,000 left over Nov and Dec, ₪12,000 a month."""
    data = empty()
    data["Enrollments"] = [enrollment(1, 96_000, "2026-03-01", "transfer", "issued")]
    status = calc.threshold(data, "2026-11")
    assert status == {"received": 96_000, "limit": 120_000, "percent": 80.0, "room_left": 24_000,
                      "months_left": 2, "safe_monthly": 12_000, "level": "orange"}


@pytest.mark.parametrize("amount, level", [(95_000, "green"), (114_000, "red"), (130_000, "red")])
def test_threshold_levels_and_over_the_limit(amount, level):
    """Green under 80%, red from 95%; over the limit there is no room left."""
    data = empty()
    data["Enrollments"] = [enrollment(1, amount, "2026-01-01", "bit", "issued")]
    status = calc.threshold(data, "2026-12")
    assert status["level"] == level
    assert status["room_left"] == max(0, 120_000 - amount)


def test_group_paid_status_by_month(group):
    """Adi paid 5 Sep, Noa 10 Nov: Sep and Oct have Noa unpaid; Nov is paid; Dec was all paid in advance."""
    assert calc.group_paid_status(group, 1, "2026-09") == {"status": "unpaid", "unpaid": 1, "unpaid_work": 78.43}
    assert calc.group_paid_status(group, 1, "2026-11") == {"status": "paid", "unpaid": 0, "unpaid_work": 0}
    assert calc.group_paid_status(group, 1, "2026-12") == {"status": "advance", "unpaid": 0, "unpaid_work": 0}
    assert calc.group_paid_status(group, 1, "2027-03")["status"] == "paid"  # nobody in class: nothing owed


# --- Expenses -------------------------------------------------------------------

def test_expense_spread_over_a_year():
    """A ₪1,200 Zoom subscription paid 10 Oct 2026 for 12 months: ₪100 a month Oct 2026 - Sep 2027."""
    data = empty()
    data["Expenses"] = [{"id": 1, "date": "2026-10-10", "amount": 1200, "months": 12},
                        {"id": 2, "date": "2026-10-20", "amount": 50, "months": 1}]
    assert calc.expenses_month(data, "2026-10") == {"cost": 150, "paid": 1250}
    assert calc.expenses_month(data, "2027-09") == {"cost": 100, "paid": 0}
    assert calc.expenses_month(data, "2027-10") == {"cost": 0, "paid": 0}
    assert calc.expense_months(data["Expenses"][1]) == ["2026-10"]
