"""Classes (SPEC 5): schools and groups, each group's semesters, children, enrollments and payments.

A group (grades + day + time, at a school) has its own semesters, each with dates and a price per
child. A child belongs to a group and is enrolled per semester; payments belong to one enrollment.
"""
from datetime import date

from flask import Blueprint, redirect, render_template, request

import calc
import forms
import storage
from common import METHODS, RECEIPTS, find, json_save, this_month
from forms import FormError

bp = Blueprint("classes", __name__, url_prefix="/classes")
DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]


# --- Pages --------------------------------------------------------------------

@bp.route("/")
def index():
    """Every group, by school, with its current semester and what its parents paid and owe."""
    data = storage.read_all()
    schools = []
    for school in sorted(data["Schools"], key=lambda s: s["name"].lower()):
        groups = [group_card(data, g) for g in sorted_groups(data, school["id"])]
        if groups:
            schools.append({**school, "groups": groups})
    current = [e for g in data["Groups"] if (s := current_semester(data, g["id"]))
               for e in data["Enrollments"] if e["semester_id"] == s["id"]]
    return render_template("classes_groups.html", tab="groups", schools=schools, totals=totals_of(data, current))


@bp.route("/owing")
def owing():
    """Every child who still owes money, for any semester, biggest balance first."""
    data = storage.read_all()
    rows = [enrollment_row(data, e) for e in data["Enrollments"] if calc.balance(data, e) > 0]
    rows.sort(key=lambda r: (-r["balance"], r["child"]["name"].lower()))
    return render_template("classes_owing.html", tab="owing", rows=rows,
                           total=round(sum(r["balance"] for r in rows), 2))


@bp.route("/payments")
def payments():
    """Class payments of one month, newest first."""
    try:
        month = forms.month(request.args)
    except FormError:
        month = this_month()
    data = storage.read_all()
    rows = [{**p, **enrollment_row(data, find(data["Enrollments"], p["enrollment_id"]))}
            for p in sorted(data["ClassPayments"], key=lambda p: (p["date"], p["id"]), reverse=True)
            if p["date"][:7] == month]
    return render_template("classes_payments.html", tab="payments", rows=rows, month_value=month,
                           total=round(sum(r["amount"] for r in rows), 2),
                           previous=calc.add_months(month, -1), next=calc.add_months(month, 1))


@bp.route("/group/<int:group_id>")
def group(group_id):
    """One group: its semesters (one shown at a time), the children enrolled, and those who aren't."""
    data = storage.read_all()
    current = find(data["Groups"], group_id)
    semesters = semesters_of(data, group_id)
    shown = (find(semesters, request.args.get("semester", type=int)) if request.args.get("semester")
             else current_semester(data, group_id))
    enrolled, others = [], []
    if shown:
        enrollments = [e for e in data["Enrollments"] if e["semester_id"] == shown["id"]]
        enrolled = sorted((enrollment_row(data, e) for e in enrollments), key=lambda r: r["child"]["name"].lower())
        enrolled_ids = {e["child_id"] for e in enrollments}
        others = [c for c in children_of(data, group_id) if c["id"] not in enrolled_ids]
    return render_template("classes_group.html", tab="groups", group=group_view(data, current),
                           semesters=semesters, semester=shown, enrolled=enrolled, others=others,
                           totals=totals_of(data, [r for r in enrolled]))


@bp.route("/child/<int:child_id>")
def child(child_id):
    """One child: details, every semester they were enrolled in, and their payments."""
    data = storage.read_all()
    current = find(data["Children"], child_id)
    enrollments = sorted((enrollment_row(data, e) for e in data["Enrollments"] if e["child_id"] == child_id),
                         key=lambda r: r["semester"]["start"], reverse=True)
    names = {r["id"]: r["semester"]["name"] for r in enrollments}
    payments = sorted(({**p, "semester_name": names[p["enrollment_id"]]} for p in data["ClassPayments"]
                       if p["enrollment_id"] in names), key=lambda p: p["date"], reverse=True)
    return render_template("classes_child.html", tab="groups", child=current, enrollments=enrollments,
                           payments=payments, group=group_view(data, find(data["Groups"], current["group_id"])),
                           owed=round(sum(r["balance"] for r in enrollments), 2))


