"""Read and check form fields. Each function returns a clean value or raises FormError."""
import math
import re
from datetime import date as Date


class FormError(Exception):
    """A form field is wrong; .key is the translation key of the message."""

    def __init__(self, key):
        super().__init__(key)
        self.key = key


def text(form, name, required=False, error="error_name"):
    """Return trimmed text, or None when empty (an error when required)."""
    value = form.get(name, "").strip()
    if required and not value:
        raise FormError(error)
    return value or None


def month(form, name="month"):
    """Return a 'YYYY-MM' month."""
    value = form.get(name, "")
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", value):
        raise FormError("error_month")
    return value


def date(form, name="date"):
    """Return a real 'YYYY-MM-DD' date."""
    value = form.get(name, "")
    try:
        Date.fromisoformat(value)
    except ValueError:
        raise FormError("error_date")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise FormError("error_date")
    return value


HOURS = [f"{h:02}" for h in range(24)]
MINUTES = [f"{m:02}" for m in range(0, 60, 5)]


def time(form, name="time"):
    """Return an 'HH:MM' time from two drop-downs: <name>_h (00-23) and <name>_m (00-55, every 5 minutes)."""
    hour, minute = form.get(f"{name}_h", ""), form.get(f"{name}_m", "")
    if hour not in HOURS or minute not in MINUTES:
        raise FormError("error_time")
    return f"{hour}:{minute}"


def amount(form, name, whole=False):
    """Return a positive shekel amount (whole numbers as int, otherwise 2 decimals).

    whole=True accepts only whole shekels (lesson prices).
    """
    try:
        value = float(form.get(name, ""))
    except ValueError:
        raise FormError("error_amount")
    if not (math.isfinite(value) and value > 0):
        raise FormError("error_amount")
    if whole and not value.is_integer():
        raise FormError("error_whole_amount")
    return int(value) if value.is_integer() else round(value, 2)


def count(form, name, allow_zero=False):
    """Return a whole number of lessons; an empty field is 0 when zero is allowed."""
    value = form.get(name, "").strip()
    if not value and allow_zero:
        return 0
    if not value.isdigit() or (int(value) == 0 and not allow_zero):
        raise FormError("error_count")
    return int(value)


def choice(form, name, options, error="error_choice"):
    """Return one of the allowed options."""
    value = form.get(name, "")
    if value not in options:
        raise FormError(error)
    return value


def email(form, name="email"):
    """Return an email address (something@something.something), or None when empty."""
    value = form.get(name, "").strip()
    if value and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
        raise FormError("error_email")
    return value or None
