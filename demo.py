"""Fill a separate demo folder with realistic data, to see the app full. Never touches the real data.

Run:  python demo.py         (builds Documents/Income Tracker Demo/income.xlsx, replacing an old demo)
Then: python main.py --demo  (opens the app on the demo data)
"""
import os
import random
import shutil
from datetime import date, timedelta
from pathlib import Path

DEMO_DIR = Path.home() / "Documents" / "Income Tracker Demo"

CLIENTS = [  # name, parent, phone, address, usual price, weekday (0 = Monday)
    ("Noa Levi", "Ronit Levi", "050-4412873", "Herzl 12, Raanana", 160, 6),
    ("Itai Cohen", "Avi Cohen", "052-3318840", "Ahuza 101, Raanana", 150, 0),
    ("Maya Ben David", "Sigal Ben David", "054-7720115", "Weizmann 4, Kfar Saba", 170, 1),
    ("Yonatan Mizrahi", None, "053-9031164", "Tchernichovsky 30, Kfar Saba", 180, 2),
    ("Shira Katz", "Dana Katz", "050-6627409", "Hadar 7, Hod Hasharon", 160, 3),
    ("Daniel Peretz", "Moshe Peretz", "052-1189306", "Bialik 18, Raanana", 150, 6),
    ("Tamar Azoulay", "Orit Azoulay", "054-2205587", "Rothschild 3, Kfar Saba", 170, 0),
    ("Omer Friedman", None, "058-4470921", "Sokolov 55, Hod Hasharon", 200, 2),
]
SCHOOLS = [("Ha-Ela School", "Ha-Ela 5, Raanana"), ("Rimon School", "Ha-Rimon 12, Kfar Saba")]
GROUPS = [  # school index, grades, level, weekday, from, to, price per semester
    (0, "1st–2nd", "A1", "sun", "14:00", "15:00", 950),
    (0, "3rd–4th", "A2", "sun", "15:15", "16:45", 1100),
    (1, "2nd–3rd", "A1", "tue", "13:45", "14:45", 900),
    (1, "4th–6th", "B1", "wed", "14:30", "16:00", 1200),
]
CHILDREN = ["Adi", "Lior", "Eden", "Roni", "Yael", "Guy", "Ella", "Ofri", "Noam", "Tal", "Gali", "Ariel",
            "Hila", "Uri", "Neta", "Amit", "Romi", "Itamar", "Shaked", "Ido", "Maayan", "Yuval", "Agam", "Ben"]
SURNAMES = ["Shapira", "Golan", "Biton", "Dahan", "Avraham", "Segal", "Klein", "Harel", "Oren", "Sasson"]
PAYMENT_METHODS = ["bit"] * 4 + ["transfer"] * 3 + ["paybox"] * 2 + ["cheque", "cash", "cash"]
FIRST_DAY, LAST_DAY = date(2026, 10, 4), date(2027, 3, 31)  # lessons from October 2026 to March 2027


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
        for month in ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]:
            storage.add("Salary", {"month": month, "net": random.choice([6150, 6240, 6380, 6420])})
    return folder / "income.xlsx"


def add_private_lessons(storage):
    """Clients with weekly lessons, mostly from packages of 5 or 10, sometimes paid on the spot."""
    for name, parent, phone, address, price, weekday in CLIENTS:
        email = name.lower().replace(" ", ".") + "@gmail.com"
        client_id = storage.add("Clients", {"name": name, "parent": parent, "phone": phone, "email": email,
                                            "address": address, "price": price, "active": True})
        left = 0
        day = FIRST_DAY + timedelta(days=(weekday - FIRST_DAY.weekday()) % 7)
        while day <= LAST_DAY:
            if random.random() < 0.12:  # missed a week
                day += timedelta(days=7)
                continue
            if random.random() < 0.1:  # a lesson paid on the spot
                method = random.choice(["cash", "bit"])
                storage.add("Lessons", {"client_id": client_id, "date": day.isoformat(), "count": 1, "kind": "spot",
                                        "price": price, "method": method, **receipt_for(method)})
            else:
                if left == 0:  # buys a new package a couple of days before
                    size = random.choice([5, 10, 10])
                    method = random.choice(PAYMENT_METHODS)
                    storage.add("Packages", {"client_id": client_id, "date": (day - timedelta(days=2)).isoformat(),
                                             "lessons": size, "price": price, "method": method, **receipt_for(method)})
                    left = size
                storage.add("Lessons", {"client_id": client_id, "date": day.isoformat(), "count": 1, "kind": "package"})
                left -= 1
            day += timedelta(days=7)


