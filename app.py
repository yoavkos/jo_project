"""Flask app: the pages of Income Tracker."""
from flask import Flask, redirect, render_template, request

from i18n import translate

app = Flask(__name__)
language = "en"  # temporary: moves to the Settings sheet in milestone 3


@app.context_processor
def add_translate():
    """Give every page t() and the current language."""
    return {"t": lambda key: translate(language, key), "lang": language}


@app.route("/")
def dashboard():
    """Show the home page."""
    return render_template("dashboard.html")


@app.route("/language/<lang>")
def set_language(lang):
    """Switch the UI language and go back to the same page."""
    global language
    if lang in ("en", "fr"):
        language = lang
    return redirect(request.referrer or "/")
