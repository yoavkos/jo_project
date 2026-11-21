"""Classes pages: semesters, schools, groups, children and their payments."""
from flask import Blueprint, redirect, render_template, request

import calc
import forms
import storage
from common import METHODS, RECEIPTS, find, payment_defaults
from forms import FormError

bp = Blueprint("classes", __name__, url_prefix="/classes")
DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]


# --- Semesters ----------------------------------------------------------------

@bp.route("/")
def index():
    """Open the newest semester, or the form for the first one."""
    semesters = storage.read("Semesters")
    if not semesters:
        return redirect("/classes/semester/new")
    newest = max(semesters, key=lambda s: s["start"])
    owing = "?owing=1" if request.args.get("owing") else ""
    return redirect(f"/classes/semester/{newest['id']}{owing}")


@bp.route("/semester/new", methods=["GET", "POST"])
def semester_new():
    """Add a semester, optionally copying the groups of an earlier one."""
    semesters = sorted(storage.read("Semesters"), key=lambda s: s["start"], reverse=True)
    error = None
    if request.method == "POST":
        try:
            row = semester_form()
            copy_from = forms.choice(request.form, "copy_from", [""] + [str(s["id"]) for s in semesters])
            with storage.batch():
                semester_id = storage.add("Semesters", row)
                for group in storage.read("Groups"):
                    if str(group["semester_id"]) == copy_from:
                        storage.add("Groups", {**group, "semester_id": semester_id})
            return redirect(f"/classes/semester/{semester_id}")
        except FormError as problem:
            error = problem.key
    return render_template("semester_new.html", semesters=semesters, error=error, form=request.form)


@bp.route("/semester/<int:semester_id>", methods=["GET", "POST"])
def semester(semester_id):
    """One semester: schools, groups and children with what they paid; add a group here."""
    data = storage.read_all()
    current = find(data["Semesters"], semester_id)
    error = None
    if request.method == "POST":
        try:
            save_group(data, {**group_form(), "semester_id": semester_id})
            return redirect(f"/classes/semester/{semester_id}")
        except FormError as problem:
            error = problem.key
    owing_only = bool(request.args.get("owing"))
    enrollments = [e for e in data["Enrollments"] if group_of(data, e)["semester_id"] == semester_id]
    totals = {"expected": sum(e["price"] for e in enrollments),
              "paid": sum(calc.paid(data, e["id"]) for e in enrollments),
              "owed": sum(calc.balance(data, e) for e in enrollments)}
    semesters = sorted(data["Semesters"], key=lambda s: s["start"], reverse=True)
    return render_template("semester.html", semester=current, semesters=semesters, totals=totals,
                           schools=semester_view(data, semester_id, owing_only), owing_only=owing_only,
                           school_names=sorted(s["name"] for s in data["Schools"]),
                           error=error, form=request.form)


@bp.route("/semester/<int:semester_id>/edit", methods=["GET", "POST"])
def semester_edit(semester_id):
    """Rename a semester or change its months; delete it while it has no groups."""
    data = storage.read_all()
    current = find(data["Semesters"], semester_id)
    error = None
    if request.method == "POST":
        try:
            storage.update("Semesters", semester_id, semester_form())
            return redirect(f"/classes/semester/{semester_id}")
        except FormError as problem:
            error = problem.key
    has_groups = any(g["semester_id"] == semester_id for g in data["Groups"])
    form = request.form if request.method == "POST" else current
    return render_template("semester_edit.html", semester=current, has_groups=has_groups, error=error, form=form)


@bp.post("/semester/<int:semester_id>/delete")
def semester_delete(semester_id):
    """Delete a semester that has no groups."""
    data = storage.read_all()
    find(data["Semesters"], semester_id)
    if any(g["semester_id"] == semester_id for g in data["Groups"]):
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Semesters", semester_id)
    return redirect("/classes")


def semester_form():
    """Read and check the semester form."""
    row = {"name": forms.text(request.form, "name", required=True),
           "start": forms.month(request.form, "start"), "end": forms.month(request.form, "end")}
    if row["end"] < row["start"]:
        raise FormError("error_semester_months")
    return row


def semester_view(data, semester_id, owing_only):
    """Schools -> groups -> children of a semester, with paid / balance / status per child."""
    schools = []
    for school in sorted(data["Schools"], key=lambda s: s["name"].lower()):
        groups = []
        for group in sorted((g for g in data["Groups"] if g["semester_id"] == semester_id
                             and g["school_id"] == school["id"]), key=lambda g: (DAYS.index(g["day"]), g["time"])):
            children = children_of(data, group["id"])
            shown = [c for c in children if c["balance"] > 0] if owing_only else children
            if shown or not owing_only:
                groups.append({**group, "children": shown, "count": len(children)})
        if groups:
            schools.append({**school, "groups": groups})
    return schools


# --- Groups -------------------------------------------------------------------

