# PyInstaller build recipe: Mac app (Income Tracker.app) and a Windows test build.
import sys

a = Analysis(["main.py"], datas=[("templates", "templates"), ("translations", "translations"), ("static", "static")])
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="Income Tracker", console=False)
coll = COLLECT(exe, a.binaries, a.datas, name="Income Tracker")

if sys.platform == "darwin":
    app = BUNDLE(coll, name="Income Tracker.app", bundle_identifier="local.incometracker")
