"""Flask app: the pages of Income Tracker."""
from flask import Flask, abort, redirect, render_template, request

import calc
import classes
import expenses
import forms
import private
import report
import storage
import summaries
from common import METHODS, RECEIPTS, describe_payments, find, setting, tracked_month
from forms import FormError
from i18n import format_date, format_money, format_month, format_percent, translate

app = Flask(__name__)
app.register_blueprint(private.bp)
app.register_blueprint(classes.bp)
app.register_blueprint(summaries.bp)
app.register_blueprint(report.bp)
app.register_blueprint(expenses.bp)


def language():
    """Return the chosen UI language, saved in the Settings sheet."""
    return storage.get_setting("language", "en")


@app.context_processor
def add_helpers():
    """Give every page t(), money(), month(), the option lists and the current language."""
    lang = language()
    return {
        "t": lambda key: translate(lang, key),
        "money": lambda amount: format_money(lang, amount),
        "month": lambda value: format_month(lang, value),
        "day": lambda value: format_date(lang, value),
        "percent": lambda value: format_percent(lang, value),
        "lang": lang,
        "methods": METHODS,
        "receipts": RECEIPTS,
        "days": classes.DAYS,
    }


@app.errorhandler(storage.FileOpenError)
def file_open(error):
    """Ask the user to close income.xlsx in Excel."""
    return render_template("message.html", key="file_open"), 409


@app.errorhandler(404)
def not_found(error):
    """A translated 'not found' page instead of the default English one."""
    return render_template("message.html", key="not_found"), 404


@app.route("/settings", methods=["GET", "POST"])
def settings():
    """Yearly threshold, whether cash counts toward it, and the language."""
    data = storage.read_all()
    error = saved = None
    if request.method == "POST":
        try:
            values = {"threshold": forms.amount(request.form, "threshold"),
                      "include_cash": bool(request.form.get("include_cash")),
                      "language": forms.choice(request.form, "language", ["en", "fr"])}
            with storage.batch():
                for key, value in values.items():
                    storage.set_setting(key, value)
            return redirect("/settings?saved=1")
        except FormError as problem:
            error = problem.key
    current = {"threshold": setting(data, "threshold", calc.THRESHOLD),
               "include_cash": bool(setting(data, "include_cash", False)),
               "language": setting(data, "language", "en")}
    return render_template("settings.html", current=current, error=error, saved=request.args.get("saved"),
                           data_folder=storage.workbook_path().parent)


@app.route("/")
def dashboard():
    """Home: where the year stands against the threshold, and how this month looks. Nothing to click."""
    data = storage.read_all()
    month = tracked_month()
    limit = setting(data, "threshold", calc.THRESHOLD)
    include_cash = bool(setting(data, "include_cash", False))
    waiting = [p for p in calc.business_payments(data) if p["receipt"] == "pending"]
    return render_template("dashboard.html", month_value=month, include_cash=include_cash,
                           threshold=calc.threshold(data, month, limit, include_cash),
                           totals=calc.month_totals(data, month), earned=calc.earned(data, month),
                           expenses=calc.expenses_month(data, month), prepaid=calc.prepaid(data, month),
                           owed=calc.owed(data), waiting=len(waiting))


@app.route("/receipts")
def receipts():
    """Business payments still waiting for a receipt, oldest first."""
    data = storage.read_all()
    pending = [p for p in calc.business_payments(data) if p["receipt"] == "pending"]
    return render_template("receipts.html", payments=describe_payments(data, sorted(pending, key=lambda p: p["date"])))


@app.post("/receipts/<sheet>/<int:row_id>")
def receipt_issued(sheet, row_id):
    """Mark one payment as 'receipt issued', with an optional receipt number."""
    if sheet not in ("Packages", "Lessons", "Enrollments"):
        abort(404)
    find(storage.read(sheet), row_id)
    storage.update(sheet, row_id, {"receipt": "issued", "receipt_no": forms.text(request.form, "receipt_no")})
    return redirect("/receipts")


@app.route("/language/<lang>")
def set_language(lang):
    """Switch the UI language and go back to the same page."""
    if lang in ("en", "fr"):
        storage.set_setting("language", lang)
    return redirect(request.referrer or "/")


# --- Salary -------------------------------------------------------------------

@app.route("/salary", methods=["GET", "POST"])
def salary():
    """List salary months and add one; ask before replacing an existing month."""
    error = replace = None
    if request.method == "POST":
        try:
            row = salary_form()
            existing = salary_for_month(row["month"])
            if existing and not request.form.get("replace"):
                replace = row
            else:
                if existing:
                    storage.update("Salary", existing["id"], row)
                else:
                    storage.add("Salary", row)
                return redirect("/salary")
        except FormError as problem:
            error = problem.key
    rows = sorted(storage.read("Salary"), key=lambda row: row["month"], reverse=True)
    return render_template("salary.html", rows=rows, error=error, replace=replace, form=request.form)


@app.route("/salary/<int:row_id>", methods=["GET", "POST"])
def salary_edit(row_id):
    """Edit one salary month."""
    row = find(storage.read("Salary"), row_id)
    error = None
    if request.method == "POST":
        try:
            changes = salary_form()
            other = salary_for_month(changes["month"])
            if other and other["id"] != row_id:
                raise FormError("error_month_taken")
            storage.update("Salary", row_id, changes)
            return redirect("/salary")
        except FormError as problem:
            error = problem.key
    form = request.form if request.method == "POST" else row
    return render_template("salary_edit.html", row=row, error=error, form=form)


@app.post("/salary/<int:row_id>/delete")
def salary_delete(row_id):
    """Delete one salary month."""
    find(storage.read("Salary"), row_id)
    storage.delete("Salary", row_id)
    return redirect("/salary")


def salary_form():
    """Read and check the salary form."""
    return {"month": forms.month(request.form), "net": forms.amount(request.form, "net"),
            "note": forms.text(request.form, "note")}


def salary_for_month(month):
    """Return the salary row for this month, or None."""
    return next((row for row in storage.read("Salary") if row["month"] == month), None)