# --- Pop-up forms -----------------------------------------------------------------

@bp.route("/dialog/enroll")
def enroll_dialog():
    """Enroll a new child in a group's semester, with an optional first payment. ?group_id / ?semester_id choose."""
    data = storage.read_all()
    group_id = request.args.get("group_id", type=int)
    semester_id = request.args.get("semester_id", type=int)
    if semester_id and not group_id:
        group_id = find(data["Semesters"], semester_id)["group_id"]
    if group_id and not semester_id and (s := current_semester(data, group_id)):
        semester_id = s["id"]
    return render_template("dialog_enroll.html", groups=group_options(data), semesters=semester_options(data),
                           group_id=group_id, semester_id=semester_id, today=date.today().isoformat())


@bp.route("/dialog/group")
def group_dialog():
    """Add a group with its first semester, or edit a group (?id). ?pick=1 opens from the enrollment pop-up."""
    data = storage.read_all()
    current = find(data["Groups"], int(request.args["id"])) if request.args.get("id") else {"active": True}
    school = find(data["Schools"], current["school_id"])["name"] if current.get("school_id") else ""
    in_use = current.get("id") and (any(s["group_id"] == current["id"] for s in data["Semesters"])
                                    or any(c["group_id"] == current["id"] for c in data["Children"]))
    return render_template("dialog_group.html", group=current, school=school, pick=bool(request.args.get("pick")),
                           schools=sorted(s["name"] for s in data["Schools"]), in_use=in_use)


@bp.route("/dialog/semester")
def semester_dialog():
    """Add a semester to a group (?group_id) — carrying over the last semester's children — or edit one (?id)."""
    data = storage.read_all()
    if request.args.get("id"):
        current = find(data["Semesters"], int(request.args["id"]))
        carry = []
    else:
        group_id = find(data["Groups"], request.args.get("group_id", type=int))["id"]
        previous = semesters_of(data, group_id)[-1:]  # the newest one, if any
        current = {"group_id": group_id, **({"lessons": previous[0]["lessons"], "price": previous[0]["price"]}
                                            if previous else {})}
        carry = [find(data["Children"], e["child_id"]) for e in data["Enrollments"]
                 if previous and e["semester_id"] == previous[0]["id"]]
        carry.sort(key=lambda c: c["name"].lower())
    in_use = current.get("id") and any(e["semester_id"] == current["id"] for e in data["Enrollments"])
    return render_template("dialog_semester.html", semester=current, carry=carry, in_use=in_use,
                           group=group_view(data, find(data["Groups"], current["group_id"])))


@bp.route("/dialog/child")
def child_dialog():
    """Edit a child: name, parent, phone, group."""
    data = storage.read_all()
    current = find(data["Children"], request.args.get("id", type=int))
    in_use = any(e["child_id"] == current["id"] for e in data["Enrollments"])
    return render_template("dialog_child.html", child=current, groups=group_options(data), in_use=in_use)


@bp.route("/dialog/enrollment")
def enrollment_dialog():
    """Edit one enrollment (child + semester): start date, price, note."""
    data = storage.read_all()
    row = enrollment_row(data, find(data["Enrollments"], request.args.get("id", type=int)))
    in_use = any(p["enrollment_id"] == row["id"] for p in data["ClassPayments"])
    return render_template("dialog_enrollment.html", enrollment=row, in_use=in_use)


@bp.route("/dialog/payment")
def payment_dialog():
    """Add a class payment (?enrollment_id chooses the child and semester) or edit one (?id)."""
    data = storage.read_all()
    if request.args.get("id"):
        payment = find(data["ClassPayments"], int(request.args["id"]))
    else:
        payment = {"date": date.today().isoformat(), "receipt": "pending",
                   "enrollment_id": request.args.get("enrollment_id", type=int)}
    options = sorted((enrollment_row(data, e) for e in data["Enrollments"]),
                     key=lambda r: (r["child"]["name"].lower(), r["semester"]["start"]))
    if not payment.get("id") and payment["enrollment_id"]:
        payment["amount"] = next((r["balance"] for r in options if r["id"] == payment["enrollment_id"]), None) or None
    return render_template("dialog_class_payment.html", payment=payment, options=options)


