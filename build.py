"""בונה את האתר: src/ -> dist/live/ (התיקייה שעולה לאוויר). הרצה: python3 build.py"""
import json, pathlib, re, shutil
root = pathlib.Path(__file__).parent; src, live = root/"src", root/"dist"/"live"
shutil.rmtree(live, ignore_errors=True); (live/"fonts").mkdir(parents=True)
js = [src/f for f in ("util.js", "xlsx-read.js", "main.js", "record.js", "room.js", "staff.js", "community.js", "lively.js", "events.js", "meet.js", "work.js", "usage.js", "game.js", "admin.js")]
# ביטוי רגולרי עם lookbehind מפיל אייפונים ישנים
for p in js:
    if re.search(r"\(\?<[=!]", p.read_text("utf-8")): raise SystemExit("lookbehind: " + p.name)
T = json.loads((src/"texts.json").read_text("utf-8")); T.pop("_הסבר", None); T["bank"] = {k: 1 for k in T["bank"]}; T["avot"] = json.loads((src/"avot.json").read_text("utf-8"))
parts = [js[0].read_text("utf-8"), "const T = " + json.dumps(T, ensure_ascii=False, separators=(",", ":")) + ";"] + [p.read_text("utf-8") for p in js[1:]] + ["boot();"]
(live/"app.js").write_text("\n".join(parts), "utf-8")
for f in ("index.html", "styles.css", "config.js", "_headers"): shutil.copy(src/f, live/f)
shutil.copy(src/"vendor"/"supabase-2.117.2.js", live/"supabase.js"); shutil.copy(src/"assets"/"logo.webp", live/"logo.webp"); shutil.copy(src/"assets"/"books.svg", live/"books.svg")
for f in (src/"assets").glob("*.woff2"): shutil.copy(f, live/"fonts"/f.name)
print("built", {f.name: f.stat().st_size for f in live.rglob("*") if f.is_file()})
