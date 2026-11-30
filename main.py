"""Start Income Tracker in its own window. With --demo, open the demo data instead of the real data."""
import os
import sys

import webview

if __name__ == "__main__":
    if "--demo" in sys.argv:
        import demo
        if not (demo.DEMO_DIR / "income.xlsx").exists():
            demo.build()
        os.environ["INCOME_TRACKER_DATA"] = str(demo.DEMO_DIR)
    from app import app  # after the data folder is chosen

    title = "Income Tracker — DEMO" if "--demo" in sys.argv else "Income Tracker"
    webview.create_window(title, app, width=1240, height=820, min_size=(960, 640))
    webview.start()
