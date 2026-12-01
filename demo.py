"""Fill a separate demo folder with realistic data, to see the app full. Never touches the real data.

From 1 September 2026 to today: private lessons of many kinds, three schools with two classes of
about 15 students each (S1 2026-27 paid, a few not yet, some in cash), salary and expenses.

Run:  python demo.py         (builds Documents/Income Tracker Demo/income.xlsx, replacing an old demo)
Then: python main.py --demo  (opens the app on the demo data)
"""
import os
import random
import shutil
from datetime import date, timedelta
from pathlib import Path

DEMO_DIR = Path.home() / "Documents" / "Income Tracker Demo"
LAST_DAY = max(date.today(), date(2026, 11, 30))  # "until now"
# Rosh Hashana, Yom Kippur and Sukkot 2026: no private lessons
HOLIDAYS = [(date(2026, 9, 11), date(2026, 9, 13)), (date(2026, 9, 20), date(2026, 9, 21)),
            (date(2026, 9, 25), date(2026, 10, 3))]

# name, parent, phone, address, price, weekdays (0 = Monday), every N weeks, from, until, how they pay:
#   ("package", sizes) | ("spot",) every lesson on the spot | ("trial", sizes) first lesson on the spot,
#   then packages | ("late", sizes) packages, but the newest one isn't bought yet
CLIENTS = [
    ("Noa Levi", "Ronit Levi", "050-4412873", "Herzl 12, Raanana", 160, [6], 1, "2026-09-06", None, ("package", [10])),
    ("Itai Cohen", "Avi Cohen", "052-3318840", "Ahuza 101, Raanana", 150, [0, 3], 1, "2026-09-03", None, ("package", [8])),
    ("Maya Ben David", "Sigal Ben David", "054-7720115", "Weizmann 4, Kfar Saba", 180, [1], 1, "2026-09-08", None, ("package", [4])),
    ("Yonatan Mizrahi", None, "053-9031164", "Tchernichovsky 30, Kfar Saba", 200, [2], 2, "2026-09-09", None, ("spot",)),
    ("Shira Katz", "Dana Katz", "050-6627409", "Hadar 7, Hod Hasharon", 160, [3], 1, "2026-10-08", None, ("package", [5])),
    ("Daniel Peretz", "Moshe Peretz", "052-1189306", "Bialik 18, Raanana", 150, [6], 1, "2026-09-06", "2026-10-25", ("package", [5])),
    ("Tamar Azoulay", "Orit Azoulay", "054-2205587", "Rothschild 3, Kfar Saba", 170, [0], 1, "2026-09-07", None, ("late", [4])),
    ("Omer Friedman", None, "058-4470921", "Sokolov 55, Hod Hasharon", 220, [2], 1, "2026-09-02", None, ("package", [10])),
    ("Lia Shalom", "Yael Shalom", "050-3391207", "Ha-Banim 8, Raanana", 140, [1], 1, "2026-11-03", None, ("trial", [4])),
    ("Ariel Ben Ami", None, "052-6640385", "Arlozorov 21, Kfar Saba", 180, [4], 2, "2026-09-04", None, ("spot",)),
]
SCHOOLS = [("Ha-Ela School", "Ha-Ela 5, Raanana"), ("Rimon School", "Ha-Rimon 12, Kfar Saba"),
           ("Alon School", "Ha-Alon 3, Hod Hasharon")]
GROUPS = [  # school index, grades, level, weekday, from, to, price per semester, students
    (0, "1st–2nd", "Module 1", "sun", "14:00", "14:45", 950, 15),
    (0, "3rd–4th", "Module 2", "sun", "15:00", "16:00", 1100, 16),
    (1, "2nd–3rd", "Module 1", "tue", "13:45", "14:30", 900, 14),
    (1, "4th–6th", "Module 3", "tue", "14:45", "16:00", 1200, 15),
    (2, "1st–3rd", "Module 1", "wed", "13:30", "14:15", 1000, 17),
    (2, "4th–5th", "Module 2", "thu", "14:00", "15:00", 1150, 13),
]
FIRST_NAMES = ["Adi", "Lior", "Eden", "Roni", "Yael", "Guy", "Ella", "Ofri", "Noam", "Tal", "Gali", "Ariel", "Hila",
               "Uri", "Neta", "Amit", "Romi", "Itamar", "Shaked", "Ido", "Maayan", "Yuval", "Agam", "Ben", "Shira",
               "Omer", "Noga", "Ethan", "Mika", "Yoav", "Tamar", "Daniel", "Liel", "Ori", "Hallel", "Eyal", "Stav",
               "Nadav", "Inbar", "Alma", "Yarden", "Raz", "Lihi", "Asaf", "Dana", "Elior", "Tom", "Carmel"]
