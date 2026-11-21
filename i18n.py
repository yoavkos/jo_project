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


def format_month(lang, month):
    """Turn '2026-11' into 'Nov 2026' (EN) or 'nov. 2026' (FR)."""
    year, number = month.split("-")
    return f"{MONTHS[lang][int(number) - 1]} {year}"
