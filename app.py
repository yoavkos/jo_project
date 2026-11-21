"""Flask app: the pages of Income Tracker."""
from flask import Flask, abort, redirect, render_template, request

import calc
import classes
import forms
import report
import storage
import summaries
from common import METHODS, RECEIPTS, describe_payments, find, payment_defaults, setting, this_month
from forms import FormError
from i18n import format_date, format_money, format_month, format_percent, translate

app = Flask(__name__)
app.register_blueprint(classes.bp)
app.register_blueprint(summaries.bp)
app.register_blueprint(report.bp)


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
    """Home: the yearly threshold, this month, prepaid and owed, and what needs attention."""
    data = storage.read_all()
    month = this_month()
    limit = setting(data, "threshold", calc.THRESHOLD)
    include_cash = bool(setting(data, "include_cash", False))
    received = calc.received(data, month)
    salary_row = next((row for row in data["Salary"] if row["month"] == month), None)
    salary_net = salary_row["net"] if salary_row else 0
    pending = [p for p in calc.business_payments(data) if p["receipt"] == "pending"]
    out_of_lessons = [c for c in data["Clients"] if c["active"] and calc.lessons_left(data, c["id"]) <= 0
                      and any(p["client_id"] == c["id"] for p in data["Packages"])]
    return render_template(
        "dashboard.html", month_value=month, threshold=calc.threshold(data, month, limit, include_cash),
        include_cash=include_cash, earned=calc.earned(data, month), received=received,
        cash=round(received["total"] - calc.received(data, month, include_cash=False)["total"], 2),
        salary_net=salary_net, salary_missing=salary_row is None, total=round(received["total"] + salary_net, 2),
        prepaid=calc.prepaid(data, month)["total"], owed=calc.owed(data), pending_count=len(pending),
        out_of_lessons=out_of_lessons)


@app.route("/receipts")
def receipts():
    """Business payments still waiting for a receipt, oldest first."""
    data = storage.read_all()
    pending = [p for p in calc.business_payments(data) if p["receipt"] == "pending"]
    return render_template("receipts.html", payments=describe_payments(data, sorted(pending, key=lambda p: p["date"])))


@app.post("/receipts/<sheet>/<int:row_id>")
def receipt_issued(sheet, row_id):
    """Mark one payment as 'receipt issued', with an optional receipt number."""
    if sheet not in ("Packages", "ClassPayments"):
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


# --- Private lessons ----------------------------------------------------------

@app.route("/lessons", methods=["GET", "POST"])
def lessons():
    """All clients with the lessons they have left, and a form to add a client."""
    error = None
    if request.method == "POST":
        try:
            client_id = storage.add("Clients", {**client_form(), "active": True})
            return redirect(f"/lessons/client/{client_id}")
        except FormError as problem:
            error = problem.key
    data = storage.read_all()
    clients = [{**client, "left": calc.lessons_left(data, client["id"])}
               for client in sorted(data["Clients"], key=lambda c: (not c["active"], c["name"].lower()))]
    return render_template("lessons.html", clients=clients, error=error, form=request.form)


@app.route("/lessons/month", methods=["GET", "POST"])
def lessons_month():
    """Type the number of lessons each client had in a month."""
    try:
        month = forms.month(request.values)
    except FormError:
        month = this_month()
    data = storage.read_all()
    existing = {row["client_id"]: row for row in data["Lessons"] if row["month"] == month}
    clients = sorted((c for c in data["Clients"] if c["active"] or c["id"] in existing),
                     key=lambda c: c["name"].lower())
    error = None
    if request.method == "POST":
        try:
            counts = {c["id"]: forms.count(request.form, f"client-{c['id']}", allow_zero=True) for c in clients}
            save_month_lessons(month, counts, existing)
            return redirect(f"/lessons/month?month={month}&saved=1")
        except FormError as problem:
            error = problem.key
    rows = [{"client": c, **calc.client_month(data, c["id"], month)} for c in clients]
    return render_template("lessons_month.html", month_value=month, rows=rows, error=error,
                           saved=request.args.get("saved"), previous=calc.add_months(month, -1),
                           next=calc.add_months(month, 1))


def save_month_lessons(month, counts, existing):
    """Add, change or remove each client's lessons row for the month, in one save."""
    with storage.batch():
        for client_id, count in counts.items():
            row = existing.get(client_id)
            if count and row:
                if row["count"] != count:
                    storage.update("Lessons", row["id"], {"count": count})
            elif count:
                storage.add("Lessons", {"client_id": client_id, "month": month, "count": count})
            elif row:
                storage.delete("Lessons", row["id"])


@app.route("/lessons/client/<int:client_id>", methods=["GET", "POST"])
def client_page(client_id):
    """One client: details, packages with lessons used and left, and month-by-month history."""
    data = storage.read_all()
    client = find(data["Clients"], client_id)
    error = None
    if request.method == "POST":
        try:
            if request.form.get("action") == "client":
                storage.update("Clients", client_id, {**client_form(), "active": bool(request.form.get("active"))})
            else:
                storage.add("Packages", {**package_form(), "client_id": client_id})
            return redirect(f"/lessons/client/{client_id}")
        except FormError as problem:
            error = problem.key
    used = calc.used_per_package(data)
    packages = [{**p, "used": used.get(p["id"], 0), "left": p["lessons"] - used.get(p["id"], 0)}
                for p in sorted(data["Packages"], key=lambda p: p["date"]) if p["client_id"] == client_id]
    months = sorted({row["month"] for row in data["Lessons"] if row["client_id"] == client_id}, reverse=True)
    history = [{"month": m, **calc.client_month(data, client_id, m)} for m in months]
    form = request.form if error else payment_defaults()
    return render_template("client.html", client=client, packages=packages, history=history,
                           left=calc.lessons_left(data, client_id), error=error, form=form)


@app.post("/lessons/client/<int:client_id>/delete")
def client_delete(client_id):
    """Delete a client who has no packages or lessons yet."""
    data = storage.read_all()
    find(data["Clients"], client_id)
    if any(row["client_id"] == client_id for row in data["Packages"] + data["Lessons"]):
        return render_template("message.html", key="error_client_has_records"), 409
    storage.delete("Clients", client_id)
    return redirect("/lessons")


@app.route("/lessons/package/<int:package_id>", methods=["GET", "POST"])
def package_edit(package_id):
    """Edit one package."""
    package = find(storage.read("Packages"), package_id)
    error = None
    if request.method == "POST":
        try:
            storage.update("Packages", package_id, package_form())
            return redirect(f"/lessons/client/{package['client_id']}")
        except FormError as problem:
            error = problem.key
    form = request.form if request.method == "POST" else package
    return render_template("package_edit.html", package=package, error=error, form=form)


@app.post("/lessons/package/<int:package_id>/delete")
def package_delete(package_id):
    """Delete one package."""
    package = find(storage.read("Packages"), package_id)
    storage.delete("Packages", package_id)
    return redirect(f"/lessons/client/{package['client_id']}")


def client_form():
    """Read and check the client form."""
    return {"name": forms.text(request.form, "name", required=True),
            "phone": forms.text(request.form, "phone"), "note": forms.text(request.form, "note")}


def package_form():
    """Read and check the package form."""
    return {"date": forms.date(request.form), "lessons": forms.count(request.form, "lessons"),
            "price": forms.amount(request.form, "price"), "method": forms.choice(request.form, "method", METHODS),
            "receipt": forms.choice(request.form, "receipt", RECEIPTS),
            "receipt_no": forms.text(request.form, "receipt_no"), "note": forms.text(request.form, "note")}
