"""Tests for the accountant report's Excel export."""
from datetime import datetime

from openpyxl import load_workbook

import calc
import report
from common import METHODS, RECEIPTS


def sample_report():
    """A report with one Bit payment waiting for a receipt and one cash payment without receipt."""
    payments = [
        {"date": "2026-11-03", "amount": 1500, "method": "bit", "receipt": "pending", "receipt_no": None,
         "source": "private", "payer": "Dana"},
        {"date": "2026-11-10", "amount": 400, "method": "cash", "receipt": "none", "receipt_no": None,
         "source": "classes", "payer": "Noa"},
    ]
    return {"payments": payments, "table": calc.receipt_table(payments, METHODS, RECEIPTS)}


def test_export_writes_summary_and_payments(tmp_path):
    """The file has a totals sheet and a payment list, with numbers kept as numbers."""
    path = tmp_path / "report.xlsx"
    report.write_excel(path, sample_report(), "en")
    workbook = load_workbook(path)
    assert workbook.sheetnames == ["Summary", "Payments"]

    summary = [[cell.value for cell in row] for row in workbook["Summary"].iter_rows()]
    assert summary[0] == ["Payment", "Receipt pending", "Receipt issued", "No receipt", "Total"]
    assert summary[1] == ["Bit", 1500, 0, 0, 1500]
    assert summary[-1] == ["Total", 1500, 0, 400, 1900]

    payments = [[cell.value for cell in row] for row in workbook["Payments"].iter_rows()]
    assert payments[1] == [datetime(2026, 11, 3), "Dana", "Private lessons", 1500, "Bit", "Receipt pending", None]
    assert len(payments) == 3


def test_export_in_french(tmp_path):
    """Headers follow the chosen language."""
    path = tmp_path / "rapport.xlsx"
    report.write_excel(path, sample_report(), "fr")
    workbook = load_workbook(path)
    assert workbook.sheetnames == ["Résumé", "Paiements"]
    assert workbook["Résumé"]["A2"].value == "Bit"
    assert workbook["Paiements"]["C3"].value == "Ateliers"
