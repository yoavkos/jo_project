"""Classes (SPEC 5): a database of schools, groups and students (separate tabs), and class
management — one semester at a time: schools -> groups -> students and whether they paid.

Semesters are S1 / S2 of a school year, the same for every school. An enrollment is one student
in one semester, with the group they were in, the price, and the payment (paid yes / no + details).
"""
from datetime import date

from flask import Blueprint, redirect, render_template, request

import calc
import forms
import storage
from common import METHODS, RECEIPTS, find, json_save
from forms import FormError
from i18n import translate

bp = Blueprint("classes", __name__, url_prefix="/classes")
DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]  # suggestions; any text is fine


def today():
    return date.today().isoformat()


# --- Class management -----------------------------------------------------------

@bp.route("/")
def manage():
    """One semester: its schools, their groups, and each group's students with their payment."""
    data = storage.read_all()
    semesters = sorted(data["Semesters"], key=lambda s: s["start"])
    shown = (find(semesters, request.args.get("semester", type=int)) if request.args.get("semester")
             else current_semester(semesters))
    schools, rows = [], []
    if shown:
        rows = [enrollment_row(data, e) for e in data["Enrollments"] if e["semester_id"] == shown["id"]]
        for school in sorted(data["Schools"], key=lambda s: s["name"].lower()):
            groups = []
            for group in sorted_groups(data, school["id"]):
                students = sorted((r for r in rows if r["group_id"] == group["id"]), key=lambda r: r["student"]["name"].lower())
                if students:
                    groups.append({**group, "label": group_label(group), "students": students, **totals_of(students)})
            if groups:
                students = [s for g in groups for s in g["students"]]
                schools.append({**school, "groups": groups, **totals_of(students)})
    next_year = max((s["year"] for s in semesters), default=calc.school_year(today()) - 1) + 1
    return render_template("classes_manage.html", tab="manage", semesters=semesters, semester=shown,
                           schools=schools, totals=totals_of(rows), next_year=next_year,
                           name=calc.semester_name)


@bp.post("/year/add")
def year_add():
    """Add a school year: S1 and S2 with their default dates."""
    year = int(forms.choice(request.form, "year", [str(y) for y in range(2020, 2100)]))
    with storage.batch():
        first = [ensure_semester(storage.read("Semesters"), year, term) for term in calc.TERMS][0]
    return redirect(f"/classes/?semester={first}")


# --- Database tabs ---------------------------------------------------------------

@bp.route("/schools")
def schools():
    """Every school, with how many groups and active students it has."""
    data = storage.read_all()
    rows = []
    for school in sorted(data["Schools"], key=lambda s: s["name"].lower()):
        group_ids = {g["id"] for g in data["Groups"] if g["school_id"] == school["id"]}
        rows.append({**school, "groups": len(group_ids),
                     "students": sum(1 for s in data["Students"] if s["active"] and s["group_id"] in group_ids)})
    return render_template("classes_schools.html", tab="schools", rows=rows)


@bp.route("/groups")
def groups():
    """Every group, by school, then day and time."""
    data = storage.read_all()
    rows = [{**g, "school": school["name"], "label": group_label(g),
             "students": sum(1 for s in data["Students"] if s["active"] and s["group_id"] == g["id"])}
            for school in sorted(data["Schools"], key=lambda s: s["name"].lower())
            for g in sorted_groups(data, school["id"])]
    return render_template("classes_groups.html", tab="groups", rows=rows)


@bp.route("/students")
def students():
    """Every class student: active first, by name, with their group and semesters."""
    data = storage.read_all()
    names = {s["id"]: calc.semester_name(s) for s in data["Semesters"]}
    rows = []
    for student in sorted(data["Students"], key=lambda s: (not s["active"], s["name"].lower())):
        group = find(data["Groups"], student["group_id"]) if student["group_id"] else None
        enrollments = sorted((e for e in data["Enrollments"] if e["student_id"] == student["id"]),
                             key=lambda e: names[e["semester_id"]])
        rows.append({**student, "group": group and {**group, "label": group_label(group),
                                                    "school": find(data["Schools"], group["school_id"])["name"]},
                     "semesters": [{"name": names[e["semester_id"]], "paid": e["paid"]} for e in enrollments]})
    return render_template("classes_students.html", tab="students", rows=rows)


# --- Pop-up forms -----------------------------------------------------------------

@bp.route("/dialog/school")
def school_dialog():
    """Add or edit a school."""
    data = storage.read_all()
    current = find(data["Schools"], int(request.args["id"])) if request.args.get("id") else {}
    in_use = current.get("id") and any(g["school_id"] == current["id"] for g in data["Groups"])
    return render_template("dialog_school.html", school=current, in_use=in_use, pick=bool(request.args.get("pick")))


