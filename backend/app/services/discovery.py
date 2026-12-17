"""Catalog search: every filter and sort runs in SQL over the restaurants we hold."""
import math
import time
from datetime import date

from sqlalchemy import case, cast, exists, func, or_, select, String
from sqlalchemy.orm import Session

from ..models import (Cuisine, Favourite, Restaurant, RestaurantCuisine, RestaurantHours, RestaurantImage,
                      RestaurantLocation, User)
from . import hours as hrs
from .catalog import CITY_ALIASES, KINDS, PRICE_BANDS, slugify

R, L = Restaurant, RestaurantLocation
_cache: dict[str, tuple[float, object]] = {}


def cached(key: str, ttl: int, fn):
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < ttl:
        return hit[1]
    val = fn()
    _cache[key] = (time.monotonic(), val)
    return val


def clear_cache() -> None:
    _cache.clear()


def city_list(db: Session) -> list[dict]:
    def load():
        rows = db.execute(select(L.city, func.max(L.state), func.count(), func.avg(L.latitude), func.avg(L.longitude))
                          .join(R, R.id == L.restaurant_id).where(R.is_hidden.is_(False))
                          .group_by(L.city).order_by(func.count().desc())).all()
        return [{"name": c, "slug": slugify(c), "state": s, "count": n, "latitude": round(la, 4), "longitude": round(lo, 4)}
                for c, s, n, la, lo in rows]
    return cached("cities", 600, load)


def canonical_city(db: Session, name: str | None) -> str | None:
    if not name:
        return None
    key = slugify(CITY_ALIASES.get(name.strip().lower(), name))
    for c in city_list(db):
        if c["slug"] == key or slugify(c["name"].replace("-", " ")) == key:
            return c["name"]
    return name.strip()


def stats(db: Session) -> dict:
    def load():
        total = db.scalar(select(func.count()).select_from(R).where(R.is_hidden.is_(False)))
        one = lambda *c: db.scalar(select(func.count()).select_from(R).where(R.is_hidden.is_(False), *c))
        return {"restaurants": total, "pure_veg": one(R.diet == "pure-veg"), "with_cost": one(R.cost_for_two.is_not(None)),
                "with_hours": one(exists().where(RestaurantHours.restaurant_id == R.id)),
                "with_menu": one(R.menu_count > 0), "cities": len(city_list(db))}
    return cached("stats", 600, load)


def cuisine_list(db: Session) -> list[dict]:
    def load():
        rows = db.execute(select(Cuisine.slug, Cuisine.name, func.count()).join(RestaurantCuisine, RestaurantCuisine.cuisine_id == Cuisine.id)
                          .group_by(Cuisine.id).order_by(func.count().desc())).all()
        return [{"slug": s, "name": n, "count": c} for s, n, c in rows]
    return cached("cuisines", 600, load)


def distance_expr(lat: float, lng: float):
    p1, p2 = math.radians(lat), func.radians(L.latitude)
    dlat, dlon = func.radians(L.latitude - lat) / 2, math.radians(1) * (L.longitude - lng) / 2
    a = func.power(func.sin(dlat), 2) + math.cos(p1) * func.cos(p2) * func.power(func.sin(dlon), 2)
    return 12742 * func.asin(func.sqrt(func.least(a, 1.0)))


def _hours_cover(minute_expr: int, dow: int):
    return exists().where(RestaurantHours.restaurant_id == R.id, RestaurantHours.dow == dow,
                          RestaurantHours.open_min <= minute_expr, RestaurantHours.close_min > minute_expr)


def build_filters(db: Session, f) -> tuple[list, object | None]:
    w = [R.is_hidden.is_(False)]
    dist = None
    city = canonical_city(db, f.city)
    if city:
        w.append(L.city == city)
    if f.locality:
        w.append(func.lower(L.locality).like(f"%{f.locality.lower()}%"))
    if f.pincode:
        w.append(L.pincode == f.pincode)
    if f.q:
        q = f.q.strip().lower()
        like = f"%{q}%"
        conds = [func.lower(R.name).like(like), func.lower(L.locality).like(like), func.lower(L.address).like(like),
                 exists().where(RestaurantCuisine.restaurant_id == R.id, RestaurantCuisine.cuisine_id == Cuisine.id,
                                Cuisine.slug.like(f"%{slugify(q)}%"))]
        if q.isdigit() and len(q) == 6:
            conds.append(L.pincode == q)
        w.append(or_(*conds))
    if f.cuisine:
        w.append(exists().where(RestaurantCuisine.restaurant_id == R.id, RestaurantCuisine.cuisine_id == Cuisine.id, Cuisine.slug == f.cuisine))
    if f.kind:
        w.append(R.kind.in_(f.kind))
    if f.pure_veg:
        w.append(R.diet == "pure-veg")
    if f.price_band:
        w.append(R.price_band.in_(f.price_band))
    if f.min_cost is not None:
        w.append(R.cost_for_two >= f.min_cost)
    if f.max_cost is not None:
        w.append(R.cost_for_two <= f.max_cost)
    if f.min_rating:
        w.append(R.rating_avg >= f.min_rating)
    if f.independent:
        w.append(R.is_chain.is_(False))
    if f.min_quality:
        w.append(R.quality >= f.min_quality)
    if f.lat is not None and f.lng is not None:
        dist = distance_expr(f.lat, f.lng)
        radius = f.max_distance or (None if (city or f.locality or f.q or f.pincode) else 15)
        if radius:
            dlat = radius / 111.0
            dlng = radius / (111.0 * max(math.cos(math.radians(f.lat)), 0.2))
            w += [L.latitude.between(f.lat - dlat, f.lat + dlat), L.longitude.between(f.lng - dlng, f.lng + dlng), dist <= radius]
    now = hrs.now_ist()
    if f.open_now:
        w.append(_hours_cover(now.hour * 60 + now.minute, now.weekday()))
    if f.open_late:
        w.append(_hours_cover(23 * 60, now.weekday()))
    return w, dist


