"""Write demo-calc.json: the demo data and what the Python calc.py answers for it, month by month.
web/tests/demo.test.ts checks that calc.ts gives exactly the same numbers.

Run from the project folder:  .venv/Scripts/python web/tests/fixtures/make_demo_calc.py
"""
import json
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

import demo  # noqa: E402  (after the path is set)

folder = Path(tempfile.mkdtemp()) / "demo"
demo.build(folder)  # sets INCOME_TRACKER_DATA to this temp folder, so the real data is never touched
import calc  # noqa: E402
import storage  # noqa: E402

data = storage.read_all()
months = calc.months_between("2026-08", "2027-07")
groups = [g["id"] for g in data["Groups"]]
clients = [c["id"] for c in data["Clients"]]
answers = {
    "months": {m: {
        "earned": calc.earned(data, m),
        "received": calc.received(data, m),
        "received_no_cash": calc.received(data, m, include_cash=False),
        "prepaid": calc.prepaid(data, m),
        "totals": calc.month_totals(data, m),
        "by_method": calc.received_by_method(data, m),
        "expenses": calc.expenses_month(data, m),
        "threshold": calc.threshold(data, m),
        "groups": {g: {"month": calc.group_month(data, g, m), "paid": calc.group_paid_status(data, g, m)} for g in groups},
        "clients": {c: calc.client_month(data, c, m) for c in clients},
    } for m in months},
    "owed": calc.owed(data),
    "years": {y: calc.year_totals(data, y) for y in ("2026", "2027")},
    "cumulative": {y: calc.cumulative_received(data, y) for y in ("2026", "2027")},
    "lessons_left": {c: calc.lessons_left(data, c) for c in clients},
    "allocations": calc.allocate_lessons(data),
    "payments": calc.business_payments(data),
    "pro_rata": [calc.proportional_price(p, s, day) for s in data["Semesters"] for p in (950, 1100, 1234)
                 for day in ("2026-09-01", "2026-10-17", "2026-11-03", "2026-12-25", "2027-01-31", "2027-03-15")],
}
out = Path(__file__).with_name("demo-calc.json")
out.write_text(json.dumps({"data": data, "answers": answers}, ensure_ascii=False, indent=1), encoding="utf-8")
print("Wrote", out)
