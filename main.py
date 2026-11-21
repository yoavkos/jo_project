"""Start Income Tracker in its own window."""
import webview

from app import app

if __name__ == "__main__":
    webview.create_window("Income Tracker", app)
    webview.start()