@bp.route("/dialog/group")
def group_dialog():
    """Add or edit a group. ?pick=1 is the small window opened from the student pop-up."""
    data = storage.read_all()
    current = find(data["Groups"], int(request.args["id"])) if request.args.get("id") else {"active": True}
    in_use = current.get("id") and (any(s["group_id"] == current["id"] for s in data["Students"])
                                    or any(e["group_id"] == current["id"] for e in data["Enrollments"]))
    return render_template("dialog_group.html", group=current, pick=bool(request.args.get("pick")),
                           school_id=current.get("school_id") or request.args.get("school_id", type=int),
                           schools=sorted(data["Schools"], key=lambda s: s["name"].lower()), levels=LEVELS, in_use=in_use)


@bp.route("/dialog/student")
def student_dialog():
    """Add or edit a class student: details, group, and the semesters they study in."""
    data = storage.read_all()
    current = find(data["Students"], int(request.args["id"])) if request.args.get("id") else {"active": True}
    enrolled = {e["semester_id"]: e for e in data["Enrollments"] if current.get("id") and e["student_id"] == current["id"]}
    group = find(data["Groups"], current["group_id"]) if current.get("group_id") else None
    return render_template("dialog_student.html", student=current, groups=group_options(data, current.get("group_id")),
                           schools=sorted(data["Schools"], key=lambda s: s["name"].lower()),
                           school_id=group and group["school_id"], label=group_option_label,
                           semesters=semester_choices(data, enrolled),
                           has_paid=any(e["paid"] for e in enrolled.values()))


@bp.route("/dialog/enrollment")
def enrollment_dialog():
    """One student in one semester: start date, price and payment. Without ?id: choose an unpaid one first."""
    data = storage.read_all()
    if not request.args.get("id"):
        unpaid = sorted((enrollment_row(data, e) for e in data["Enrollments"] if not e["paid"]),
                        key=lambda r: (r["student"]["name"].lower(), r["semester"]["start"]))
        return render_template("dialog_class_payment.html", rows=unpaid)
    row = enrollment_row(data, find(data["Enrollments"], int(request.args["id"])))
    if request.args.get("pay") and not row["paid"]:
        row.update(paid=True, pay_date=today(), receipt="pending")
    return render_template("dialog_enrollment.html", enrollment=row, today=today())


@bp.route("/dialog/semester")
def semester_dialog():
    """Change a semester's dates."""
    semester = find(storage.read("Semesters"), request.args.get("id", type=int))
    return render_template("dialog_semester.html", semester=semester, name=calc.semester_name(semester))


# --- Saving (JSON answers for the pop-ups) -----------------------------------------

@bp.post("/schools/save")
def school_save():
    """Add or update a school."""
    def save():
        data = storage.read_all()
        row = {"name": forms.text(request.form, "name", required=True, error="error_school"),
               "address": forms.text(request.form, "address"), "note": forms.text(request.form, "note")}
        school_id = request.form.get("id", type=int)
        if any(s["name"].lower() == row["name"].lower() and s["id"] != school_id for s in data["Schools"]):
            raise FormError("error_school_exists")
        school_id = save_row("Schools", row)
        return {"pick": [{"name": "school_id", "value": school_id, "label": row["name"], "data": {}}]}
    return json_save(save)


@bp.post("/groups/save")
def group_save():
    """Add or update a group of a school from the list."""
    def save():
        data = storage.read_all()
        row = {"grades": forms.text(request.form, "grades", required=True, error="error_grades"),
               "level": forms.text(request.form, "level"), "day": forms.choice(request.form, "day", DAYS),
               "start_time": forms.time(request.form, "start_time"), "end_time": forms.time(request.form, "end_time"),
               "price": forms.amount(request.form, "price", whole=True), "note": forms.text(request.form, "note"),
               "active": bool(request.form.get("active"))}
        if row["end_time"] <= row["start_time"]:
            raise FormError("error_times")
        school = find(data["Schools"], int(forms.choice(request.form, "school_id", [str(s["id"]) for s in data["Schools"]],
                                                        error="error_school")))
        row["school_id"] = school["id"]
        group_id = save_row("Groups", row)
        # chosen in the student pop-up: first its school, then the group (shown under that school)
        return {"pick": [{"name": "school_id", "value": school["id"], "label": school["name"], "data": {}},
                         {"name": "group_id", "value": group_id, "label": group_option_label(row, day_name(row["day"])),
                          "data": {"parent": school["id"]}}]}
    return json_save(save)


