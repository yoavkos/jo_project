"""Flask app: the pages of Income Tracker."""
from flask import Flask, redirect, render_template, request

import storage
from i18n import translate

app = Flask(__name__)


def language():
    """Return the chosen UI language, saved in the Settings sheet."""
    return storage.get_setting("language", "en")


@app.context_processor
def add_translate():
    """Give every page t() and the current language."""
    lang = language()
    return {"t": lambda key: translate(lang, key), "lang": lang}


@app.errorhandler(storage.FileOpenError)
def file_open(error):
    """Ask the user to close income.xlsx in Excel."""
    return render_template("message.html", key="file_open"), 409


@app.route("/")
def dashboard():
    """Show the home page."""
    return render_template("dashboard.html")


@app.route("/language/<lang>")
def set_language(lang):
    """Switch the UI language and go back to the same page."""
    if lang in ("en", "fr"):
        storage.set_setting("language", lang)
    return redirect(request.referrer or "/")
