"""Expenses: what the business spends — one-time, or spread over months (a yearly subscription)."""
from datetime import date

from flask import Blueprint, redirect, render_template, request

import calc
import forms
import storage
from common import find, json_save, this_month
from forms import FormError

bp = Blueprint("expenses", __name__, url_prefix="/expenses")
CATEGORIES = ["materials", "software", "equipment", "travel", "phone", "training", "marketing", "other"]
EXPENSE_METHODS = ["card", "bit", "paybox", "transfer", "cash", "cheque"]


@bp.route("/")
def index():
    """The expenses counted in one month, with the month's cost, money paid, and the year so far."""
    try:
        month = forms.month(request.args)
    except FormError:
        month = this_month()
    data = storage.read_all()
    rows = []
    for expense in sorted(data["Expenses"], key=lambda e: (e["date"], e["id"]), reverse=True):
        months = calc.expense_months(expense)
        if month in months:
            rows.append({**expense, "share": round(calc.expense_share(expense, month), 2),
                         "part": months.index(month) + 1, "parts": len(months)})
    year_months = calc.months_between(f"{month[:4]}-01", month)
    return render_template("expenses.html", rows=rows, month_value=month, totals=calc.expenses_month(data, month),
                           year_cost=round(sum(calc.expenses_month(data, m)["cost"] for m in year_months), 2),
                           previous=calc.add_months(month, -1), next=calc.add_months(month, 1))


@bp.route("/dialog")
def dialog():
    """Add or edit an expense."""
    expense = (find(storage.read("Expenses"), int(request.args["id"])) if request.args.get("id")
               else {"date": date.today().isoformat(), "months": 1, "invoice": True})
    return render_template("dialog_expense.html", expense=expense, categories=CATEGORIES, expense_methods=EXPENSE_METHODS)


@bp.post("/save")
def save():
    """Add or update an expense."""
    def do_save():
        spread = bool(request.form.get("spread"))
        row = {"name": forms.text(request.form, "name", required=True), "description": forms.text(request.form, "description"),
               "date": forms.date(request.form), "amount": forms.amount(request.form, "amount"),
               "category": forms.choice(request.form, "category", CATEGORIES),
               "method": forms.choice(request.form, "method", EXPENSE_METHODS),
               "months": forms.count(request.form, "months") if spread else 1,
               "invoice": bool(request.form.get("invoice"))}
        if row["months"] > 60:
            raise FormError("error_months")
        expense_id = request.form.get("id", type=int)
        if expense_id:
            find(storage.read("Expenses"), expense_id)
            storage.update("Expenses", expense_id, row)
        else:
            storage.add("Expenses", row)
    return json_save(do_save)


@bp.post("/<int:expense_id>/delete")
def delete(expense_id):
    """Delete an expense."""
    find(storage.read("Expenses"), expense_id)
    storage.delete("Expenses", expense_id)
    return redirect(request.referrer or "/expenses/")