@bp.post("/students/save")
def student_save():
    """Add or update a student, enrolling them in the ticked semesters and taking them out of the others."""
    def save():
        data = storage.read_all()
        group_ids = [str(g["id"]) for g in data["Groups"]]
        row = {"name": forms.text(request.form, "name", required=True), "parent": forms.text(request.form, "parent"),
               "phone": forms.text(request.form, "phone"), "email": forms.email(request.form, "email"),
               "address": forms.text(request.form, "address"), "note": forms.text(request.form, "note"),
               "group_id": int(forms.choice(request.form, "group_id", group_ids, error="error_group")),
               "active": bool(request.form.get("active"))}
        ticked = set(request.form.getlist("semesters"))  # "2026-S1", ...
        with storage.batch():
            student_id = save_row("Students", row)
            update_enrollments(data, student_id, row["group_id"], ticked)
    return json_save(save)


@bp.post("/enrollment/save")
def enrollment_save():
    """Update one student's semester: start date, price, payment, note."""
    def save():
        data = storage.read_all()
        enrollment = find(data["Enrollments"], request.form.get("id", type=int))
        semester = find(data["Semesters"], enrollment["semester_id"])
        start = forms.date(request.form, "start")
        if not semester["start"] <= start <= semester["end"]:
            raise FormError("error_start_in_semester")
        row = {"start": None if start == semester["start"] else start,
               "price": forms.amount(request.form, "price", whole=True), "note": forms.text(request.form, "note"),
               "paid": bool(request.form.get("paid")), "pay_date": None, "method": None, "receipt": None,
               "receipt_no": None}
        if row["paid"]:
            row.update(pay_date=forms.date(request.form, "pay_date"),
                       method=forms.choice(request.form, "method", METHODS),
                       receipt=forms.choice(request.form, "receipt", RECEIPTS),
                       receipt_no=forms.text(request.form, "receipt_no"))
        storage.update("Enrollments", enrollment["id"], row)
    return json_save(save)


@bp.post("/semester/save")
def semester_save():
    """Change a semester's dates."""
    def save():
        semester = find(storage.read("Semesters"), request.form.get("id", type=int))
        row = {"start": forms.date(request.form, "start"), "end": forms.date(request.form, "end")}
        if row["end"] < row["start"]:
            raise FormError("error_semester_dates")
        storage.update("Semesters", semester["id"], row)
    return json_save(save)


# --- Deleting (only what nothing else needs) ----------------------------------------

@bp.post("/schools/<int:school_id>/delete")
def school_delete(school_id):
    """Delete a school with no groups."""
    data = storage.read_all()
    find(data["Schools"], school_id)
    if any(g["school_id"] == school_id for g in data["Groups"]):
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Schools", school_id)
    return redirect("/classes/schools")


@bp.post("/groups/<int:group_id>/delete")
def group_delete(group_id):
    """Delete a group no student was ever in."""
    data = storage.read_all()
    find(data["Groups"], group_id)
    if any(s["group_id"] == group_id for s in data["Students"]) or any(e["group_id"] == group_id for e in data["Enrollments"]):
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Groups", group_id)
    return redirect("/classes/groups")


@bp.post("/students/<int:student_id>/delete")
def student_delete(student_id):
    """Delete a student and their semesters, unless one of them is paid."""
    data = storage.read_all()
    find(data["Students"], student_id)
    mine = [e for e in data["Enrollments"] if e["student_id"] == student_id]
    if any(e["paid"] for e in mine):
        return render_template("message.html", key="error_has_records"), 409
    with storage.batch():
        for enrollment in mine:
            storage.delete("Enrollments", enrollment["id"])
        storage.delete("Students", student_id)
    return redirect("/classes/students")


@bp.post("/enrollment/<int:enrollment_id>/delete")
def enrollment_delete(enrollment_id):
    """Take a student out of a semester they haven't paid for."""
    enrollment = find(storage.read("Enrollments"), enrollment_id)
    if enrollment["paid"]:
        return render_template("message.html", key="error_has_records"), 409
    storage.delete("Enrollments", enrollment_id)
    return redirect(request.referrer or "/classes/")


# --- Helpers ---------------------------------------------------------------------

def save_row(sheet, row):
    """Update the row whose id came with the form, or add a new one; return its id."""
    row_id = request.form.get("id", type=int)
    if row_id:
        find(storage.read(sheet), row_id)
        storage.update(sheet, row_id, row)
        return row_id
    return storage.add(sheet, row)