@bp.route("/group/<int:group_id>", methods=["GET", "POST"])
def group(group_id):
    """One group: edit it, see its children, add a child."""
    data = storage.read_all()
    current = find(data["Groups"], group_id)
    current_semester = find(data["Semesters"], current["semester_id"])
    months = calc.months_between(current_semester["start"], current_semester["end"])
    error = None
    if request.method == "POST":
        try:
            if request.form.get("action") == "group":
                save_group(data, group_form(), group_id)
            else:
                storage.add("Enrollments", {**enrollment_form(current, current_semester, months), "group_id": group_id})
            return redirect(f"/classes/group/{group_id}")
        except FormError as problem:
            error = problem.key
    school = find(data["Schools"], current["school_id"])
    group_form_values = request.form if error and request.form.get("action") == "group" else {**current, "school": school["name"]}
    child_form_values = request.form if error and request.form.get("action") != "group" else {"start": months[0]}
    return render_template("group.html", group=current, semester=current_semester, school=school, months=months,
                           children=children_of(data, group_id), error=error, group_values=group_form_values,
                           form=child_form_values, school_names=sorted(s["name"] for s in data["Schools"]))


@bp.post("/group/<int:group_id>/delete")
def group_delete(group_id):
    """Delete a group that has no children."""
    data = storage.read_all()
    current = find(data["Groups"], group_id)
    if any(e["group_id"] == group_id for e in data["Enrollments"]):
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Groups", group_id)
    return redirect(f"/classes/semester/{current['semester_id']}")


def group_form():
    """Read and check the group form; the school is given by name."""
    return {"school": forms.text(request.form, "school", required=True, error="error_school"),
            "name": forms.text(request.form, "name", required=True),
            "day": forms.choice(request.form, "day", DAYS), "time": forms.time(request.form),
            "hours": forms.amount(request.form, "hours"), "lessons": forms.count(request.form, "lessons"),
            "price": forms.amount(request.form, "price")}


def save_group(data, row, group_id=None):
    """Add or update a group, creating its school first if the name is new."""
    name = row.pop("school")
    with storage.batch():
        school = next((s for s in data["Schools"] if s["name"].lower() == name.lower()), None)
        row["school_id"] = school["id"] if school else storage.add("Schools", {"name": name})
        if group_id:
            storage.update("Groups", group_id, row)
        else:
            storage.add("Groups", row)


def group_of(data, enrollment):
    """Return the group of an enrollment."""
    return find(data["Groups"], enrollment["group_id"])


def children_of(data, group_id):
    """Children of a group, by name, with paid / balance / status."""
    children = [e for e in data["Enrollments"] if e["group_id"] == group_id]
    return [{**e, "paid": calc.paid(data, e["id"]), "balance": calc.balance(data, e),
             "status": calc.payment_status(data, e)}
            for e in sorted(children, key=lambda e: e["child"].lower())]


# --- Children and payments ----------------------------------------------------

@bp.route("/child/<int:enrollment_id>", methods=["GET", "POST"])
def child(enrollment_id):
    """One child: payments (add / delete) and details (edit)."""
    data = storage.read_all()
    current = find(data["Enrollments"], enrollment_id)
    current_group = group_of(data, current)
    current_semester = find(data["Semesters"], current_group["semester_id"])
    months = calc.months_between(current_semester["start"], current_semester["end"])
    error = None
    if request.method == "POST":
        try:
            if request.form.get("action") == "child":
                storage.update("Enrollments", enrollment_id, enrollment_form(current_group, current_semester, months))
            else:
                storage.add("ClassPayments", {**payment_form(), "enrollment_id": enrollment_id})
            return redirect(f"/classes/child/{enrollment_id}")
        except FormError as problem:
            error = problem.key
    payments = sorted((p for p in data["ClassPayments"] if p["enrollment_id"] == enrollment_id),
                      key=lambda p: p["date"])
    is_child_form = request.form.get("action") == "child"
    return render_template("child.html", child=current, group=current_group, semester=current_semester,
                           school=find(data["Schools"], current_group["school_id"]), months=months,
                           payments=payments, paid=calc.paid(data, enrollment_id),
                           balance=calc.balance(data, current), status=calc.payment_status(data, current),
                           error=error, form=request.form if error and not is_child_form else payment_defaults(),
                           child_values=request.form if error and is_child_form else current)


@bp.post("/child/<int:enrollment_id>/delete")
def child_delete(enrollment_id):
    """Delete a child who has no payments."""
    data = storage.read_all()
    current = find(data["Enrollments"], enrollment_id)
    if any(p["enrollment_id"] == enrollment_id for p in data["ClassPayments"]):
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Enrollments", enrollment_id)
    return redirect(f"/classes/group/{current['group_id']}")


@bp.post("/payment/<int:payment_id>/delete")
def payment_delete(payment_id):
    """Delete one class payment."""
    payment = find(storage.read("ClassPayments"), payment_id)
    storage.delete("ClassPayments", payment_id)
    return redirect(f"/classes/child/{payment['enrollment_id']}")


def enrollment_form(group_row, semester_row, months):
    """Read and check the child form; an empty price becomes the proportional price."""
    start = forms.choice(request.form, "start", months)
    price = (forms.amount(request.form, "price") if request.form.get("price", "").strip()
             else calc.proportional_price(group_row["price"], semester_row, start))
    return {"child": forms.text(request.form, "child", required=True),
            "parent": forms.text(request.form, "parent"), "phone": forms.text(request.form, "phone"),
            "start": start, "price": price, "note": forms.text(request.form, "note")}


def payment_form():
    """Read and check the class payment form."""
    return {"date": forms.date(request.form), "amount": forms.amount(request.form, "amount"),
            "method": forms.choice(request.form, "method", METHODS),
            "receipt": forms.choice(request.form, "receipt", RECEIPTS),
            "receipt_no": forms.text(request.form, "receipt_no"), "note": forms.text(request.form, "note")}
