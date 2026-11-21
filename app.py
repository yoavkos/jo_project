"""Flask app: the pages of Income Tracker."""
import math
import re

from flask import Flask, abort, redirect, render_template, request

import storage
from i18n import format_money, format_month, translate

app = Flask(__name__)


def language():
    """Return the chosen UI language, saved in the Settings sheet."""
    return storage.get_setting("language", "en")


@app.context_processor
def add_helpers():
    """Give every page t(), money(), month() and the current language."""
    lang = language()
    return {
        "t": lambda key: translate(lang, key),
        "money": lambda amount: format_money(lang, amount),
        "month": lambda value: format_month(lang, value),
        "lang": lang,
    }


@app.errorhandler(storage.FileOpenError)
def file_open(error):
    """Ask the user to close income.xlsx in Excel."""
    return render_template("message.html", key="file_open"), 409


@app.route("/")
def dashboard():
    """Show the home page."""
    return render_template("dashboard.html")


@app.route("/language/<lang>")
def set_language(lang):
    """Switch the UI language and go back to the same page."""
    if lang in ("en", "fr"):
        storage.set_setting("language", lang)
    return redirect(request.referrer or "/")


@app.route("/salary", methods=["GET", "POST"])
def salary():
    """List salary months and add one; ask before replacing an existing month."""
    error = replace = None
    if request.method == "POST":
        row, error = salary_form()
        if row:
            existing = salary_for_month(row["month"])
            if existing and not request.form.get("replace"):
                replace = row
            else:
                if existing:
                    storage.update("Salary", existing["id"], row)
                else:
                    storage.add("Salary", row)
                return redirect("/salary")
    rows = sorted(storage.read("Salary"), key=lambda row: row["month"], reverse=True)
    return render_template("salary.html", rows=rows, error=error, replace=replace, form=request.form)


@app.route("/salary/<int:row_id>", methods=["GET", "POST"])
def salary_edit(row_id):
    """Edit one salary month."""
    row = next((row for row in storage.read("Salary") if row["id"] == row_id), None) or abort(404)
    error = None
    if request.method == "POST":
        changes, error = salary_form()
        if changes:
            other = salary_for_month(changes["month"])
            if other and other["id"] != row_id:
                error = "error_month_taken"
            else:
                storage.update("Salary", row_id, changes)
                return redirect("/salary")
    form = request.form if request.method == "POST" else row
    return render_template("salary_edit.html", row=row, error=error, form=form)


@app.post("/salary/<int:row_id>/delete")
def salary_delete(row_id):
    """Delete one salary month."""
    try:
        storage.delete("Salary", row_id)
    except KeyError:
        abort(404)
    return redirect("/salary")


def salary_form():
    """Read and check the salary form; return (row, None) or (None, error key)."""
    month = request.form.get("month", "")
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month):
        return None, "error_month"
    try:
        net = float(request.form.get("net", ""))
    except ValueError:
        net = 0
    if not (math.isfinite(net) and net > 0):
        return None, "error_amount"
    net = int(net) if net.is_integer() else round(net, 2)
    note = request.form.get("note", "").strip() or None
    return {"month": month, "net": net, "note": note}, None


def salary_for_month(month):
    """Return the salary row for this month, or None."""
    return next((row for row in storage.read("Salary") if row["month"] == month), None)