# --- Saving (JSON answers for the pop-ups) -----------------------------------------

@bp.post("/enroll/save")
def enroll_save():
    """Add a child to a group, enroll them in a semester, and save the first payment if one was given."""
    def save():
        data = storage.read_all()
        semester = find(data["Semesters"], int(forms.choice(request.form, "semester_id",
                                                            [str(s["id"]) for s in data["Semesters"]],
                                                            error="error_semester")))
        child_row = child_form(data, group_id=semester["group_id"])
        enrollment = enrollment_form(semester)
        payment = payment_form() if request.form.get("paid_now") else None
        with storage.batch():
            child_id = storage.add("Children", child_row)
            enrollment_id = storage.add("Enrollments", {**enrollment, "child_id": child_id, "semester_id": semester["id"]})
            if payment:
                storage.add("ClassPayments", {**payment, "enrollment_id": enrollment_id})
    return json_save(save)


@bp.post("/group/save")
def group_save():
    """Add a group with its first semester, or update a group. The school is typed by name."""
    def save():
        data = storage.read_all()
        group_id = request.form.get("id", type=int)
        row = {"grades": forms.text(request.form, "grades", required=True, error="error_grades"),
               "day": forms.choice(request.form, "day", DAYS), "start_time": forms.time(request.form, "start_time"),
               "end_time": forms.time(request.form, "end_time"), "note": forms.text(request.form, "note"),
               "active": bool(request.form.get("active"))}
        if row["end_time"] <= row["start_time"]:
            raise FormError("error_times")
        school_name = forms.text(request.form, "school", required=True, error="error_school")
        semester = None if group_id else semester_form()
        with storage.batch():
            school = next((s for s in data["Schools"] if s["name"].lower() == school_name.lower()), None)
            row["school_id"] = school["id"] if school else storage.add("Schools", {"name": school_name})
            if group_id:
                find(data["Groups"], group_id)
                storage.update("Groups", group_id, row)
                return {}
            group_id = storage.add("Groups", row)
            semester_id = storage.add("Semesters", {**semester, "group_id": group_id})
        label = f"{row['grades']} · {school_name}"
        return {"pick": [{"name": "group_id", "value": group_id, "label": label, "data": {}},
                         {"name": "semester_id", "value": semester_id, "label": semester["name"],
                          "data": {"group": group_id, "start": semester["start"], "end": semester["end"],
                                   "price": semester["price"]}}]}
    return json_save(save)


@bp.post("/semester/save")
def semester_save():
    """Add a semester to a group, enrolling the children ticked from the last semester, or update one."""
    def save():
        data = storage.read_all()
        row = semester_form()
        semester_id = request.form.get("id", type=int)
        if semester_id:
            find(data["Semesters"], semester_id)
            storage.update("Semesters", semester_id, row)
            return {"redirect": None}
        group_id = find(data["Groups"], request.form.get("group_id", type=int))["id"]
        with storage.batch():
            semester_id = storage.add("Semesters", {**row, "group_id": group_id})
            enroll_children(data, semester_id, request.form.getlist("carry"), {**row, "id": semester_id})
        return {"redirect": f"/classes/group/{group_id}?semester={semester_id}"}
    return json_save(save)


@bp.post("/semester/<int:semester_id>/enroll")
def semester_enroll(semester_id):
    """Enroll the ticked children of the group in this semester (the 'not enrolled yet' list)."""
    data = storage.read_all()
    semester = find(data["Semesters"], semester_id)
    with storage.batch():
        enroll_children(data, semester_id, request.form.getlist("child"), semester)
    return redirect(f"/classes/group/{semester['group_id']}?semester={semester_id}")


@bp.post("/child/save")
def child_save():
    """Update a child's details or group."""
    def save():
        data = storage.read_all()
        child_id = find(data["Children"], request.form.get("id", type=int))["id"]
        storage.update("Children", child_id, child_form(data))
    return json_save(save)


