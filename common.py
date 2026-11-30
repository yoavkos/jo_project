"""Small helpers shared by all pages."""
from datetime import date

from flask import abort, jsonify

import storage
from forms import FormError
from i18n import translate

METHODS = ["bit", "paybox", "transfer", "cheque", "cash"]
RECEIPTS = ["pending", "issued", "none"]
FIRST_MONTH = "2027-01"  # the app tracks from 2027; 2026 entries only feed earned / prepaid (SPEC 12a)


def this_month():
    """Return the current month as 'YYYY-MM'."""
    return date.today().strftime("%Y-%m")


def tracked_month():
    """The month to show by default: this month, but never before January 2027."""
    return max(this_month(), FIRST_MONTH)


def find(rows, row_id):
    """Return the row with this id, or stop with 'not found'."""
    return next((row for row in rows if row["id"] == row_id), None) or abort(404)


def setting(data, key, default):
    """Return a setting from already-read data (see storage.read_all), or default."""
    return next((row["value"] for row in data["Settings"] if row["key"] == key), default)


def describe_payments(data, payments):
    """Add who paid and a link to where each payment is kept (payments from calc.business_payments)."""
    rows = []
    for p in payments:
        if p["sheet"] in ("Packages", "Lessons"):
            client_id = find(data[p["sheet"]], p["id"])["client_id"]
            payer = find(data["Clients"], client_id)["name"]
            link = f"/clients/{client_id}"
        else:
            enrollment = find(data["Enrollments"], find(data["ClassPayments"], p["id"])["enrollment_id"])
            payer = enrollment["child"]
            link = f"/classes/child/{enrollment['id']}"
        rows.append({**p, "payer": payer, "link": link})
    return rows


def json_save(save):
    """Run save() for a pop-up form and answer in JSON: {ok: true, ...} or {ok: false, error: message}."""
    try:
        return jsonify(ok=True, **(save() or {}))
    except (FormError, storage.FileOpenError) as problem:
        key = problem.key if isinstance(problem, FormError) else "file_open"
        return jsonify(ok=False, error=translate(storage.get_setting("language", "en"), key)), 400


def payment_defaults():
    """Starting values for a new payment form: today, receipt pending."""
    return {"date": date.today().isoformat(), "receipt": "pending"}