def add_classes(storage):
    """School year 2026-27 at two schools, four groups of six. Most students study both semesters
    (one leaves after S1, one joins in S2, one joins S1 late, pro rata by days). Most parents
    pay early; a few haven't paid yet. Payments stop at the end of the demo (March 2027)."""
    import calc
    school_ids = [storage.add("Schools", {"name": name, "address": address}) for name, address in SCHOOLS]
    semesters = [{"id": storage.add("Semesters", calc.default_semester(2026, term)), **calc.default_semester(2026, term)}
                 for term in calc.TERMS]
    kids = iter(f"{first} {random.choice(SURNAMES)}" for first in CHILDREN * 2)
    for school, grades, level, weekday, start_time, end_time, price in GROUPS:
        group_id = storage.add("Groups", {"school_id": school_ids[school], "grades": grades, "level": level,
                                          "day": weekday, "start_time": start_time, "end_time": end_time,
                                          "price": price, "active": True})
        names = [next(kids) for _ in range(7)]
        for index, name in enumerate(names):
            terms = [0] if index == 0 else [1] if index == 6 else [0, 1]  # one leaves, one joins in S2
            student_id = add_student(storage, name, group_id)
            for term in terms:
                semester = semesters[term]
                start = "2026-11-01" if index == 5 and term == 0 else None  # joins S1 late
                student_price = calc.proportional_price(price, semester, start) if start else price
                storage.add("Enrollments", {"student_id": student_id, "semester_id": semester["id"],
                                            "group_id": group_id, "start": start, "price": student_price,
                                            **class_payment(semester, start)})


def add_student(storage, name, group_id):
    """A student with a parent, a phone and an email, in a group."""
    surname = name.split()[1]
    return storage.add("Students", {"name": name, "group_id": group_id, "active": True,
                                    "parent": f"{random.choice(['Michal', 'Yossi', 'Keren', 'Eyal', 'Liat', 'Gil'])} {surname}",
                                    "phone": f"05{random.randint(0, 4)}-{random.randint(1000000, 9999999)}",
                                    "email": f"{surname.lower()}.family@gmail.com"})


def class_payment(semester, start):
    """Paid a few days into the semester (or after joining), or not yet — never after March 2027."""
    first = date.fromisoformat(start or semester["start"])
    paid_on = first + timedelta(days=random.choices([random.randint(1, 14), random.randint(20, 60)], weights=[75, 25])[0])
    if random.random() < 0.12 or paid_on > LAST_DAY:
        return {"paid": False}
    method = random.choice(PAYMENT_METHODS)
    return {"paid": True, "pay_date": paid_on.isoformat(), "method": method, **receipt_for(method)}


def add_expenses(storage):
    """A yearly Zoom subscription, monthly phone bills, and a few one-time purchases."""
    storage.add("Expenses", {"date": "2026-10-03", "name": "Zoom Pro", "description": "Yearly subscription",
                             "category": "software", "amount": 590, "months": 12, "method": "card", "invoice": True})
    storage.add("Expenses", {"date": "2026-09-15", "name": "Canva", "description": "Yearly plan",
                             "category": "software", "amount": 420, "months": 12, "method": "card", "invoice": True})
    for month in ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"]:
        storage.add("Expenses", {"date": f"{month}-10", "name": "Phone", "description": "Monthly plan",
                                 "category": "phone", "amount": 59, "months": 1, "method": "card", "invoice": True})
    for when, name, description, category, amount, method in [
            ("2026-10-12", "Workbooks", "French workbooks for the classes", "materials", 340, "card"),
            ("2026-11-05", "Printing", "Worksheets, 300 pages", "materials", 75, "cash"),
            ("2026-12-20", "Speaker", "Bluetooth speaker for class", "equipment", 249, "card"),
            ("2027-01-14", "Training day", "Teaching French as a foreign language", "training", 380, "transfer"),
            ("2027-02-08", "Parking", "Rimon School, February", "travel", 120, "paybox")]:
        storage.add("Expenses", {"date": when, "name": name, "description": description, "category": category,
                                 "amount": amount, "months": 1, "method": method, "invoice": method != "cash"})


def receipt_for(method):
    """Cash usually goes without a receipt; otherwise mostly issued, some still pending."""
    if method == "cash":
        return {"receipt": random.choice(["none", "none", "issued"]), "receipt_no": None}
    status = random.choices(["issued", "pending"], weights=[80, 20])[0]
    return {"receipt": status, "receipt_no": str(random.randint(1001, 1999)) if status == "issued" else None}


if __name__ == "__main__":
    print("Demo data written to", build())