@bp.post("/enrollment/save")
def enrollment_save():
    """Update an enrollment's start date, price and note."""
    def save():
        data = storage.read_all()
        enrollment = find(data["Enrollments"], request.form.get("id", type=int))
        storage.update("Enrollments", enrollment["id"],
                       enrollment_form(find(data["Semesters"], enrollment["semester_id"])))
    return json_save(save)


@bp.post("/payment/save")
def payment_save():
    """Add or update a class payment."""
    def save():
        ids = [str(e["id"]) for e in storage.read("Enrollments")]
        row = {**payment_form(), "note": forms.text(request.form, "note"),
               "enrollment_id": int(forms.choice(request.form, "enrollment_id", ids, error="error_enrollment"))}
        payment_id = request.form.get("id", type=int)
        if payment_id:
            find(storage.read("ClassPayments"), payment_id)
            storage.update("ClassPayments", payment_id, row)
        else:
            storage.add("ClassPayments", row)
    return json_save(save)


# --- Deleting (only what nothing else points to) ----------------------------------

@bp.post("/group/<int:group_id>/delete")
def group_delete(group_id):
    """Delete a group with no semesters and no children."""
    data = storage.read_all()
    find(data["Groups"], group_id)
    if any(s["group_id"] == group_id for s in data["Semesters"]) or any(c["group_id"] == group_id for c in data["Children"]):
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Groups", group_id)
    return redirect("/classes/")


@bp.post("/semester/<int:semester_id>/delete")
def semester_delete(semester_id):
    """Delete a semester nobody is enrolled in."""
    data = storage.read_all()
    semester = find(data["Semesters"], semester_id)
    if any(e["semester_id"] == semester_id for e in data["Enrollments"]):
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Semesters", semester_id)
    return redirect(f"/classes/group/{semester['group_id']}")


@bp.post("/child/<int:child_id>/delete")
def child_delete(child_id):
    """Delete a child who was never enrolled."""
    data = storage.read_all()
    current = find(data["Children"], child_id)
    if any(e["child_id"] == child_id for e in data["Enrollments"]):
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Children", child_id)
    return redirect(f"/classes/group/{current['group_id']}")


@bp.post("/enrollment/<int:enrollment_id>/delete")
def enrollment_delete(enrollment_id):
    """Take a child out of a semester (only before they paid anything for it)."""
    data = storage.read_all()
    enrollment = find(data["Enrollments"], enrollment_id)
    if any(p["enrollment_id"] == enrollment_id for p in data["ClassPayments"]):
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Enrollments", enrollment_id)
    return redirect(request.referrer or f"/classes/child/{enrollment['child_id']}")


@bp.post("/payment/<int:payment_id>/delete")
def payment_delete(payment_id):
    """Delete one class payment."""
    find(storage.read("ClassPayments"), payment_id)
    storage.delete("ClassPayments", payment_id)
    return redirect(request.referrer or "/classes/payments")


# --- Forms ---------------------------------------------------------------------------

def semester_form():
    """Read and check the semester fields (also the 'first semester' part of a new group)."""
    row = {"name": forms.text(request.form, "semester_name", required=True, error="error_semester_name"),
           "start": forms.date(request.form, "start"), "end": forms.date(request.form, "end"),
           "lessons": forms.count(request.form, "lessons"), "price": forms.amount(request.form, "price", whole=True)}
    if row["end"] < row["start"]:
        raise FormError("error_semester_dates")
    return row


def child_form(data, group_id=None):
    """Read and check the child fields; the group comes from the form unless given."""
    if group_id is None:
        group_id = int(forms.choice(request.form, "group_id", [str(g["id"]) for g in data["Groups"]],
                                    error="error_group"))
    return {"name": forms.text(request.form, "name", required=True), "parent": forms.text(request.form, "parent"),
            "phone": forms.text(request.form, "phone"), "group_id": group_id, "note": forms.text(request.form, "note")}


