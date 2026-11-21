"""Where the app keeps its data: Documents/Income Tracker, on Mac and Windows."""
import os
from pathlib import Path


def data_dir():
    """Return the data folder (INCOME_TRACKER_DATA overrides it), creating it if needed."""
    folder = Path(os.environ.get("INCOME_TRACKER_DATA") or Path.home() / "Documents" / "Income Tracker")
    folder.mkdir(parents=True, exist_ok=True)
    return folder
