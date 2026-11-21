# Income Tracker — Implementation Plan

Based on [SPEC.md](SPEC.md) v0.3. Developed on Windows (Python 3.12), runs on her MacBook
(Apple M2 → the build targets Apple Silicon / arm64, on GitHub's `macos-latest` machines, which are Apple Silicon).

## 1. Project structure
```
JO-project/
  main.py                entry point: start Flask in the background, open the pywebview window
  app.py                 Flask app: routes only, thin
  storage.py             Excel read/write, ids, backups, "file is open" check
  calc.py                all money logic: received, earned, prepaid, owed, threshold, proration
  i18n.py                load translations, format numbers/dates per language
  paths.py               where data lives (Documents/Income Tracker), works on Mac and Windows
  translations/  en.json  fr.json
  templates/     base.html + one page per screen
  static/        style.css  chart.umd.min.js  icon.icns
  tests/         test_storage.py  test_calc.py
  requirements.txt       flask, openpyxl, pywebview, pytest, pyinstaller
  .github/workflows/build-mac.yml   builds Income Tracker.app on a Mac machine
```
Data (not in the project): `Documents/Income Tracker/income.xlsx`, `backups/`, `exports/`.

## 2. Key design decisions
- **Layers:** `storage.py` knows Excel only, `calc.py` knows money only (pure functions,
  no Excel, no Flask), `app.py` connects them to pages. The money logic is easy to test.
- **Storage API:** `read(sheet)`, `add(sheet, row)`, `update(sheet, id, row)`,
  `delete(sheet, id)`. Rows are plain dicts. Sheets and columns defined once in a `SCHEMA` dict.
- **Safe writes:** check "open in Excel" (Windows lock or Mac `~$` marker) → copy to
  `backups/` (keep 30) → save to a temp file → replace `income.xlsx`.
- **Own window:** `main.py` starts Flask on a free port at `127.0.0.1`, then opens a
  pywebview window on it. Closing the window stops everything.
- **Cross-platform:** all paths via `pathlib` + `paths.py`; number/date formatting done in our
  code, not by the OS; a `DATA_DIR` environment variable overrides the data folder for tests.
- **Pages:** server-rendered HTML forms; JavaScript only for charts.
- **Language:** stored in `Settings`; every text goes through `t("key")`.

## 3. Milestones
One at a time, with approval before each. **The Mac build comes early**, so every later
milestone can be tried on her MacBook, not only on Windows.

| # | Milestone | Done when |
|---|-----------|-----------|
| 1 | **Skeleton** — git repo, venv, `main.py` + empty Flask app in a pywebview window, `base.html` with navigation and EN/FR toggle | The window opens on Windows; toggle switches language |
| 2 | **Mac build** — private GitHub repo, PyInstaller spec, `build-mac.yml`, app icon, install guide in `INSTALL.md` | GitHub builds the Mac zip successfully (done: v0.2). Trying it on her MacBook moves to milestone 13 |
| 3 | **Storage** — `paths.py`, `storage.py`, backups, open-file check | `test_storage.py` passes; `income.xlsx` created in Documents on both systems |
| 4 | **Salary** — list + add / edit / delete | Salary rows appear in the app and in Excel |
| 5 | **Money logic** — `calc.py`: received, earned, prepaid, owed, proportional price, threshold, room left, safe monthly average | `test_calc.py` passes on the SPEC 4.4 and 5.4 examples |
| 6 | **Private lessons** — clients, packages, monthly lessons grid, client page, "no lessons left" warning | The Dana example works in the app |
| 7 | **Classes** — semesters, schools, groups, children, payments, copy semester, "owes money" filter | The group example works in the app |
| 8 | **Dashboard** — threshold gauge, room left, this month, prepaid / owed, receipts counter | Numbers match `calc.py` on sample data |
| 9 | **Summaries** — monthly, yearly (with previous year), cash table | Totals match the dashboard |
| 10 | **Charts** — stability chart, cumulative threshold chart | Charts render offline |
| 11 | **Accountant report** — period picker, method × receipt status table, payments list, export | Exported file opens in Excel with the right totals |
| 12 | **Settings + French** — settings page, full `fr.json`, number/date formats | Every screen fully in French after one click |
| 13 | **Release** — demo-data script, first install on her MacBook (INSTALL.md), final check of all screens on the Mac, version 1.0 release | She uses it on real data |

## 4. Testing
- `pytest` for `storage.py` and `calc.py`, run on Windows and in the Mac build workflow.
- Each milestone checked in the app window on Windows with demo data; from milestone 2 on,
  also on the Mac after each release.

## 5. Notes
- The app is not signed by Apple (that costs $99/year). First launch needs one approval in
  System Settings; after that it opens normally.
- Building on GitHub's Mac machines is free within the monthly allowance; one build takes a few minutes.
- Chart.js is downloaded once from its official CDN into `static/`.
