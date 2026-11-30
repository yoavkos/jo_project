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
SCHOOLS = ["Ha-Ela School", "Rimon School"]
GROUPS = [  # school index, grades, weekday, from, to, lessons per semester, price per child
    (0, "1st–2nd", "sun", "14:00", "15:00", 18, 950),
    (0, "3rd–4th", "sun", "15:15", "16:45", 18, 1100),
    (1, "2nd–3rd", "tue", "13:45", "14:45", 17, 900),
    (1, "4th–6th", "wed", "14:30", "16:00", 17, 1200),
]
SEMESTERS = [("Sem. 1 2026–27", date(2026, 9, 1), date(2027, 1, 31)),
             ("Sem. 2 2026–27", date(2027, 2, 1), date(2027, 6, 30))]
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
    """Two schools, four groups, two semesters each. Most children carry over to the second
    semester; a few join late (pro rata by days); most parents pay in full early, some in two
    parts, a few still owe. Payments stop at the end of the demo (March 2027)."""
    import calc
    school_ids = [storage.add("Schools", {"name": name}) for name in SCHOOLS]
    kids = iter(f"{first} {random.choice(SURNAMES)}" for first in CHILDREN * 2)
    for school, grades, weekday, start_time, end_time, lessons, price in GROUPS:
        group_id = storage.add("Groups", {"school_id": school_ids[school], "grades": grades, "day": weekday,
                                          "start_time": start_time, "end_time": end_time, "active": True})
        children = [add_child(storage, next(kids), group_id) for _ in range(6)]
        for number, (name, first, last) in enumerate(SEMESTERS):
            semester = {"name": name, "start": first.isoformat(), "end": last.isoformat(), "lessons": lessons,
                        "price": price + number * 50}
            semester_id = storage.add("Semesters", {**semester, "group_id": group_id})
            if number:  # second semester: one child left, one new child joins
                children = children[1:] + [add_child(storage, next(kids), group_id)]
            for index, child_id in enumerate(children):
                late = index == 5 and not number  # the last child of the first semester joins on 1 Nov
                start = date(2026, 11, 1) if late else first
                child_price = calc.proportional_price(semester, start.isoformat())
                enrollment_id = storage.add("Enrollments", {"child_id": child_id, "semester_id": semester_id,
                                                            "start": start.isoformat() if late else None,
                                                            "price": child_price})
                add_class_payments(storage, enrollment_id, child_price, start)


def add_child(storage, name, group_id):
    """A child with a parent and a phone, in a group."""
    parent = f"{random.choice(['Michal', 'Yossi', 'Keren', 'Eyal', 'Liat', 'Gil'])} {name.split()[1]}"
    return storage.add("Children", {"name": name, "parent": parent, "group_id": group_id,
                                    "phone": f"05{random.randint(0, 4)}-{random.randint(1000000, 9999999)}"})


def add_class_payments(storage, enrollment_id, price, pay_from):
    """One payment in full, two halves, or nothing yet; nothing after the end of the demo."""
    plan = random.choices(["full", "halves", "half_only", "none"], weights=[60, 20, 12, 8])[0]
    parts = {"full": [price], "halves": [price / 2, price / 2], "half_only": [price / 2], "none": []}[plan]
    for number, amount in enumerate(parts):
        method = random.choice(PAYMENT_METHODS)
        paid_on = pay_from + timedelta(days=random.randint(2, 20) + number * 60)
        if paid_on <= LAST_DAY:
            storage.add("ClassPayments", {"enrollment_id": enrollment_id, "date": paid_on.isoformat(),
                                          "amount": round(amount), "method": method, **receipt_for(method)})


def receipt_for(method):
    """Cash usually goes without a receipt; otherwise mostly issued, some still pending."""
    if method == "cash":
        return {"receipt": random.choice(["none", "none", "issued"]), "receipt_no": None}
    status = random.choices(["issued", "pending"], weights=[80, 20])[0]
    return {"receipt": status, "receipt_no": str(random.randint(1001, 1999)) if status == "issued" else None}


if __name__ == "__main__":
    print("Demo data written to", build())
