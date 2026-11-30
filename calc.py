"""Money logic. Pure functions: they get rows (dicts) and return numbers, no Excel, no pages.

Dates are 'YYYY-MM-DD' strings and months are 'YYYY-MM' strings.
`data` is a dict of sheet name -> list of rows, as storage.read() returns them.
"""
import calendar
from datetime import date as Date

THRESHOLD = 120_000


# --- Months -------------------------------------------------------------------

def months_between(start, end):
    """Return every month from start to end, both included: ['2026-09', ..., '2027-01']."""
    year, month = map(int, start.split("-"))
    months = []
    while f"{year:04}-{month:02}" <= end:
        months.append(f"{year:04}-{month:02}")
        year, month = (year + 1, 1) if month == 12 else (year, month + 1)
    return months


def add_months(month, count):
    """Move a month forward (or back, with a negative count): add_months('2026-12', 1) == '2027-01'."""
    year, number = map(int, month.split("-"))
    total = year * 12 + number - 1 + count
    return f"{total // 12:04}-{total % 12 + 1:02}"


# --- Private lessons ----------------------------------------------------------

def allocate_lessons(data):
    """Say what each lesson was worth, in date order.

    Lessons paid on the spot keep their own price (spot=True). Lessons from a package are taken
    from the client's packages, oldest package first; lessons with no package left get
    package_id None and price 0. Returns one row per (lesson, package) with month, count and price.
    """
    left = {}  # package id -> lessons not used yet
    packages_of = {}  # client id -> packages, oldest first
    for package in sorted(data["Packages"], key=lambda p: (p["date"], p["id"])):
        left[package["id"]] = package["lessons"]
        packages_of.setdefault(package["client_id"], []).append(package)

    allocations = []
    for lesson in sorted(data["Lessons"], key=lambda l: (l["date"], l["id"])):
        if lesson["kind"] == "spot":
            allocations.append(_allocation(lesson, None, lesson["count"], lesson["price"], spot=True))
            continue
        to_place = lesson["count"]
        for package in packages_of.get(lesson["client_id"], []):
            used = min(to_place, left[package["id"]])
            if used:
                left[package["id"]] -= used
                to_place -= used
                allocations.append(_allocation(lesson, package["id"], used, package["price"]))
        if to_place:
            allocations.append(_allocation(lesson, None, to_place, 0))
    return allocations


def _allocation(lesson, package_id, count, price, spot=False):
    """Build one allocation row."""
    return {"month": lesson["date"][:7], "client_id": lesson["client_id"], "lesson_id": lesson["id"],
            "package_id": package_id, "count": count, "price": price, "spot": spot}


def lessons_left(data, client_id, until_month="9999-12"):
    """Lessons left at the end of until_month in the client's packages bought by then."""
    used = used_per_package(data, until_month)
    return sum(p["lessons"] - used.get(p["id"], 0) for p in _packages_by(data, until_month)
               if p["client_id"] == client_id)


def client_month(data, client_id, month):
    """One client's month: lessons, their value, lessons with no package, and lessons left after it."""
    rows = [a for a in allocate_lessons(data) if a["client_id"] == client_id and a["month"] == month]
    return {
        "count": sum(a["count"] for a in rows),
        "amount": round(sum(a["count"] * a["price"] for a in rows), 2),
        "unpaid": sum(a["count"] for a in rows if a["package_id"] is None and not a["spot"]),
        "left": lessons_left(data, client_id, month),
    }


def used_per_package(data, until_month="9999-12"):
    """Return package id -> lessons used up to and including until_month."""
    used = {}
    for row in allocate_lessons(data):
        if row["package_id"] and row["month"] <= until_month:
            used[row["package_id"]] = used.get(row["package_id"], 0) + row["count"]
    return used


def _packages_by(data, until_month):
    """Return the packages bought up to the end of until_month."""
    return [p for p in data["Packages"] if p["date"][:7] <= until_month]


# --- Classes ------------------------------------------------------------------
# A child's price is spread over their days in class: from their start date (the semester start
# by default) to the semester end, both included (SPEC 5.2, 5.3).

def days_between(start, end):
    """Days from start to end, both included: days_between('2026-09-01', '2026-09-30') == 30."""
    return (Date.fromisoformat(end) - Date.fromisoformat(start)).days + 1


