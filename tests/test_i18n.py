"""Tests for money and month formatting."""
from i18n import TEXTS, format_money, format_month


def test_money_english():
    """English: shekel sign first, comma thousands, decimals only when needed."""
    assert format_money("en", 1234.5) == "₪1,234.50"
    assert format_money("en", 9500) == "₪9,500"


def test_money_french():
    """French: narrow space thousands, comma decimals, shekel sign last."""
    assert format_money("fr", 1234.5) == "1 234,50 ₪"
    assert format_money("fr", 9500) == "9 500 ₪"


def test_month_names():
    """Months show a short name and the year."""
    assert format_month("en", "2026-11") == "Nov 2026"
    assert format_month("fr", "2027-02") == "févr. 2027"


def test_both_languages_have_the_same_keys():
    """Every text exists in both languages, so no page breaks after a switch."""
    assert TEXTS["en"].keys() == TEXTS["fr"].keys()