def order_by(f, dist, prefs):
    today = date.today().isoformat()
    shuffle = func.md5(func.concat(cast(R.id, String), today))  # stable within a day, varies between days
    cost_last = lambda col, desc: (col.desc() if desc else col.asc()).nulls_last()
    if f.sort == "rating":
        return [R.rating_avg.desc().nulls_last(), R.rating_count.desc(), R.quality.desc(), shuffle]
    if f.sort == "reviews":
        return [R.rating_count.desc(), R.quality.desc(), shuffle]
    if f.sort == "distance":
        return [dist.asc() if dist is not None else R.id.asc(), R.quality.desc()]
    if f.sort == "price_low":
        return [cost_last(R.cost_for_two, False), R.quality.desc(), shuffle]
    if f.sort == "price_high":
        return [cost_last(R.cost_for_two, True), R.quality.desc(), shuffle]
    if f.sort == "popular":
        return [R.view_count.desc(), R.rating_count.desc(), R.quality.desc(), shuffle]
    if f.sort == "recent":
        return [R.created_at.desc(), R.id.desc()]
    score = R.quality + case((R.is_chain.is_(False), 1), else_=0) + func.coalesce(R.rating_avg, 0) * func.ln(R.rating_count + 1)
    if prefs and prefs.favourite_cuisines:
        score = score + case((exists().where(RestaurantCuisine.restaurant_id == R.id, RestaurantCuisine.cuisine_id == Cuisine.id,
                                             Cuisine.slug.in_(prefs.favourite_cuisines)), 3), else_=0)
    if prefs and prefs.max_cost_for_two:
        score = score + case((R.cost_for_two <= prefs.max_cost_for_two, 1.5), else_=0)
    if prefs and prefs.food_preference == "vegetarian":
        score = score + case((R.diet == "pure-veg", 3), else_=0)
    if dist is not None:
        score = score + func.greatest(0, 5 - dist * 0.25)
    return [score.desc(), shuffle]


def search(db: Session, f, user: User | None = None) -> dict:
    where, dist = build_filters(db, f)
    base = select(R.id).join(L, L.restaurant_id == R.id).where(*where)
    total = db.scalar(select(func.count()).select_from(base.subquery()))
    cols = [R, L] + ([dist.label("dist")] if dist is not None else [])
    q = (select(*cols).join(L, L.restaurant_id == R.id).where(*where)
         .order_by(*order_by(f, dist, user.preferences if user else None), R.id)
         .offset((f.page - 1) * f.page_size).limit(f.page_size))
    rows = db.execute(q).all()
    items = hydrate(db, [(r[0], r[1], r[2] if dist is not None else None) for r in rows], user)
    return {"items": items, "total": total, "page": f.page, "pages": max(1, math.ceil(total / f.page_size))}


def hydrate(db: Session, rows: list[tuple], user: User | None) -> list[dict]:
    """rows: (Restaurant, Location, distance_km|None) -> API dicts, with cuisines, open status, favourites."""
    ids = [r.id for r, _, _ in rows]
    if not ids:
        return []
    cuisines: dict[int, list[str]] = {}
    for rid, name in db.execute(select(RestaurantCuisine.restaurant_id, Cuisine.name).join(Cuisine).where(RestaurantCuisine.restaurant_id.in_(ids))
                                .order_by(Cuisine.name)):
        cuisines.setdefault(rid, []).append(name)
    segs: dict[int, list] = {}
    for rid, d, o, c in db.execute(select(RestaurantHours.restaurant_id, RestaurantHours.dow, RestaurantHours.open_min, RestaurantHours.close_min)
                                   .where(RestaurantHours.restaurant_id.in_(ids))):
        segs.setdefault(rid, []).append((d, o, c))
    images: dict[int, list[str]] = {}
    for rid, url in db.execute(select(RestaurantImage.restaurant_id, RestaurantImage.url).where(RestaurantImage.restaurant_id.in_(ids)).order_by(RestaurantImage.id)):
        images.setdefault(rid, []).append(url)
    favs = set(db.scalars(select(Favourite.restaurant_id).where(Favourite.user_id == user.id, Favourite.restaurant_id.in_(ids)))) if user else set()
    now = hrs.now_ist()
    out = []
    for r, loc, dist in rows:
        out.append({
            "id": r.id, "name": r.name, "kind": r.kind, "kind_label": KINDS.get(r.kind, r.kind), "cuisines": cuisines.get(r.id, []),
            "diet": r.diet, "pure_veg": r.diet == "pure-veg", "locality": loc.locality, "city": loc.city, "state": loc.state, "pincode": loc.pincode,
            "address": loc.address, "latitude": loc.latitude, "longitude": loc.longitude,
            "distance_km": round(float(dist), 2) if dist is not None else None,
            "cost_for_two": r.cost_for_two, "price_band": r.price_band, "price_symbol": PRICE_BANDS.get(r.price_band),
            "menu_count": r.menu_count, "open_now": hrs.is_open(segs.get(r.id), now), "has_hours": r.id in segs,
            "rating": round(r.rating_avg, 1) if r.rating_avg else None, "rating_count": r.rating_count,
            "images": images.get(r.id, []), "is_favourite": r.id in favs, "is_chain": r.is_chain,
        })
    return out


def paginate_list(items: list, page: int, size: int) -> dict:
    return {"items": items[(page - 1) * size: page * size], "total": len(items), "page": page, "pages": max(1, math.ceil(len(items) / size))}