def enrollment_form(semester):
    """Start date (inside the semester) and price; an empty price is the pro rata price by days."""
    start = forms.date(request.form, "start") if request.form.get("start") else semester["start"]
    if not semester["start"] <= start <= semester["end"]:
        raise FormError("error_start_in_semester")
    price = (forms.amount(request.form, "price", whole=True) if request.form.get("price", "").strip()
             else calc.proportional_price(semester, start))
    return {"start": None if start == semester["start"] else start, "price": price,
            "note": forms.text(request.form, "enrollment_note")}


def payment_form():
    """Date, amount, method and receipt of a class payment."""
    return {"date": forms.date(request.form, "pay_date"), "amount": forms.amount(request.form, "amount"),
            "method": forms.choice(request.form, "method", METHODS),
            "receipt": forms.choice(request.form, "receipt", RECEIPTS),
            "receipt_no": forms.text(request.form, "receipt_no")}


def enroll_children(data, semester_id, child_ids, semester):
    """Enroll children (ids as strings from the form) in a semester for its full price; skip those already in."""
    already = {e["child_id"] for e in data["Enrollments"] if e["semester_id"] == semester_id}
    for child_id in {int(c) for c in child_ids if c.isdigit()} - already:
        find(data["Children"], child_id)
        storage.add("Enrollments", {"child_id": child_id, "semester_id": semester_id, "price": semester["price"]})


# --- Building rows for the pages ---------------------------------------------------

def semesters_of(data, group_id):
    """A group's semesters, oldest first."""
    return sorted((s for s in data["Semesters"] if s["group_id"] == group_id), key=lambda s: s["start"])


def current_semester(data, group_id, today=None):
    """The semester running today; else the last one that started; else the first one coming."""
    today = today or date.today().isoformat()
    semesters = semesters_of(data, group_id)
    started = [s for s in semesters if s["start"] <= today]
    return (next((s for s in started if s["end"] >= today), None) or (started[-1] if started else None)
            or (semesters[0] if semesters else None))


def sorted_groups(data, school_id):
    """A school's groups: active first, then by weekday and time."""
    return sorted((g for g in data["Groups"] if g["school_id"] == school_id),
                  key=lambda g: (not g["active"], DAYS.index(g["day"]), g["start_time"]))


def group_view(data, group_row):
    """A group with its school name."""
    return {**group_row, "school": find(data["Schools"], group_row["school_id"])["name"]}


def group_card(data, group_row):
    """A group for the overview: its current semester and that semester's children and money."""
    semester = current_semester(data, group_row["id"])
    enrollments = [e for e in data["Enrollments"] if semester and e["semester_id"] == semester["id"]]
    return {**group_view(data, group_row), "semester": semester, "count": len(enrollments),
            **totals_of(data, enrollments)}


def children_of(data, group_id):
    """The children who belong to a group, by name."""
    return sorted((c for c in data["Children"] if c["group_id"] == group_id), key=lambda c: c["name"].lower())


def enrollment_row(data, enrollment):
    """An enrollment with its child, semester, group, and what was paid and is still owed."""
    semester = find(data["Semesters"], enrollment["semester_id"])
    return {**enrollment, "child": find(data["Children"], enrollment["child_id"]), "semester": semester,
            "group": group_view(data, find(data["Groups"], semester["group_id"])),
            "paid": calc.paid(data, enrollment["id"]), "balance": calc.balance(data, enrollment),
            "status": calc.payment_status(data, enrollment)}


def totals_of(data, enrollments):
    """Expected, paid and owed for a list of enrollments."""
    return {"expected": round(sum(e["price"] for e in enrollments), 2),
            "paid": round(sum(calc.paid(data, e["id"]) for e in enrollments), 2),
            "owed": round(sum(calc.balance(data, e) for e in enrollments), 2)}


def group_options(data):
    """Active groups for a drop-down, by school, day and time."""
    return [{"id": g["id"], "label": f"{g['grades']} · {find(data['Schools'], g['school_id'])['name']}"}
            for s in sorted(data["Schools"], key=lambda s: s["name"].lower())
            for g in sorted_groups(data, s["id"]) if g["active"]]


def semester_options(data):
    """Every semester, oldest first, with what the enrollment form needs to work out the price."""
    return sorted(data["Semesters"], key=lambda s: s["start"])
