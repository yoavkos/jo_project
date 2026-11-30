"""Summary pages: one month, one year, and the cash table."""
import re

from flask import Blueprint, render_template, request

import calc
import forms
import storage
from common import METHODS, describe_payments, find, setting, this_month
from forms import FormError
from i18n import format_month

bp = Blueprint("summaries", __name__, url_prefix="/summary")


@bp.route("/month")
def month():
    """One month: private lessons by client, classes by group, payments by method, totals."""
    try:
        month_value = forms.month(request.args)
    except FormError:
        month_value = this_month()
    data = storage.read_all()
    client_ids = {row["client_id"] for row in data["Lessons"] if row["date"][:7] == month_value}
    private = sorted(({"client": find(data["Clients"], cid), **calc.client_month(data, cid, month_value)}
                      for cid in client_ids), key=lambda row: row["client"]["name"].lower())
    groups = []
    for group in data["Groups"]:
        row = calc.group_month(data, group["id"], month_value)
        if row["children"] or row["received"]:
            school = find(data["Schools"], group["school_id"])
            groups.append({"group": group, "school": school, **row, **calc.group_paid_status(data, group["id"], month_value)})
    groups.sort(key=lambda row: (row["school"]["name"].lower(), row["group"]["grades"].lower()))
    by_method = calc.received_by_method(data, month_value)
    return render_template("summary_month.html", month_value=month_value, private=private, groups=groups,
                           by_method=[(m, by_method[m]) for m in METHODS if m in by_method],
                           earned=calc.earned(data, month_value), received=calc.received(data, month_value),
                           totals=calc.month_totals(data, month_value), prepaid=calc.prepaid(data, month_value),
                           previous=calc.add_months(month_value, -1), next=calc.add_months(month_value, 1))


@bp.route("/year")
def year():
    """Twelve months of a year with totals, compared with the year before."""
    year_value = year_arg()
    data = storage.read_all()
    rows, totals = calc.year_totals(data, year_value)
    _, last_year = calc.year_totals(data, str(int(year_value) - 1))
    change = {key: {"diff": round(totals[key] - last_year[key], 2),
                    "percent": round((totals[key] - last_year[key]) / last_year[key] * 100, 1) if last_year[key] else None}
              for key in totals}
    return render_template("summary_year.html", year_value=year_value, rows=rows, totals=totals,
                           last_year=last_year, change=change)


@bp.route("/cash")
def cash():
    """Every cash payment of a year, with monthly and yearly totals."""
    year_value = year_arg()
    data = storage.read_all()
    payments = sorted((p for p in calc.business_payments(data)
                       if p["method"] == "cash" and p["date"][:4] == year_value), key=lambda p: p["date"])
    per_month = {}
    for p in payments:
        per_month[p["date"][:7]] = round(per_month.get(p["date"][:7], 0) + p["amount"], 2)
    return render_template("summary_cash.html", year_value=year_value, payments=describe_payments(data, payments),
                           per_month=sorted(per_month.items()), total=round(sum(per_month.values()), 2))


@bp.route("/charts")
def charts():
    """Stability chart (earned vs received per month) and threshold chart (running total vs limit)."""
    year_value = year_arg()
    data = storage.read_all()
    months = [f"{year_value}-{number:02}" for number in range(1, 13)]
    earned = [calc.earned(data, m) for m in months]
    worked = [e["total"] for e in earned if e["total"]]
    limit = setting(data, "threshold", calc.THRESHOLD)
    include_cash = bool(setting(data, "include_cash", False))
    return render_template(
        "summary_charts.html", year_value=year_value,
        labels=[format_month(setting(data, "language", "en"), m) for m in months],
        private=[e["private"] for e in earned], classes=[e["classes"] for e in earned],
        received=[calc.received(data, m)["total"] for m in months],
        average=round(sum(worked) / len(worked), 2) if worked else 0,
        cumulative=calc.cumulative_received(data, year_value, include_cash), limit=limit, include_cash=include_cash)


def year_arg():
    """The ?year= value if it is a 4-digit year, otherwise this year."""
    value = request.args.get("year", "")
    return value if re.fullmatch(r"\d{4}", value) else this_month()[:4]