def ensure_semester(semesters, year, term):
    """Return the id of a semester, adding it with its default dates if it doesn't exist yet."""
    existing = next((s for s in semesters if s["year"] == year and s["term"] == term), None)
    return existing["id"] if existing else storage.add("Semesters", calc.default_semester(year, term))


def update_enrollments(data, student_id, group_id, ticked):
    """Enroll the student in each ticked semester ('2026-S1'), take them out of unticked ones
    (refused if paid), and move current and coming semesters to their group."""
    group = find(data["Groups"], group_id)
    mine = {e["semester_id"]: e for e in data["Enrollments"] if e["student_id"] == student_id}
    for semester in data["Semesters"]:
        enrollment = mine.get(semester["id"])
        if enrollment and key_of(semester) not in ticked:
            if enrollment["paid"]:
                raise FormError("error_paid_semester")
            storage.delete("Enrollments", enrollment["id"])
        elif enrollment and enrollment["group_id"] != group_id and semester["end"] >= today():
            storage.update("Enrollments", enrollment["id"], {"group_id": group_id})
    for key in sorted(ticked):  # oldest first, so new semesters get their ids in order
        year, term = key.split("-") if "-" in key else ("", "")
        if not year.isdigit() or term not in calc.TERMS:
            raise FormError("error_choice")
        semester_id = ensure_semester(storage.read("Semesters"), int(year), term)
        if semester_id not in mine:
            storage.add("Enrollments", {"student_id": student_id, "semester_id": semester_id, "group_id": group_id,
                                        "price": group["price"], "paid": False})


def key_of(semester):
    """'2026-S1'."""
    return f"{semester['year']}-{semester['term']}"


def semester_choices(data, enrolled):
    """Semesters to tick in the student form: this school year's and next year's (made when first
    ticked), plus any other the student is already in. Ticked = enrolled; locked = paid."""
    year = calc.school_year(today())
    choices = {f"{y}-{term}": {"year": y, "term": term} for y in (year, year + 1) for term in calc.TERMS}
    for semester in data["Semesters"]:
        if semester["id"] in enrolled or semester["year"] in (year, year + 1):
            choices[key_of(semester)] = semester
    return [{"key": key, "name": calc.semester_name(s), "ticked": s.get("id") in enrolled,
             "paid": s.get("id") in enrolled and enrolled[s["id"]]["paid"]}
            for key, s in sorted(choices.items())]


def current_semester(semesters):
    """The semester running today; else the next one; else the last one."""
    now = today()
    return (next((s for s in semesters if s["start"] <= now <= s["end"]), None)
            or next((s for s in semesters if s["start"] > now), None) or (semesters[-1] if semesters else None))


def sorted_groups(data, school_id):
    """A school's groups: active first, then by weekday and time."""
    return sorted((g for g in data["Groups"] if g["school_id"] == school_id),
                  key=lambda g: (not g["active"], DAYS.index(g["day"]), g["start_time"]))


def group_label(group):
    """'1st–3rd · A1'."""
    return " · ".join(part for part in (group["grades"], group.get("level")) if part)


def group_options(data, keep=None):
    """Active groups (and `keep`, the student's own) for the drop-down under the chosen school."""
    return [g for s in sorted(data["Schools"], key=lambda s: s["name"].lower())
            for g in sorted_groups(data, s["id"]) if g["active"] or g["id"] == keep]


def group_option_label(group, day):
    """'1st–3rd · A1 · Sunday 16:00–16:45' (day already translated)."""
    return f"{group_label(group)} · {day} {group['start_time']}–{group['end_time']}"


def day_name(day):
    """A weekday in the chosen language."""
    return translate(storage.get_setting("language", "en"), f"day_{day}")


def enrollment_row(data, enrollment):
    """An enrollment with its student, semester and group."""
    semester = find(data["Semesters"], enrollment["semester_id"])
    group = find(data["Groups"], enrollment["group_id"])
    return {**enrollment, "student": find(data["Students"], enrollment["student_id"]),
            "semester": {**semester, "name": calc.semester_name(semester)},
            "group": {**group, "label": group_label(group), "school": find(data["Schools"], group["school_id"])["name"]}}


def totals_of(enrollments):
    """Students, how many paid, and expected / paid / owed money."""
    return {"count": len(enrollments), "paid_count": sum(1 for e in enrollments if e["paid"]),
            "expected": round(sum(e["price"] for e in enrollments), 2),
            "paid": round(sum(e["price"] for e in enrollments if e["paid"]), 2),
            "owed": round(sum(e["price"] for e in enrollments if not e["paid"]), 2)}