def month_bounds(month):
    """First and last day of a month: ('2027-02-01', '2027-02-28')."""
    year, number = map(int, month.split("-"))
    return f"{month}-01", f"{month}-{calendar.monthrange(year, number)[1]:02}"


def proportional_price(semester, start):
    """Price for a child starting on `start`: the semester price times the share of its days left, to ₪1."""
    start = max(start, semester["start"])
    if start > semester["end"]:
        return 0
    return round(semester["price"] * days_between(start, semester["end"])
                 / days_between(semester["start"], semester["end"]))


def class_period(data, enrollment):
    """First and last day a child is in class for this enrollment."""
    semester = _by_id(data["Semesters"], enrollment["semester_id"])
    return enrollment["start"] or semester["start"], semester["end"]


def _class_earned_between(data, enrollment, first, last):
    """How much of the child's price was earned on the days from first to last."""
    start, end = class_period(data, enrollment)
    overlap_start, overlap_end = max(start, first), min(end, last)
    if overlap_start > overlap_end:
        return 0
    return enrollment["price"] * days_between(overlap_start, overlap_end) / days_between(start, end)


def class_earned(data, enrollment, month):
    """What a child's enrollment earned in one month."""
    return _class_earned_between(data, enrollment, *month_bounds(month))


def in_class(data, enrollment, month):
    """True if the child is in class on at least one day of the month."""
    start, end = class_period(data, enrollment)
    first, last = month_bounds(month)
    return start <= last and end >= first


def paid(data, enrollment_id, until_month="9999-12"):
    """Total paid for an enrollment up to the end of until_month."""
    return sum(p["amount"] for p in data["ClassPayments"]
               if p["enrollment_id"] == enrollment_id and p["date"][:7] <= until_month)


def balance(data, enrollment):
    """What the parent still owes for this enrollment (never below 0)."""
    return max(0, enrollment["price"] - paid(data, enrollment["id"]))


def payment_status(data, enrollment):
    """'paid', 'partial' or 'unpaid'."""
    amount = paid(data, enrollment["id"])
    if amount >= enrollment["price"]:
        return "paid"
    return "partial" if amount > 0 else "unpaid"


def group_of_enrollment(data, enrollment):
    """The group id of an enrollment (through its semester)."""
    return _by_id(data["Semesters"], enrollment["semester_id"])["group_id"]


def _by_id(rows, row_id):
    """Return the row with this id."""
    return next(row for row in rows if row["id"] == row_id)


# --- Earned, received, prepaid, owed -------------------------------------------

def earned(data, month):
    """Value of the work done in a month: {'private': ..., 'classes': ..., 'total': ...}."""
    private = sum(row["count"] * row["price"] for row in allocate_lessons(data) if row["month"] == month)
    classes = sum(class_earned(data, e, month) for e in data["Enrollments"])
    return _split(private, classes)


def business_payments(data):
    """Every business payment in one list: packages, lessons paid on the spot, and class payments.

    Each keeps the sheet and id of the row it came from, so pages can link back to it.
    """
    packages = [{"date": p["date"], "amount": p["lessons"] * p["price"], "method": p["method"],
                 "receipt": p["receipt"], "receipt_no": p.get("receipt_no"), "source": "private",
                 "sheet": "Packages", "id": p["id"]} for p in data["Packages"]]
    spot = [{"date": l["date"], "amount": l["count"] * l["price"], "method": l["method"],
             "receipt": l["receipt"], "receipt_no": l.get("receipt_no"), "source": "private",
             "sheet": "Lessons", "id": l["id"]} for l in data["Lessons"] if l["kind"] == "spot"]
    classes = [{"date": p["date"], "amount": p["amount"], "method": p["method"],
                "receipt": p["receipt"], "receipt_no": p.get("receipt_no"), "source": "classes",
                "sheet": "ClassPayments", "id": p["id"]} for p in data["ClassPayments"]]
    return packages + spot + classes


def received(data, month, include_cash=True):
    """Money that came in during a month: {'private': ..., 'classes': ..., 'total': ...}."""
    totals = {"private": 0, "classes": 0}
    for payment in business_payments(data):
        if payment["date"][:7] == month and (include_cash or payment["method"] != "cash"):
            totals[payment["source"]] += payment["amount"]
    return _split(totals["private"], totals["classes"])


