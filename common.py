"""Small helpers shared by all pages."""
from datetime import date

from flask import abort

METHODS = ["bit", "paybox", "transfer", "cheque", "cash"]
RECEIPTS = ["pending", "issued", "none"]


def this_month():
    """Return the current month as 'YYYY-MM'."""
    return date.today().strftime("%Y-%m")


def find(rows, row_id):
    """Return the row with this id, or stop with 'not found'."""
    return next((row for row in rows if row["id"] == row_id), None) or abort(404)


def setting(data, key, default):
    """Return a setting from already-read data (see storage.read_all), or default."""
    return next((row["value"] for row in data["Settings"] if row["key"] == key), default)


def payment_defaults():
    """Starting values for a new payment form: today, receipt pending."""
    return {"date": date.today().isoformat(), "receipt": "pending"}
