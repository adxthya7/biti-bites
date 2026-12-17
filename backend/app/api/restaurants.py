import logging
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from ..core.db import get_db
from ..core.security import optional_user
from ..models import Restaurant, RestaurantHours, RestaurantLocation, SearchHistory, User
from ..schemas import AiQuery, Filters
from ..services import ai, discovery
from ..services import hours as hrs
from ..services.catalog import KINDS, PRICE_BANDS
from ..services.links import external_links

router = APIRouter(prefix="/api", tags=["restaurants"])
log = logging.getLogger("biti.restaurants")
R, L = Restaurant, RestaurantLocation
FiltersQ = Annotated[Filters, Query()]


def need_place(f: Filters) -> None:
    if not (f.city or f.locality or f.pincode or f.q or (f.lat is not None and f.lng is not None) or f.cuisine or f.kind):
        raise HTTPException(422, "Choose a city or share your location")


def log_search(db: Session, f: Filters, user: User | None) -> None:
    if f.page == 1 and (f.q or f.city or f.cuisine):
        db.add(SearchHistory(user_id=user.id if user else None, query=f.q, city=discovery.canonical_city(db, f.city), cuisine=f.cuisine))
        db.commit()


@router.get("/restaurants")
@router.get("/restaurants/search")
def search(f: FiltersQ, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    need_place(f)
    result = discovery.search(db, f, user)
    log_search(db, f, user)
    return result


@router.get("/restaurants/nearby")
@router.get("/location/nearby")
def nearby(f: FiltersQ, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    if f.lat is None or f.lng is None:
        raise HTTPException(422, "lat and lng are required")
    f.city = f.locality = f.q = None
    if f.sort == "recommended":
        f.sort = "distance"
    return discovery.search(db, f, user)


@router.get("/restaurants/top-rated")
def top_rated(f: FiltersQ, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    """Only restaurants that members have rated are ranked here."""
    need_place(f)
    f.min_rating = max(f.min_rating or 0, 1)
    f.sort = "rating"
    return discovery.search(db, f, user)


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    return discovery.stats(db)


@router.get("/home")
def home(city: str | None = Query(None, max_length=80), lat: float | None = Query(None, ge=-90, le=90),
         lng: float | None = Query(None, ge=-180, le=180), db: Session = Depends(get_db),
         user: User | None = Depends(optional_user)):
    prefs = user.preferences if user else None
    cities = discovery.city_list(db)
    city = discovery.canonical_city(db, city or (prefs.preferred_city if prefs else None))
    if not city and lat is None:
        city = cities[0]["name"] if cities else None
    coords = {"lat": lat, "lng": lng} if lat is not None and lng is not None else {}
    base = {"page_size": 8, **({"city": city} if city else {}), **({} if not coords else coords)}
    if coords:
        base.pop("city", None)  # nearby searches use the radius

    def run(**kw):
        return discovery.search(db, Filters(**{**base, **kw}), user)["items"]

    sections = {
        "nearby": discovery.search(db, Filters(**coords, page_size=8, sort="distance"), user)["items"] if coords else [],
        "trending": run(sort="popular", min_quality=6),
        "top_rated": run(sort="rating", min_rating=1),
        "recommended": run(sort="recommended", min_quality=6),
        "budget": run(price_band=[1], min_quality=6, sort="recommended"),
        "premium": run(price_band=[3, 4], min_quality=6, sort="recommended"),
        "hidden_gems": run(independent=True, min_quality=8, sort="recommended"),
        "recent": run(sort="recent"),
    }
    return {"city": city, "sections": sections}


@router.post("/ai/search")
def ai_search(body: AiQuery, db: Session = Depends(get_db), user: User | None = Depends(optional_user)):
    cities = [c["name"] for c in discovery.city_list(db)]
    cuisines = {c["slug"]: c["name"] for c in discovery.cuisine_list(db)}
    parsed, engine = ai.parse_llm(body.query, cities, cuisines), "llm"
    if parsed is None:
        parsed, engine = ai.parse_rules(body.query, cities, cuisines), "rules"
    notes = list(parsed.pop("notes", []))
    near = parsed.pop("near_me", False)
    if parsed.get("locality"):
        exists = db.scalar(select(func.count()).select_from(L).where(func.lower(L.locality).like(f"%{parsed['locality'].lower()}%"),
                                                                     *([L.city == parsed["city"]] if parsed.get("city") else [])).limit(1))
        if not exists:
            notes.append(f"“{parsed['locality']}” isn’t a locality we have listings for")
            parsed.pop("locality")
    data = dict(parsed)
    have_place = data.get("city") or data.get("locality") or data.get("pincode")
    if near and body.lat is not None:
        data.update(lat=body.lat, lng=body.lng)
        data.setdefault("max_distance", 5)
    elif not have_place:
        if body.lat is not None and body.lng is not None:
            data.update(lat=body.lat, lng=body.lng)
        elif body.city:
            data["city"] = discovery.canonical_city(db, body.city)
        else:
            return {"filters": parsed, "notes": notes, "engine": engine, "items": [], "total": 0,
                    "message": "Which city? Add one to your question or share your location. " + f"We cover {', '.join(cities)}."}
    f = Filters(**data, sort="distance" if "lat" in data else "recommended", page_size=12)
    result = discovery.search(db, f, user)
    log_search(db, f, user)
    message = f"{result['total']:,} matching restaurants." if result["total"] else "Nothing matched all of that. Try a higher budget or fewer conditions."
    return {**result, "filters": parsed, "notes": notes, "engine": engine, "message": message}


def get_restaurant(db: Session, rid: int) -> Restaurant:
    row = db.get(R, rid)
    if not row or row.is_hidden:
        raise HTTPException(404, "Restaurant not found")
    return row


@router.get("/restaurants/{rid}")
def detail(rid: int, lat: float | None = None, lng: float | None = None, db: Session = Depends(get_db),
           user: User | None = Depends(optional_user)):
    row = get_restaurant(db, rid)
    loc = row.location
    dist = discovery.distance_expr(lat, lng) if lat is not None and lng is not None else None
    d = float(db.scalar(select(dist).where(L.restaurant_id == rid))) if dist is not None else None
    item = discovery.hydrate(db, [(row, loc, d)], user)[0]
    segs = list(db.execute(select(RestaurantHours.dow, RestaurantHours.open_min, RestaurantHours.close_min)
                           .where(RestaurantHours.restaurant_id == rid)).all())
    db.execute(update(R).where(R.id == rid).values(view_count=R.view_count + 1))
    db.commit()
    area = loc.locality or ""
    item.update(
        hours=hrs.weekly_text([tuple(s) for s in segs]) if segs else [],
        hours_raw=row.hours_raw, source_url=row.source_url,
        links=external_links(row, row.name, f"{area} {loc.city}".strip(), loc.latitude, loc.longitude),
        map_bbox=[loc.longitude - 0.004, loc.latitude - 0.003, loc.longitude + 0.004, loc.latitude + 0.003],
    )
    return item


@router.get("/restaurants/{rid}/external-links")
def links(rid: int, db: Session = Depends(get_db)):
    row = get_restaurant(db, rid)
    loc = row.location
    return external_links(row, row.name, f"{loc.locality or ''} {loc.city}".strip(), loc.latitude, loc.longitude)


@router.get("/location/cities")
def cities(db: Session = Depends(get_db)):
    return discovery.city_list(db)


@router.get("/location/suggest")
def suggest(q: str = Query(min_length=2, max_length=80), kind: Literal["all", "restaurant", "locality"] = "all",
            city: str | None = Query(None, max_length=80), db: Session = Depends(get_db)):
    like, prefix = f"%{q.lower()}%", f"{q.lower()}%"
    city = discovery.canonical_city(db, city)
    out = []
    if kind in ("all", "locality"):
        rows = db.execute(select(L.locality, L.city, func.avg(L.latitude), func.avg(L.longitude), func.count())
                          .where(func.lower(L.locality).like(like), *([L.city == city] if city and kind == "all" else []))
                          .group_by(L.locality, L.city).order_by(func.count().desc()).limit(6)).all()
        out += [{"type": "locality", "text": loc, "secondary": c, "city": c, "latitude": round(la, 5), "longitude": round(lo, 5)}
                for loc, c, la, lo, n in rows]
    if kind in ("all", "restaurant"):
        rows = db.execute(select(R.id, R.name, L.locality, L.city).join(L, L.restaurant_id == R.id)
                          .where(R.is_hidden.is_(False), func.lower(R.name).like(like), *([L.city == city] if city else []))
                          .order_by((func.lower(R.name).like(prefix)).desc(), R.quality.desc()).limit(6)).all()
        out += [{"type": "restaurant", "id": i, "text": n, "secondary": ", ".join(x for x in (loc, c) if x), "city": c} for i, n, loc, c in rows]
    return out


@router.get("/cuisines")
def cuisines(db: Session = Depends(get_db)):
    return {"cuisines": discovery.cuisine_list(db),
            "kinds": [{"slug": s, "name": n} for s, n in KINDS.items()],
            "price_bands": [{"band": b, "symbol": s} for b, s in PRICE_BANDS.items()]}
