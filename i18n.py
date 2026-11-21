"""Translations: English and French UI text."""
import json
from pathlib import Path

FOLDER = Path(__file__).parent / "translations"
TEXTS = {lang: json.loads((FOLDER / f"{lang}.json").read_text(encoding="utf-8"))
         for lang in ("en", "fr")}


def translate(lang, key):
    """Return the text for key in the given language."""
    return TEXTS[lang][key]
