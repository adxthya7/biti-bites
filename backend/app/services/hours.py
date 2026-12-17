"""Parses the OpenStreetMap-style opening_hours subset found in the catalog ("Mo-Sa 09:00-21:00; Su off")
into weekly segments, and answers open-now questions. All times are Indian Standard Time."""
import re
from datetime import datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))
DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
_TIME = re.compile(r"^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$")


def now_ist() -> datetime:
    return datetime.now(IST)


def _days(spec: str) -> list[int] | None:
    out: list[int] = []
    for part in spec.split(","):
        part = part.strip()
        if "-" in part:
            a, _, b = part.partition("-")
            if a not in DAYS or b not in DAYS:
                return None
            i, j = DAYS.index(a), DAYS.index(b)
            out += list(range(i, j + 1)) if i <= j else list(range(i, 7)) + list(range(0, j + 1))
        elif part in DAYS:
            out.append(DAYS.index(part))
        else:
            return None
    return out


def parse(raw: str | None) -> list[tuple[int, int, int]] | None:
    """Returns (dow, open_min, close_min) segments, or None if the text can't be understood.
    A segment that runs past midnight is split into two. 24/7 gives every day 0-1440."""
    if not raw or not raw.strip():
        return None
    raw = raw.strip()
    if raw in ("24/7", "Mo-Su 00:00-24:00", "00:00-24:00"):
        return [(d, 0, 1440) for d in range(7)]
    week: dict[int, list[tuple[int, int]]] = {}
    for rule in (r.strip() for r in raw.split(";") if r.strip()):
        if rule.startswith("PH") and " " in rule and not rule.startswith("PH,"):
            continue  # public holiday rules are ignored
        if re.match(r"^\d", rule):  # bare times apply to every day
            rule = "Mo-Su " + rule
        m = re.match(r"^([A-Za-z,\- ]+?)\s+(.*)$", rule)
        if not m:
            return None
        spec = ",".join(x for x in m[1].replace(" ", "").split(",") if x != "PH")
        days = _days(spec)
        if days is None:
            return None
        body = m[2].strip()
        if body.lower() in ("off", "closed"):
            for d in days:
                week[d] = []
            continue
        spans = []
        for t in body.split(","):
            tm = _TIME.match(t.strip())
            if not tm:
                return None
            o, c = int(tm[1]) * 60 + int(tm[2]), int(tm[3]) * 60 + int(tm[4])
            if o > 1440 or c > 1440 or o == c:
                return None
            spans.append((o, c))
        for d in days:
            week[d] = spans
    segs: list[tuple[int, int, int]] = []
    for d, spans in week.items():
        for o, c in spans:
            if c > o:
                segs.append((d, o, c))
            else:  # overnight
                segs.append((d, o, 1440))
                segs.append(((d + 1) % 7, 0, c))
    return segs or None


def fmt_min(m: int) -> str:
    m %= 1440
    h, mm = divmod(m, 60)
    return f"{(h % 12) or 12}:{mm:02d} {'AM' if h < 12 else 'PM'}"


def weekly_text(segs: list[tuple[int, int, int]]) -> list[dict]:
    """Display rows; overnight halves are merged back for readability."""
    by_day: dict[int, list[tuple[int, int]]] = {d: [] for d in range(7)}
    for d, o, c in sorted(segs):
        by_day[d].append((o, c))
    rows = []
    for d in range(7):
        parts = []
        for o, c in by_day[d]:
            if o == 0 and c < 1440 and any(oo > 0 and cc == 1440 for oo, cc in by_day[(d - 1) % 7]):
                continue  # shown on the previous day
            if o == 0 and c == 1440:
                parts.append("Open 24 hours")
                continue
            end = c
            if c == 1440:
                nxt = [cc for oo, cc in by_day[(d + 1) % 7] if oo == 0 and cc < 1440]
                if nxt:
                    end = nxt[0]
            parts.append(f"{fmt_min(o)} – {fmt_min(end)}")
        rows.append({"day": DAY_NAMES[d], "hours": ", ".join(parts) or "Closed"})
    return rows


def is_open(segs: list[tuple[int, int, int]] | None, at: datetime | None = None) -> bool | None:
    if not segs:
        return None
    at = at or now_ist()
    d, m = at.weekday(), at.hour * 60 + at.minute
    return any(sd == d and o <= m < c for sd, o, c in segs)
