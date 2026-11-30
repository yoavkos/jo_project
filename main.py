"""Start Income Tracker in its own window."""
import webview

from app import app

if __name__ == "__main__":
    webview.create_window("Income Tracker", app, width=1240, height=820, min_size=(960, 640))
    webview.start()
