"""Tests for form checks: good values pass, bad ones raise FormError with the right message."""
import pytest

import forms


@pytest.mark.parametrize("check, form, expected", [
    (lambda f: forms.month(f), {"month": "2026-11"}, "2026-11"),
    (lambda f: forms.date(f), {"date": "2027-01-03"}, "2027-01-03"),
    (lambda f: forms.amount(f, "x"), {"x": "150"}, 150),
    (lambda f: forms.amount(f, "x"), {"x": "99.999"}, 100),
    (lambda f: forms.count(f, "x"), {"x": "10"}, 10),
    (lambda f: forms.count(f, "x", allow_zero=True), {"x": ""}, 0),
    (lambda f: forms.text(f, "x"), {"x": "  "}, None),
    (lambda f: forms.choice(f, "x", ["bit", "cash"]), {"x": "bit"}, "bit"),
    (lambda f: forms.time(f), {"time_h": "16", "time_m": "30"}, "16:30"),
    (lambda f: forms.time(f), {"time_h": "00", "time_m": "55"}, "00:55"),
    (lambda f: forms.email(f), {"email": " dana@mail.com "}, "dana@mail.com"),
    (lambda f: forms.email(f), {"email": ""}, None),
    (lambda f: forms.amount(f, "x", whole=True), {"x": "150"}, 150),
])
def test_good_values(check, form, expected):
    """Valid input comes back clean."""
    assert check(form) == expected


@pytest.mark.parametrize("check, form, key", [
    (lambda f: forms.month(f), {"month": "2026-13"}, "error_month"),
    (lambda f: forms.date(f), {"date": "2027-02-30"}, "error_date"),
    (lambda f: forms.date(f), {"date": ""}, "error_date"),
    (lambda f: forms.amount(f, "x"), {"x": "-5"}, "error_amount"),
    (lambda f: forms.amount(f, "x"), {"x": "inf"}, "error_amount"),
    (lambda f: forms.count(f, "x"), {"x": "0"}, "error_count"),
    (lambda f: forms.count(f, "x", allow_zero=True), {"x": "2.5"}, "error_count"),
    (lambda f: forms.count(f, "x", allow_zero=True), {"x": "-1"}, "error_count"),
    (lambda f: forms.text(f, "x", required=True), {}, "error_name"),
    (lambda f: forms.choice(f, "x", ["bit"]), {"x": "gold"}, "error_choice"),
    (lambda f: forms.time(f), {"time_h": "24", "time_m": "00"}, "error_time"),
    (lambda f: forms.time(f), {"time_h": "16", "time_m": "32"}, "error_time"),  # 5-minute steps only
    (lambda f: forms.email(f), {"email": "dana@"}, "error_email"),
    (lambda f: forms.amount(f, "x", whole=True), {"x": "150.5"}, "error_whole_amount"),
    (lambda f: forms.time(f), {"time_h": "4pm", "time_m": "00"}, "error_time"),
])
def test_bad_values(check, form, key):
    """Invalid input raises FormError with the message key."""
    with pytest.raises(forms.FormError) as error:
        check(form)
    assert error.value.key == key