def prepaid(data, until_month):
    """Money received for work not done yet, at the end of until_month."""
    used = used_per_package(data, until_month)
    private = sum((p["lessons"] - used.get(p["id"], 0)) * p["price"] for p in _packages_by(data, until_month))
    last_day = month_bounds(until_month)[1]
    classes = sum(max(0, paid(data, e["id"], until_month) - _class_earned_between(data, e, "0000-01-01", last_day))
                  for e in data["Enrollments"])
    return _split(private, classes)


def owed(data):
    """What parents still owe for classes."""
    return round(sum(balance(data, e) for e in data["Enrollments"]), 2)


def group_month(data, group_id, month):
    """One group's month: children in class, value earned, and money received from its parents."""
    enrollments = [e for e in data["Enrollments"] if group_of_enrollment(data, e) == group_id]
    ids = {e["id"] for e in enrollments}
    return {
        "children": sum(1 for e in enrollments if in_class(data, e, month)),
        "earned": round(sum(class_earned(data, e, month) for e in enrollments), 2),
        "received": round(sum(p["amount"] for p in data["ClassPayments"]
                              if p["enrollment_id"] in ids and p["date"][:7] == month), 2),
    }


def received_by_method(data, month):
    """Money received in a month per payment method: {'bit': 600, ...}."""
    totals = {}
    for payment in business_payments(data):
        if payment["date"][:7] == month:
            totals[payment["method"]] = round(totals.get(payment["method"], 0) + payment["amount"], 2)
    return totals


def month_totals(data, month):
    """A month in one row: business earned and received, cash part, salary, and everything received."""
    received_all = received(data, month)["total"]
    salary = sum(row["net"] for row in data["Salary"] if row["month"] == month)
    return {
        "month": month,
        "earned": earned(data, month)["total"],
        "received": received_all,
        "cash": round(received_all - received(data, month, include_cash=False)["total"], 2),
        "salary": salary,
        "total": round(received_all + salary, 2),
    }


def year_totals(data, year):
    """Twelve month rows of a year and their sum."""
    rows = [month_totals(data, f"{year}-{number:02}") for number in range(1, 13)]
    keys = ("earned", "received", "cash", "salary", "total")
    return rows, {key: round(sum(row[key] for row in rows), 2) for key in keys}


def cumulative_received(data, year, include_cash=False):
    """Money received from January up to each month of the year (the threshold line)."""
    running, points = 0, []
    for number in range(1, 13):
        running += received(data, f"{year}-{number:02}", include_cash)["total"]
        points.append(round(running, 2))
    return points


def period_months(kind, year, number=1):
    """Months of a period: ('month', 2026, 11), ('quarter', 2026, 4) or ('year', 2026)."""
    if kind == "month":
        first, length = number, 1
    elif kind == "quarter":
        first, length = (number - 1) * 3 + 1, 3
    else:
        first, length = 1, 12
    return [f"{year}-{m:02}" for m in range(first, first + length)]


def receipt_table(payments, methods, receipts):
    """Totals per payment method (rows) and receipt status (columns), with row, column and grand totals."""
    cells = {(m, r): 0 for m in methods for r in receipts}
    for p in payments:
        cells[(p["method"], p["receipt"])] += p["amount"]
    rows = [{"method": m, "cells": [round(cells[(m, r)], 2) for r in receipts],
             "total": round(sum(cells[(m, r)] for r in receipts), 2)} for m in methods]
    columns = [round(sum(cells[(m, r)] for m in methods), 2) for r in receipts]
    return {"rows": rows, "columns": columns, "total": round(sum(columns), 2)}


def _split(private, classes):
    """Round the two parts and add their total."""
    private, classes = round(private, 2), round(classes, 2)
    return {"private": private, "classes": classes, "total": round(private + classes, 2)}


# --- Threshold ----------------------------------------------------------------

def threshold(data, current_month, limit=THRESHOLD, include_cash=False):
    """Where the year stands against the yearly limit, as of current_month."""
    year = current_month[:4]
    total = round(sum(p["amount"] for p in business_payments(data)
                      if p["date"][:4] == year and (include_cash or p["method"] != "cash")), 2)
    percent = total / limit * 100
    room_left = max(0, limit - total)
    months_left = 12 - int(current_month[5:]) + 1  # this month counts as left
    return {
        "received": total,
        "limit": limit,
        "percent": round(percent, 1),
        "room_left": round(room_left, 2),
        "months_left": months_left,
        "safe_monthly": round(room_left / months_left),  # a guide figure: whole shekels
        "level": "green" if percent < 80 else "orange" if percent < 95 else "red",
    }