SURNAMES = ["Shapira", "Golan", "Biton", "Dahan", "Avraham", "Segal", "Klein", "Harel", "Oren", "Sasson", "Mor",
            "Levy", "Peretz", "Ohana", "Malka", "Friedman", "Katz", "Gabay", "Navon", "Ashkenazi"]
PARENTS = ["Michal", "Yossi", "Keren", "Eyal", "Liat", "Gil", "Orly", "Ronen", "Sigal", "Tamar", "Avi", "Efrat"]
METHODS = ["bit"] * 4 + ["transfer"] * 3 + ["paybox"] * 2 + ["cheque"]  # cash is chosen separately


def build(folder=DEMO_DIR):
    """Create a fresh demo file in folder (an old demo there is replaced)."""
    if folder.exists():
        shutil.rmtree(folder)
    os.environ["INCOME_TRACKER_DATA"] = str(folder)
    import storage  # after the folder is set, so nothing can reach the real data
    random.seed(7)  # same demo every time
    with storage.batch():
        storage.set_setting("language", "en")
        add_private_lessons(storage)
        add_classes(storage)
        add_expenses(storage)
        for month in ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]:
            if f"{month}-10" <= LAST_DAY.isoformat():  # salary arrives on the 10th
                storage.add("Salary", {"month": month, "net": random.choice([6150, 6240, 6380, 6420])})
    return folder / "income.xlsx"


# --- Private lessons -------------------------------------------------------------

def lesson_days(weekdays, every, start, end):
    """A client's lesson days: their weekdays, every N weeks, without holidays and the odd missed lesson."""
    first = date.fromisoformat(start)
    last = min(date.fromisoformat(end), LAST_DAY) if end else LAST_DAY
    first_week = first - timedelta(days=first.weekday())
    days = []
    for offset in range((last - first).days + 1):
        day = first + timedelta(days=offset)
        week = (day - first_week).days // 7
        if (day.weekday() in weekdays and week % every == 0 and random.random() > 0.08
                and not any(a <= day <= b for a, b in HOLIDAYS)):
            days.append(day)
    return days


def add_private_lessons(storage):
    """Weekly, twice a week or every other week; packages of 4, 5, 8 or 10; lessons paid on the spot;
    a trial lesson; a client who stopped in October; one who started in November; one late package."""
    for name, parent, phone, address, price, weekdays, every, start, end, (how, *sizes) in CLIENTS:
        email = name.lower().replace(" ", ".") + "@gmail.com"
        client_id = storage.add("Clients", {"name": name, "parent": parent, "phone": phone, "email": email,
                                            "address": address, "price": price, "active": end is None})
        sizes = sizes[0] if sizes else []
        left = 0
        for number, day in enumerate(lesson_days(weekdays, every, start, end)):
            if how == "spot" or (how == "trial" and number == 0) or random.random() < 0.04:
                method = random.choice(["cash", "cash", "bit", "paybox"])
                storage.add("Lessons", {"client_id": client_id, "date": day.isoformat(), "count": 1, "kind": "spot",
                                        "price": price, "method": method, **receipt_for(method)})
                continue
            if left == 0 and not (how == "late" and day >= date(2026, 11, 15)):  # "late" hasn't bought it yet
                size = random.choice(sizes)
                method = random.choice(METHODS + ["cash"])
                storage.add("Packages", {"client_id": client_id,
                                         "date": (day - timedelta(days=random.randint(0, 3))).isoformat(),
                                         "lessons": size, "price": price, "method": method, **receipt_for(method)})
                left = size
            storage.add("Lessons", {"client_id": client_id, "date": day.isoformat(), "count": 1, "kind": "package"})
            left = max(0, left - 1)


# --- Classes ---------------------------------------------------------------------

