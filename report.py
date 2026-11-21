"""Accountant report: payments of a period by method and receipt status, and its Excel export."""
import os
import subprocess
import sys
from datetime import date

from flask import Blueprint, render_template, request
from openpyxl import Workbook
from openpyxl.styles import Font

import calc
import storage
from common import METHODS, RECEIPTS, describe_payments, setting
from i18n import format_month, translate
from paths import data_dir

bp = Blueprint("report", __name__, url_prefix="/report")
KINDS = ["month", "quarter", "year"]


@bp.route("/")
def page():
    """The report for the chosen period."""
    period = read_period()
    return render_template("report.html", **period, **build(storage.read_all(), period))


@bp.post("/export")
def export():
    """Save the report as its own Excel file in exports/ and show the folder."""
    period = read_period()
    data = storage.read_all()
    report = build(data, period)
    lang = setting(data, "language", "en")
    path = data_dir() / "exports" / f"report-{period['label_key']}.xlsx"
    path.parent.mkdir(exist_ok=True)
    try:
        write_excel(path, report, lang)
    except PermissionError:  # an earlier export with the same name is open in Excel
        return render_template("message.html", key="export_open"), 409
    reveal(path)
    return render_template("report.html", **period, **report, exported=path)


def read_period():
    """Read ?kind=&year=&number= with safe defaults (this month)."""
    today = date.today()
    kind = request.values.get("kind") if request.values.get("kind") in KINDS else "month"
    year = int(request.values["year"]) if request.values.get("year", "").isdigit() else today.year
    limit = {"month": 12, "quarter": 4, "year": 1}[kind]
    default = {"month": today.month, "quarter": (today.month - 1) // 3 + 1, "year": 1}[kind]
    raw = request.values.get("number", "")
    number = int(raw) if raw.isdigit() and 1 <= int(raw) <= limit else default
    months = calc.period_months(kind, year, number)
    label_key = {"month": months[0], "quarter": f"{year}-Q{number}", "year": str(year)}[kind]
    return {"kind": kind, "year": year, "number": number, "months": months, "label_key": label_key}


def build(data, period):
    """Payments of the period (oldest first) and the method x receipt table."""
    payments = sorted((p for p in calc.business_payments(data) if p["date"][:7] in period["months"]),
                      key=lambda p: p["date"])
    return {"payments": describe_payments(data, payments),
            "table": calc.receipt_table(payments, METHODS, RECEIPTS)}


def write_excel(path, report, lang):
    """Write two sheets: the totals table and the payment list, with headers in the chosen language."""
    t = lambda key: translate(lang, key)
    workbook = Workbook()
    summary = workbook.active
    summary.title = t("report_summary_sheet")
    summary.append([t("method")] + [t(f"receipt_{r}") for r in RECEIPTS] + [t("total")])
    for row in report["table"]["rows"]:
        summary.append([t(f"method_{row['method']}")] + row["cells"] + [row["total"]])
    summary.append([t("total")] + report["table"]["columns"] + [report["table"]["total"]])

    payments = workbook.create_sheet(t("payments"))
    payments.append([t("date"), t("payer"), t("source"), t("amount"), t("method"), t("receipt"), t("receipt_no")])
    for p in report["payments"]:
        payments.append([date.fromisoformat(p["date"]), p["payer"],
                         t("lessons") if p["source"] == "private" else t("classes"),
                         p["amount"], t(f"method_{p['method']}"), t(f"receipt_{p['receipt']}"), p["receipt_no"]])
        payments.cell(payments.max_row, 1).number_format = "DD/MM/YYYY"

    for sheet in (summary, payments):
        for cell in sheet[1]:
            cell.font = Font(bold=True)
        for column in sheet.columns:
            sheet.column_dimensions[column[0].column_letter].width = 18
    for cell in summary[summary.max_row]:
        cell.font = Font(bold=True)
    workbook.save(path)


def reveal(path):
    """Open the folder of the file in Finder (Mac) or Explorer (Windows), with the file selected."""
    if os.environ.get("INCOME_TRACKER_NO_REVEAL"):  # tests and checks: don't open windows
        return
    if sys.platform == "darwin":
        subprocess.Popen(["open", "-R", str(path)])
    elif sys.platform == "win32":
        subprocess.Popen(["explorer", "/select,", str(path)])
