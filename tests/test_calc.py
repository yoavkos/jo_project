"""Tests for calc.py, built on the examples in SPEC.md sections 4.4 and 5.4."""
import pytest

import calc


def empty():
    """Return data with every sheet calc reads, all empty."""
    return {sheet: [] for sheet in ("Packages", "Lessons", "Semesters", "Groups", "Enrollments", "ClassPayments", "Salary")}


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


@pytest.fixture
def group():
    """SPEC 5.4: ₪1,000 per child for Sep-Jan; ₪600 by Bit in Sep, ₪400 cash in Nov."""
    data = empty()
    data["Semesters"] = [{"id": 1, "name": "Sem 1", "start": "2026-09", "end": "2027-01"}]
    data["Groups"] = [{"id": 1, "semester_id": 1, "school_id": 1, "price": 1000}]
    data["Enrollments"] = [{"id": 1, "group_id": 1, "start": None, "price": 1000}]
    data["ClassPayments"] = [
        {"id": 1, "enrollment_id": 1, "date": "2026-09-05", "amount": 600, "method": "bit", "receipt": "issued"},
        {"id": 2, "enrollment_id": 1, "date": "2026-11-10", "amount": 400, "method": "cash", "receipt": "none"},
    ]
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


def test_group_earned_spread_over_semester(group):
    """₪1,000 over five months is ₪200 each month, and nothing outside the semester."""
    for month in calc.months_between("2026-09", "2027-01"):
        assert calc.earned(group, month)["classes"] == 200
    assert calc.earned(group, "2027-02")["classes"] == 0


def test_group_in_october_prepaid_200_balance_400(group):
    """In October: paid 600, earned 400, so 200 prepaid; 400 still to pay."""
    group["ClassPayments"].pop()  # before the November payment
    assert calc.prepaid(group, "2026-10")["classes"] == 200
    assert calc.balance(group, group["Enrollments"][0]) == 400
    assert calc.owed(group) == 400


def test_payment_status(group):
    """Status moves from unpaid to partial to paid."""
    child = group["Enrollments"][0]
    payments = group["ClassPayments"]
    group["ClassPayments"] = []
    assert calc.payment_status(group, child) == "unpaid"
    group["ClassPayments"] = payments[:1]
    assert calc.payment_status(group, child) == "partial"
    group["ClassPayments"] = payments
    assert calc.payment_status(group, child) == "paid"
    assert calc.owed(group) == 0


def test_joining_in_november_pays_three_fifths(group):
    """SPEC 5.2: joining in Nov leaves 3 of 5 months, so ₪600; earned ₪200 Nov-Jan only."""
    semester = group["Semesters"][0]
    assert calc.proportional_price(1000, semester, "2026-11") == 600
    group["Enrollments"] = [{"id": 2, "group_id": 1, "start": "2026-11", "price": 600}]
    assert calc.earned(group, "2026-10")["classes"] == 0
    assert calc.earned(group, "2026-11")["classes"] == 200


def test_proportional_price_rounds_to_whole_shekels():
    """₪1,000 x 2/3 rounds to ₪667."""
    semester = {"start": "2026-11", "end": "2027-01"}
    assert calc.proportional_price(1000, semester, "2026-12") == 667


def test_business_payments_link_back_to_their_rows(group, dana):
    """Both kinds of payment are listed, each with the sheet and id it came from."""
    data = {**group, "Packages": dana["Packages"]}
    payments = calc.business_payments(data)
    assert [(p["sheet"], p["id"], p["amount"], p["source"]) for p in payments] == [
        ("Packages", 1, 1500, "private"), ("ClassPayments", 1, 600, "classes"), ("ClassPayments", 2, 400, "classes")]


def test_group_month(group):
    """In November the group has 1 child, earns ₪200 and received the ₪400 cash payment."""
    assert calc.group_month(group, 1, "2026-11") == {"children": 1, "earned": 200, "received": 400}
    assert calc.group_month(group, 1, "2027-03") == {"children": 0, "earned": 0, "received": 0}


def test_received_by_method(group, dana):
    """Each method adds up its own payments in the month."""
    dana["Packages"][0]["date"] = "2026-09-20"
    data = {**group, "Packages": dana["Packages"]}
    assert calc.received_by_method(data, "2026-09") == {"bit": 2100}
    assert calc.received_by_method(data, "2026-11") == {"cash": 400}


def test_month_and_year_totals(group):
    """November: earned 200, received 400 all cash, plus salary; the year adds up its months."""
    group["Salary"] = [{"id": 1, "month": "2026-11", "net": 9000}]
    assert calc.month_totals(group, "2026-11") == {"month": "2026-11", "earned": 200, "received": 400,
                                                   "cash": 400, "salary": 9000, "total": 9400}
    rows, totals = calc.year_totals(group, "2026")
    assert len(rows) == 12
    assert totals == {"earned": 800, "received": 1000, "cash": 400, "salary": 9000, "total": 10000}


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
    data["ClassPayments"] = [{"id": 1, "enrollment_id": 1, "date": "2026-03-01", "amount": 96_000,
                              "method": "transfer", "receipt": "issued"}]
    status = calc.threshold(data, "2026-11")
    assert status == {"received": 96_000, "limit": 120_000, "percent": 80.0, "room_left": 24_000,
                      "months_left": 2, "safe_monthly": 12_000, "level": "orange"}


@pytest.mark.parametrize("amount, level", [(95_000, "green"), (114_000, "red"), (130_000, "red")])
def test_threshold_levels_and_over_the_limit(amount, level):
    """Green under 80%, red from 95%; over the limit there is no room left."""
    data = empty()
    data["ClassPayments"] = [{"id": 1, "enrollment_id": 1, "date": "2026-01-01", "amount": amount,
                              "method": "bit", "receipt": "issued"}]
    status = calc.threshold(data, "2026-12")
    assert status["level"] == level
    assert status["room_left"] == max(0, 120_000 - amount)