def add_classes(storage):
    """S1 2026-27 at three schools, two classes each, about 15 students per class. Almost everyone paid
    for the semester (mostly in September, some later, some in cash); a few haven't paid yet; a few
    joined in October or November and pay pro rata by days."""
    import calc
    school_ids = [storage.add("Schools", {"name": name, "address": address}) for name, address in SCHOOLS]
    s1 = calc.default_semester(2026, "S1")
    semester_id = storage.add("Semesters", s1)
    storage.add("Semesters", calc.default_semester(2026, "S2"))
    names = iter(random.sample([f"{f} {s}" for f in FIRST_NAMES for s in SURNAMES], 200))
    unpaid_left = 5  # just a few who haven't paid
    for school, grades, level, weekday, start_time, end_time, price, count in GROUPS:
        group_id = storage.add("Groups", {"school_id": school_ids[school], "grades": grades, "level": level,
                                          "day": weekday, "start_time": start_time, "end_time": end_time,
                                          "price": price, "active": True})
        for _ in range(count):
            name = next(names)
            first_name, surname = name.split()
            student_id = storage.add("Students", {
                "name": name, "group_id": group_id, "active": True,
                "parent": f"{random.choice(PARENTS)} {surname}",
                "phone": f"05{random.randint(0, 4)}-{random.randint(1000000, 9999999)}",
                "email": f"{surname.lower()}.{first_name.lower()}@gmail.com"})
            start = date(2026, random.choice([10, 11]), random.randint(1, 20)) if random.random() < 0.08 else None
            student_price = calc.proportional_price(price, s1, start.isoformat()) if start else price
            payment = {"paid": False}
            if unpaid_left and random.random() < 0.06:
                unpaid_left -= 1
            else:
                paid_on = (start or date(2026, 9, 1)) + timedelta(
                    days=random.choices([random.randint(1, 18), random.randint(25, 70)], weights=[85, 15])[0])
                method = "cash" if random.random() < 0.18 else random.choice(METHODS)
                payment = {"paid": True, "pay_date": min(paid_on, LAST_DAY).isoformat(), "method": method,
                           **receipt_for(method)}
            storage.add("Enrollments", {"student_id": student_id, "semester_id": semester_id, "group_id": group_id,
                                        "start": start.isoformat() if start else None, "price": student_price,
                                        **payment})


# --- Expenses --------------------------------------------------------------------

def add_expenses(storage):
    """A yearly Zoom and Canva, monthly phone bills, and a few one-time purchases."""
    rows = [("2026-09-03", "Zoom Pro", "Yearly subscription", "software", 590, 12, "card"),
            ("2026-09-15", "Canva", "Yearly plan", "software", 420, 12, "card"),
            ("2026-09-02", "Workbooks", "French workbooks for the classes", "materials", 860, 1, "card"),
            ("2026-09-20", "Printing", "Worksheets for the first month", "materials", 140, 1, "cash"),
            ("2026-10-12", "Flashcards", "Picture cards for 1st–2nd grade", "materials", 115, 1, "bit"),
            ("2026-10-28", "Parking", "Rimon School, October", "travel", 96, 1, "paybox"),
            ("2026-11-05", "Speaker", "Bluetooth speaker for class", "equipment", 249, 1, "card"),
            ("2026-11-18", "Training day", "Teaching French as a foreign language", "training", 380, 1, "transfer"),
            ("2026-11-26", "Parking", "Rimon School, November", "travel", 104, 1, "paybox")]
    rows += [(f"{month}-10", "Phone", "Monthly plan", "phone", 59, 1, "card")
             for month in ["2026-09", "2026-10", "2026-11", "2026-12"]]
    for when, name, description, category, amount, months, method in rows:
        if when <= LAST_DAY.isoformat():
            storage.add("Expenses", {"date": when, "name": name, "description": description, "category": category,
                                     "amount": amount, "months": months, "method": method, "invoice": method != "cash"})


def receipt_for(method):
    """Cash usually goes without a receipt; otherwise mostly issued, some still pending."""
    if method == "cash":
        return {"receipt": random.choice(["none", "none", "issued"]), "receipt_no": None}
    status = random.choices(["issued", "pending"], weights=[80, 20])[0]
    return {"receipt": status, "receipt_no": str(random.randint(1001, 1999)) if status == "issued" else None}


if __name__ == "__main__":
    print("Demo data written to", build())
