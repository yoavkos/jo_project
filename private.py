"""Private lessons: the client database, packages, and lessons — three separate things (SPEC 4)."""
from datetime import date

from flask import Blueprint, redirect, render_template, request

import calc
import forms
import storage
from common import METHODS, RECEIPTS, find, json_save, this_month
from forms import FormError

bp = Blueprint("private", __name__)


# --- Pages --------------------------------------------------------------------

@bp.route("/lessons")
def lessons():
    """Lessons of one month, newest first."""
    try:
        month = forms.month(request.args)
    except FormError:
        month = this_month()
    data = storage.read_all()
    worth = {}  # lesson id -> what it was worth (a lesson can span two packages)
    for row in calc.allocate_lessons(data):
        worth[row["lesson_id"]] = worth.get(row["lesson_id"], 0) + row["count"] * row["price"]
    unpaid = {row["lesson_id"] for row in calc.allocate_lessons(data) if row["package_id"] is None and not row["spot"]}
    rows = [{**l, "client": find(data["Clients"], l["client_id"]), "worth": round(worth.get(l["id"], 0), 2),
             "unpaid": l["id"] in unpaid}
            for l in sorted(data["Lessons"], key=lambda l: (l["date"], l["id"]), reverse=True) if l["date"][:7] == month]
    return render_template("private_lessons.html", tab="lessons", rows=rows, month_value=month,
                           total=round(sum(r["worth"] for r in rows), 2), count=sum(r["count"] for r in rows),
                           previous=calc.add_months(month, -1), next=calc.add_months(month, 1))


@bp.route("/lessons/packages")
def packages():
    """Every package, newest first, with lessons used and left."""
    data = storage.read_all()
    used = calc.used_per_package(data)
    rows = [{**p, "client": find(data["Clients"], p["client_id"]), "used": used.get(p["id"], 0),
             "left": p["lessons"] - used.get(p["id"], 0)}
            for p in sorted(data["Packages"], key=lambda p: (p["date"], p["id"]), reverse=True)]
    return render_template("private_packages.html", tab="packages", rows=rows)


@bp.route("/clients")
def clients():
    """The client database: active clients first, by name."""
    data = storage.read_all()
    rows = [{**c, "left": calc.lessons_left(data, c["id"])}
            for c in sorted(data["Clients"], key=lambda c: (not c["active"], c["name"].lower()))]
    return render_template("private_clients.html", tab="clients", rows=rows)


@bp.route("/clients/<int:client_id>")
def client(client_id):
    """One client: details, packages and lessons."""
    data = storage.read_all()
    current = find(data["Clients"], client_id)
    used = calc.used_per_package(data)
    packages = [{**p, "used": used.get(p["id"], 0), "left": p["lessons"] - used.get(p["id"], 0)}
                for p in sorted(data["Packages"], key=lambda p: p["date"], reverse=True) if p["client_id"] == client_id]
    lessons = sorted((l for l in data["Lessons"] if l["client_id"] == client_id), key=lambda l: l["date"], reverse=True)
    return render_template("private_client.html", tab="clients", client=current, packages=packages,
                           lessons=lessons, left=calc.lessons_left(data, client_id))


# --- Pop-up forms (HTML pieces loaded into the <dialog>) ------------------------

@bp.route("/dialog/private")
def private_dialog():
    """Add or edit a lesson or a package. ?tab=package opens on the package tab."""
    data = storage.read_all()
    lesson = find(data["Lessons"], int(request.args["lesson_id"])) if request.args.get("lesson_id") else None
    package = find(data["Packages"], int(request.args["package_id"])) if request.args.get("package_id") else None
    tab = "package" if package or request.args.get("tab") == "package" else "lesson"
    editing = lesson or package
    keep = (lesson or package or {}).get("client_id")
    picker = [{**c, "left": calc.lessons_left(data, c["id"])} for c in sorted(data["Clients"], key=lambda c: c["name"].lower())
              if c["active"] or c["id"] == keep]
    today = date.today().isoformat()
    return render_template("dialog_private.html", tab=tab, editing=editing, clients=picker,
                           lesson=lesson or {"date": today, "count": 1, "kind": "package", "receipt": "pending",
                                             "client_id": request.args.get("client_id", type=int)},
                           package=package or {"date": today, "receipt": "pending",
                                               "client_id": request.args.get("client_id", type=int)})


