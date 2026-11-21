"""Translations and number/month formatting for English and French."""
import json
from pathlib import Path

FOLDER = Path(__file__).parent / "translations"
TEXTS = {lang: json.loads((FOLDER / f"{lang}.json").read_text(encoding="utf-8"))
         for lang in ("en", "fr")}
MONTHS = {
    "en": ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    "fr": ["janv.", "févr.", "mars", "avr.", "mai", "juin",
           "juil.", "août", "sept.", "oct.", "nov.", "déc."],
}


def translate(lang, key):
    """Return the text for key in the given language."""
    return TEXTS[lang][key]


def format_money(lang, amount):
    """Format a shekel amount: EN ₪1,234.50, FR 1 234,50 ₪ (no decimals when whole)."""
    text = f"{amount:,.2f}".removesuffix(".00")
    if lang == "en":
        return f"₪{text}"
    text = text.replace(",", " ").replace(".", ",")
    return f"{text} ₪"


def format_percent(lang, value):
    """Format a percentage: EN 80.8%, FR 80,8 % (no decimal when whole)."""
    text = f"{value:.1f}".removesuffix(".0")
    return f"{text}%" if lang == "en" else f"{text.replace('.', ',')} %"


def format_month(lang, month):
    """Turn '2026-11' into 'Nov 2026' (EN) or 'nov. 2026' (FR)."""
    year, number = month.split("-")
    return f"{MONTHS[lang][int(number) - 1]} {year}"


def format_date(lang, date):
    """Turn '2026-11-03' into '3 Nov 2026' (EN) or '3 nov. 2026' (FR)."""
    return f"{int(date[8:10])} {format_month(lang, date[:7])}"
