"""Load restaurant CSV exports into the catalog.

    python -m app.importer data/*.csv [--report-dir reports]

Expected columns: id,name,kind,cuisines,diet,locality,city,state,pincode,address,lat,lon,hours,
cost_for_two,price_band,menu_items,url. Safe to re-run: rows whose source id already exists are skipped.
Rows that fail validation are written to <report-dir>/rejected.csv with the reason; merged duplicates
are listed in merged.csv. Nothing is invented: unknown values stay empty.
"""
import argparse
import csv
import json
import re
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

from sqlalchemy import text

from .core.db import engine
from .services import hours as hrs
from .services.catalog import KINDS, cuisine_label, slugify
from .services.places_math import haversine_km

csv.field_size_limit(10**9)
SWEET_WORDS = re.compile(r"sweet|mithai|halwai|ice ?cream|kulfi|rabdi|dairy|bakery|cake|dessert|creamery|gelato|chocolate", re.I)
DESSERTY = {"desserts", "bakery", "beverages", "coffee", "tea"}
MAX_CITY_KM = 60


def g(row: dict, key: str) -> str:
    return (row.get(key) or "").strip()


def norm_name(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def clean_row(row: dict, source_file: str) -> tuple[dict | None, str | None]:
    name = re.sub(r"\s+", " ", g(row, "name"))
    sid = g(row, "id")
    if not sid or not name:
        return None, "missing id or name"
    if len(name) > 150:
        return None, "name longer than 150 characters"
    city = g(row, "city")
    if not city:
        return None, "missing city"
    city = "-".join(w.capitalize() for w in city.split("-")) if "-" in city else city.title()
    try:
        lat, lon = float(g(row, "lat")), float(g(row, "lon"))
    except ValueError:
        return None, "missing or invalid coordinates"
    if not (6 < lat < 38 and 68 < lon < 98):
        return None, "coordinates outside India"
    kind = g(row, "kind") or "restaurant"
    if kind not in KINDS:
        return None, f"unknown kind '{kind}'"
    cuisines = []
    for c in g(row, "cuisines").split(";"):
        c = slugify(c)
        if c and c not in cuisines:
            cuisines.append(c)
    # The source tags some chains and general restaurants as "sweets"; keep it only when the data supports it.
    if kind == "sweets" and cuisines and not (set(cuisines) & DESSERTY) and not SWEET_WORDS.search(name):
        kind = "restaurant"
    pin = g(row, "pincode")
    pin = pin if re.fullmatch(r"\d{6}", pin) else None
    cost = int(g(row, "cost_for_two")) if g(row, "cost_for_two").isdigit() else None
    if cost is not None and not (50 <= cost <= 20000):
        cost = None
    band = int(g(row, "price_band")) if g(row, "price_band") in ("1", "2", "3", "4") else None
    if cost is None:
        band = band  # a band without a cost is still useful
    diet = g(row, "diet") or None
    url = g(row, "url")
    raw_hours = g(row, "hours") or None
    segs = hrs.parse(raw_hours)
    menu = int(g(row, "menu_items")) if g(row, "menu_items").isdigit() else 0
    r = dict(source_id=sid, name=name, kind=kind, cuisines=cuisines, diet=diet if diet in ("pure-veg", "halal") else None,
             locality=g(row, "locality") or None, city=city, state=g(row, "state") or None, pincode=pin,
             address=g(row, "address")[:500] or None, lat=lat, lon=lon, hours_raw=raw_hours if segs else None, segs=segs or [],
             cost=cost, band=band, menu=menu, url=url if url.startswith("https://indiarestros.com/r/") else None, file=source_file)
    r["quality"] = (2 * bool(segs) + 2 * (cost is not None) + bool(cuisines) + bool(r["address"]) + bool(r["locality"])
                    + bool(pin) + (menu > 0) + bool(band))
    return r, None


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--report-dir", default="reports")
    args = ap.parse_args(argv)
    out = Path(args.report_dir)
    out.mkdir(parents=True, exist_ok=True)

    rows, rejected = [], []
    read = 0
    for f in args.files:
        with open(f, newline="", encoding="utf-8-sig") as fh:
            for raw in csv.DictReader(fh):
                read += 1
                r, why = clean_row(raw, Path(f).name)
                if why:
                    rejected.append({"file": Path(f).name, "id": g(raw, "id"), "name": g(raw, "name"), "reason": why})
                else:
                    rows.append(r)

    # Coordinates far from the city's centre are almost certainly wrong.
    centres = {}
    by_city = defaultdict(list)
    for r in rows:
        by_city[r["city"]].append(r)
    for c, rs in by_city.items():
        if len(rs) >= 20:
            centres[c] = (statistics.median(x["lat"] for x in rs), statistics.median(x["lon"] for x in rs))
    kept = []
    for r in rows:
        c = centres.get(r["city"])
        if c and haversine_km(c, (r["lat"], r["lon"])) > MAX_CITY_KM:
            rejected.append({"file": r["file"], "id": r["source_id"], "name": r["name"], "reason": f"more than {MAX_CITY_KM} km from {r['city']}"})
        else:
            kept.append(r)

    # Merge listings of the same name within ~100 m (the source repeats some outlets under several ids).
    groups = defaultdict(list)
    for r in kept:
        groups[(r["city"].lower(), norm_name(r["name"]), round(r["lat"], 3), round(r["lon"], 3))].append(r)
    merged_log, unique = [], []
    for members in groups.values():
        members.sort(key=lambda x: (-x["quality"], x["source_id"]))
        win = members[0]
        for m in members[1:]:
            for c in m["cuisines"]:
                if c not in win["cuisines"]:
                    win["cuisines"].append(c)
            for k in ("locality", "address", "pincode", "hours_raw", "cost", "band", "url"):
                if win[k] is None and m[k] is not None:
                    win[k] = m[k]
            if not win["segs"] and m["segs"]:
                win["segs"] = m["segs"]
            win["menu"] = max(win["menu"], m["menu"])
            merged_log.append({"kept": win["source_id"], "merged": m["source_id"], "name": win["name"], "city": win["city"]})
        unique.append(win)

    name_counts = Counter((r["city"], norm_name(r["name"])) for r in unique)
    for r in unique:
        r["chain"] = name_counts[(r["city"], norm_name(r["name"]))] >= 5

    with engine.begin() as conn:
        existing = {x[0] for x in conn.execute(text("select source_id from restaurants where source_id is not null"))}
        new = [r for r in unique if r["source_id"] not in existing]
        start = conn.execute(text("select coalesce(max(id),0) from restaurants")).scalar()
        cmap = dict(conn.execute(text("select slug, id from cuisines")).all())
        missing = sorted({c for r in new for c in r["cuisines"]} - set(cmap))
        if missing:
            conn.execute(text("insert into cuisines (slug, name) values (:s, :n)"), [{"s": s, "n": cuisine_label(s)} for s in missing])
            cmap = dict(conn.execute(text("select slug, id from cuisines")).all())
        raw = conn.connection.driver_connection

        def copy(table, cols, data):
            with raw.cursor() as cur, cur.copy(f"COPY {table} ({','.join(cols)}) FROM STDIN") as cp:
                for row in data:
                    cp.write_row(row)

        ids = {r["source_id"]: start + i + 1 for i, r in enumerate(new)}
        copy("restaurants", ["id", "source_id", "name", "kind", "diet", "cost_for_two", "price_band", "menu_count", "hours_raw",
                             "source_url", "is_chain", "quality", "rating_count", "is_hidden", "view_count", "created_at"],
             ([ids[r["source_id"]], r["source_id"], r["name"], r["kind"], r["diet"], r["cost"], r["band"], r["menu"], r["hours_raw"],
               r["url"], r["chain"], r["quality"], 0, False, 0, "now()"] for r in new))
        copy("restaurant_locations", ["restaurant_id", "latitude", "longitude", "address", "locality", "city", "state", "pincode"],
             ([ids[r["source_id"]], r["lat"], r["lon"], r["address"], r["locality"], r["city"], r["state"], r["pincode"]] for r in new))
        copy("restaurant_cuisines", ["restaurant_id", "cuisine_id"],
             ([ids[r["source_id"]], cmap[c]] for r in new for c in r["cuisines"]))
        copy("restaurant_hours", ["restaurant_id", "dow", "open_min", "close_min"],
             ([ids[r["source_id"]], d, o, c] for r in new for d, o, c in r["segs"]))
        conn.execute(text("select setval(pg_get_serial_sequence('restaurants','id'), (select max(id) from restaurants))"))
        conn.execute(text("analyze restaurants; analyze restaurant_locations; analyze restaurant_hours; analyze restaurant_cuisines"))

    def dump(name, data, fields):
        with open(out / name, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=fields)
            w.writeheader()
            w.writerows(data)

    dump("rejected.csv", rejected, ["file", "id", "name", "reason"])
    dump("merged.csv", merged_log, ["kept", "merged", "name", "city"])
    summary = {
        "rows_read": read, "rejected": len(rejected), "rejected_reasons": Counter(x["reason"].split(" from ")[0] if "km from" in x["reason"] else x["reason"] for x in rejected),
        "merged_duplicates": len(merged_log), "unique_listings": len(unique), "already_in_database": len(unique) - len(new),
        "imported": len(new), "with_hours": sum(1 for r in new if r["segs"]), "with_cost": sum(1 for r in new if r["cost"]),
        "with_cuisines": sum(1 for r in new if r["cuisines"]), "pure_veg": sum(1 for r in new if r["diet"] == "pure-veg"),
        "without_usable_hours": sum(1 for r in new if not r["segs"]),
        "per_city": Counter(r["city"] for r in new),
    }
    (out / "import-summary.json").write_text(json.dumps(summary, indent=2, default=dict))
    print(json.dumps(summary, indent=2, default=dict))
    return 0


if __name__ == "__main__":
    sys.exit(main())