@bp.route("/dialog/client")
def client_dialog():
    """Add or edit a client. ?pick=1 is the small window opened from the lesson pop-up."""
    data = storage.read_all()
    current = find(data["Clients"], int(request.args["id"])) if request.args.get("id") else {"active": True}
    in_use = current.get("id") and any(row["client_id"] == current["id"] for row in data["Packages"] + data["Lessons"])
    return render_template("dialog_client.html", client=current, pick=bool(request.args.get("pick")), in_use=in_use)


# --- Saving (answers in JSON for the pop-ups) -------------------------------------

@bp.post("/clients/save")
def client_save():
    """Add or update a client."""
    def save():
        row = {"name": forms.text(request.form, "name", required=True),
               "parent": forms.text(request.form, "parent"), "phone": forms.text(request.form, "phone"),
               "email": forms.email(request.form, "email"), "address": forms.text(request.form, "address"),
               "price": forms.amount(request.form, "price", whole=True) if request.form.get("price", "").strip() else None,
               "note": forms.text(request.form, "note"), "active": bool(request.form.get("active"))}
        client_id = request.form.get("id", type=int)
        if client_id:
            find(storage.read("Clients"), client_id)
            storage.update("Clients", client_id, row)
        else:
            client_id = storage.add("Clients", row)
        return {"pick": [{"name": "client_id", "value": client_id, "label": row["name"],
                          "data": {"price": row["price"], "left": 0}}]}
    return json_save(save)


@bp.post("/lessons/save")
def lesson_save():
    """Add or update a lesson: from a package, or paid on the spot."""
    def save():
        kind = forms.choice(request.form, "kind", ["package", "spot"])
        row = {"client_id": client_field(), "date": forms.date(request.form),
               "count": forms.count(request.form, "count"), "kind": kind, "note": forms.text(request.form, "note"),
               "price": None, "method": None, "receipt": None, "receipt_no": None}
        if kind == "spot":
            row.update(payment_fields())
        save_row("Lessons", row)
    return json_save(save)


@bp.post("/packages/save")
def package_save():
    """Add or update a package."""
    def save():
        row = {"client_id": client_field(), "date": forms.date(request.form),
               "lessons": forms.count(request.form, "lessons"), "note": forms.text(request.form, "note"),
               **payment_fields()}
        save_row("Packages", row)
    return json_save(save)


@bp.post("/clients/<int:client_id>/delete")
def client_delete(client_id):
    """Delete a client with no packages or lessons (otherwise only deactivate)."""
    data = storage.read_all()
    find(data["Clients"], client_id)
    if any(row["client_id"] == client_id for row in data["Packages"] + data["Lessons"]):
        return render_template("message.html", key="error_client_has_records"), 409
    storage.delete("Clients", client_id)
    return redirect("/clients")


@bp.post("/lessons/<int:lesson_id>/delete")
def lesson_delete(lesson_id):
    """Delete a lesson."""
    find(storage.read("Lessons"), lesson_id)
    storage.delete("Lessons", lesson_id)
    return redirect(request.referrer or "/lessons")


@bp.post("/packages/<int:package_id>/delete")
def package_delete(package_id):
    """Delete a package."""
    find(storage.read("Packages"), package_id)
    storage.delete("Packages", package_id)
    return redirect(request.referrer or "/lessons/packages")


# --- Form helpers -----------------------------------------------------------------

def client_field():
    """The chosen client id; it must exist in the database."""
    ids = [str(c["id"]) for c in storage.read("Clients")]
    return int(forms.choice(request.form, "client_id", ids, error="error_client"))


def payment_fields():
    """Price, method and receipt, shared by packages and lessons paid on the spot."""
    return {"price": forms.amount(request.form, "price", whole=True), "method": forms.choice(request.form, "method", METHODS),
            "receipt": forms.choice(request.form, "receipt", RECEIPTS), "receipt_no": forms.text(request.form, "receipt_no")}


def save_row(sheet, row):
    """Update the row whose id came with the form, or add a new one."""
    row_id = request.form.get("id", type=int)
    if row_id:
        find(storage.read(sheet), row_id)
        storage.update(sheet, row_id, row)
    else:
        storage.add(sheet, row)
