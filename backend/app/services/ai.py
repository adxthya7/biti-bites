"""BITI AI: turns a sentence into search filters. It never generates restaurant data; results always come from the database."""
import json
import logging
import re

import httpx

from ..core.config import get_settings
from .catalog import CITY_ALIASES, KIND_WORDS, KINDS

log = logging.getLogger("biti.ai")
FLAGS = ("near_me", "open_now", "open_late", "pure_veg")
# Things people ask for that the catalog has no data on. We say so rather than guess.
UNSUPPORTED = {
    "romantic": "ambience", "date night": "ambience", "birthday": "occasions", "anniversary": "occasions", "business": "occasions",
    "family": "family-friendliness", "outdoor": "outdoor seating", "rooftop": "outdoor seating", "al fresco": "outdoor seating",
    "parking": "parking", "non veg": "non-veg labels (only pure-veg is recorded)", "non-veg": "non-veg labels (only pure-veg is recorded)",
    "nonveg": "non-veg labels (only pure-veg is recorded)", "live music": "live music",
}


def parse_rules(text: str, cities: list[str], cuisines: dict[str, str]) -> dict:
    """cuisines: slug -> display name."""
    t = " " + re.sub(r"\s+", " ", text.lower().strip()) + " "
    has = lambda p: re.search(p, t) is not None
    f: dict = {"kind": [], "notes": []}
    for name in cities:
        if has(rf"\b{re.escape(name.lower().replace('-', ' '))}\b") or has(rf"\b{re.escape(name.lower())}\b"):
            f["city"] = name
    for alias, name in CITY_ALIASES.items():
        if name in cities and has(rf"\b{alias}\b"):
            f["city"] = name
    for slug, name in cuisines.items():
        if has(rf"\b{re.escape(name.lower())}\b") or has(rf"\b{re.escape(slug.replace('-', ' '))}\b"):
            f["cuisine"] = slug
            break
    if m := re.search(r"(?:under|below|less than|within|upto|up to|max(?:imum)?)\s*(?:₹|rs\.?|inr)?\s*([\d,]{3,})", t):
        f["max_cost"] = int(m[1].replace(",", ""))
    elif has(r"\b(cheap|affordable|budget|pocket.friendly)\b"):
        f["price_band"] = [1]
    elif has(r"\b(premium|luxury|fine dining|expensive)\b"):
        f["price_band"] = [3, 4]
    if m := re.search(r"(\d(?:\.\d)?)\s*(?:\+|stars?|and above)", t):
        if 1 <= float(m[1]) <= 5:
            f["min_rating"] = float(m[1])
    elif has(r"\b(best|top|highly.rated|top.rated)\b"):
        f["min_rating"] = 4.0
        f["notes"].append("ratings come from BITI BITES member reviews")
    if m := re.search(r"within\s*(\d{1,2})\s*km", t):
        f["max_distance"] = int(m[1])
    if has(r"\b(near me|nearby|around me|close to me)\b"):
        f["near_me"] = True
    if has(r"\bopen now\b|\bopen right now\b"):
        f["open_now"] = True
    if has(r"\bopen late\b|\blate night\b"):
        f["open_late"] = True
    if has(r"(?<!non )(?<!non-)(?<!non)\b(pure )?veg(etarian)?\b") and not has(r"non.?veg"):
        f["pure_veg"] = True
        f["notes"].append("“vegetarian” is matched to pure-veg restaurants, the only veg label in our data")
    for word, kind in sorted(KIND_WORDS.items(), key=lambda x: -len(x[0])):
        if has(rf"\b{re.escape(word)}\b") and kind not in f["kind"]:
            f["kind"].append(kind)
    for word, what in UNSUPPORTED.items():
        if has(rf"\b{re.escape(word)}\b"):
            f["notes"].append(f"our listings don’t include {what}, so that wasn’t used")
    if m := re.search(r"\b\d{6}\b", t):
        f["pincode"] = m[0]
    if m := re.search(r"\b(?:in|at|around)\s+([a-z][a-z ]{2,30}?)(?=\s*(?:,|under|below|with|for|open|$))", t):
        place = m[1].strip()
        known = {c.lower() for c in cities} | set(CITY_ALIASES)
        if place not in known and place not in KIND_WORDS:
            f["locality"] = place.title()
    f["notes"] = list(dict.fromkeys(f["notes"]))
    return f


def parse_llm(text: str, cities: list[str], cuisines: dict[str, str], transport=None) -> dict | None:
    s = get_settings()
    if not (s.anthropic_api_key and s.anthropic_model):
        return None
    prompt = (
        "Convert a restaurant request in India into JSON filters. Reply with JSON only. Keys (all optional): "
        f"city (one of {cities}), locality, cuisine (one of {list(cuisines)}), kind (list from {list(KINDS)}), "
        "max_cost (rupees for two), price_band (list of 1-4), min_rating, max_distance (km), "
        f"{', '.join(FLAGS)} (booleans), notes (list of short strings for requested things you could not map, e.g. ambience, parking). "
        "Never name restaurants.")
    try:
        with httpx.Client(transport=transport, timeout=12) as c:
            res = c.post("https://api.anthropic.com/v1/messages",
                         headers={"x-api-key": s.anthropic_api_key, "anthropic-version": "2023-06-01"},
                         json={"model": s.anthropic_model, "max_tokens": 300, "system": prompt,
                               "messages": [{"role": "user", "content": text}]})
        res.raise_for_status()
        raw = res.json()["content"][0]["text"]
        return sanitise(json.loads(raw[raw.index("{"): raw.rindex("}") + 1]), cities, cuisines)
    except Exception as exc:  # any failure falls back to the rule parser
        log.warning("LLM parse failed: %s", type(exc).__name__)
        return None


def sanitise(d: dict, cities: list[str], cuisines: dict[str, str]) -> dict:
    out: dict = {"kind": [k for k in d.get("kind") or [] if k in KINDS],
                 "notes": [str(n)[:80] for n in (d.get("notes") or [])][:4]}
    if d.get("city") in cities:
        out["city"] = d["city"]
    if isinstance(d.get("locality"), str):
        out["locality"] = d["locality"][:60]
    if d.get("cuisine") in cuisines:
        out["cuisine"] = d["cuisine"]
    if isinstance(d.get("price_band"), list):
        out["price_band"] = [b for b in d["price_band"] if b in (1, 2, 3, 4)]
    for key, lo, hi in (("max_cost", 100, 100000), ("min_rating", 1, 5), ("max_distance", 1, 50)):
        if isinstance(d.get(key), (int, float)) and lo <= d[key] <= hi:
            out[key] = d[key]
    for flag in FLAGS:
        if d.get(flag) is True:
            out[flag] = True
    return out
