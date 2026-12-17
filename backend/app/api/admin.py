from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from ..core.db import get_db
from ..core.security import admin_user
from ..models import (Cuisine, ExternalPlatformLink, Favourite, Restaurant, RestaurantImage, RestaurantReview,
                      ReviewReport, SearchHistory, User)
from ..schemas import AdminRestaurant, AdminUser, ImageIn, LinkIn
from ..services.links import valid_platform_url
from ..services import discovery
from ..services.catalog import cuisine_label, slugify
from ..services import hours as hrs
from .community import recompute_rating
from ..models import RestaurantHours, RestaurantLocation

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(admin_user)])


@router.get("/overview")
def overview(db: Session = Depends(get_db)):
    count = lambda model: db.scalar(select(func.count()).select_from(model))

    def top(column):
        rows = db.execute(select(column, func.count().label("n")).where(column.is_not(None))
                          .group_by(column).order_by(func.count().desc()).limit(8))
        return [{"name": a, "count": n} for a, n in rows]

    popular = db.scalars(select(Restaurant).where(Restaurant.view_count > 0).order_by(Restaurant.view_count.desc()).limit(5))
    return {"users": count(User), "restaurants": count(Restaurant), "reviews": count(RestaurantReview),
            "favourites": count(Favourite), "searches": count(SearchHistory),
            "popular_restaurants": [{"id": r.id, "name": r.name, "count": r.view_count} for r in popular],
            "restaurants_by_city": [{"name": c["name"], "count": c["count"]} for c in discovery.city_list(db)[:8]],
            "popular_cities": top(SearchHistory.city), "popular_cuisines": top(SearchHistory.cuisine),
            "popular_queries": top(func.lower(SearchHistory.query))}


@router.get("/users")
def users(q: str = Query("", max_length=100), page: int = Query(1, ge=1), db: Session = Depends(get_db)):
    stmt = select(User)
    if q:
        stmt = stmt.where(User.email.icontains(q, autoescape=True) | User.full_name.icontains(q, autoescape=True))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(User.id.desc()).offset((page - 1) * 20).limit(20))
    return {"total": total, "page": page, "pages": max(1, -(-total // 20)),
            "items": [{"id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role,
                       "is_active": u.is_active, "created_at": u.created_at} for u in rows]}


@router.put("/users/{uid}")
def set_user(uid: int, body: AdminUser, db: Session = Depends(get_db), me: User = Depends(admin_user)):
    user = db.get(User, uid)
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == me.id:
        raise HTTPException(400, "You cannot change your own role or status")
    user.role, user.is_active = body.role, body.is_active
    user.token_version += 1
    db.commit()
    return {"ok": True}


@router.get("/reviews")
def reviews(reported: bool = False, db: Session = Depends(get_db)):
    stmt = select(RestaurantReview).options(selectinload(RestaurantReview.user),
                                            selectinload(RestaurantReview.reports))
    if reported:
        stmt = stmt.where(RestaurantReview.reports.any())
    rows = db.scalars(stmt.order_by(RestaurantReview.created_at.desc()).limit(100))
    return [{"id": r.id, "restaurant_id": r.restaurant_id, "author": r.user.full_name, "rating": r.rating,
             "content": r.content, "status": r.status, "reports": [x.reason for x in r.reports]} for r in rows]


@router.put("/reviews/{review_id}")
def moderate(review_id: int, status: str = Query(pattern="^(visible|hidden)$"), db: Session = Depends(get_db)):
    review = db.get(RestaurantReview, review_id)
    if not review:
        raise HTTPException(404, "Review not found")
    review.status = status
    if status == "visible":
        for rep in db.scalars(select(ReviewReport).where(ReviewReport.review_id == review_id)):
            db.delete(rep)
    db.commit()
    recompute_rating(db, review.restaurant_id)
    return {"ok": True}


def row_out(r: Restaurant) -> dict:
    loc = r.location
    return {"id": r.id, "name": r.name, "kind": r.kind, "diet": r.diet, "cuisines": [c.slug for c in r.cuisines],
            "address": loc.address, "locality": loc.locality, "city": loc.city, "state": loc.state, "pincode": loc.pincode,
            "latitude": loc.latitude, "longitude": loc.longitude, "cost_for_two": r.cost_for_two, "price_band": r.price_band,
            "hours_raw": r.hours_raw, "is_hidden": r.is_hidden, "views": r.view_count, "source_url": r.source_url,
            "images": [{"id": i.id, "url": i.url} for i in r.images],
            "links": [{"platform": l.platform, "url": l.url, "verified": l.verified, "supports_booking": l.supports_booking} for l in r.links]}


@router.get("/restaurants")
def restaurants(q: str = Query("", max_length=100), city: str = Query("", max_length=80), page: int = Query(1, ge=1),
                db: Session = Depends(get_db)):
    stmt = select(Restaurant).join(RestaurantLocation, RestaurantLocation.restaurant_id == Restaurant.id)
    if q:
        stmt = stmt.where(func.lower(Restaurant.name).like(f"%{q.lower()}%"))
    if city:
        stmt = stmt.where(RestaurantLocation.city == discovery.canonical_city(db, city))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(Restaurant.view_count.desc(), Restaurant.id.desc()).offset((page - 1) * 10).limit(10)
                      .options(selectinload(Restaurant.links), selectinload(Restaurant.cuisines), selectinload(Restaurant.images),
                               selectinload(Restaurant.location)))
    return {"total": total, "page": page, "pages": max(1, -(-total // 10)), "items": [row_out(r) for r in rows]}


def apply_fields(db: Session, row: Restaurant, body: AdminRestaurant) -> None:
    if body.hours_raw and hrs.parse(body.hours_raw) is None:
        raise HTTPException(422, "Opening hours not understood. Use a format like 'Mo-Sa 09:00-22:00; Su 10:00-20:00'")
    row.name, row.kind, row.diet, row.cost_for_two, row.price_band = body.name.strip(), body.kind, body.diet, body.cost_for_two, body.price_band
    row.is_hidden, row.hours_raw = body.is_hidden, body.hours_raw or None
    loc = row.location or RestaurantLocation()
    loc.latitude, loc.longitude, loc.address, loc.locality = body.latitude, body.longitude, body.address, body.locality
    loc.city, loc.state, loc.pincode = body.city.strip(), body.state, body.pincode
    row.location = loc
    slugs = list(dict.fromkeys(slugify(c) for c in body.cuisines if slugify(c)))
    existing = {c.slug: c for c in db.scalars(select(Cuisine).where(Cuisine.slug.in_(slugs)))}
    for s in slugs:
        if s not in existing:
            existing[s] = Cuisine(slug=s, name=cuisine_label(s))
            db.add(existing[s])
    row.cuisines = [existing[s] for s in slugs]
    row.quality = (2 * bool(body.hours_raw) + 2 * (body.cost_for_two is not None) + bool(slugs) + bool(body.address)
                   + bool(body.locality) + bool(body.pincode) + bool(body.price_band))
    db.flush()
    db.execute(delete(RestaurantHours).where(RestaurantHours.restaurant_id == row.id))
    for d, o, c in hrs.parse(body.hours_raw) or []:
        db.add(RestaurantHours(restaurant_id=row.id, dow=d, open_min=o, close_min=c))
    discovery.clear_cache()


@router.post("/restaurants", status_code=201)
def create_restaurant(body: AdminRestaurant, db: Session = Depends(get_db)):
    row = Restaurant()
    db.add(row)
    apply_fields(db, row, body)
    db.commit()
    return {"id": row.id}


def restaurant_or_404(db: Session, rid: int) -> Restaurant:
    row = db.get(Restaurant, rid)
    if not row:
        raise HTTPException(404, "Restaurant not found")
    return row


@router.put("/restaurants/{rid}")
def update_restaurant(rid: int, body: AdminRestaurant, db: Session = Depends(get_db)):
    apply_fields(db, restaurant_or_404(db, rid), body)
    db.commit()
    return {"ok": True}


@router.post("/restaurants/{rid}/images", status_code=201)
def add_image(rid: int, body: ImageIn, db: Session = Depends(get_db)):
    restaurant_or_404(db, rid).images.append(RestaurantImage(url=body.url))
    db.commit()
    return {"ok": True}


@router.delete("/images/{image_id}", status_code=204)
def delete_image(image_id: int, db: Session = Depends(get_db)):
    if image := db.get(RestaurantImage, image_id):
        db.delete(image)
        db.commit()


def link_for(db, rid, platform) -> ExternalPlatformLink | None:
    return db.scalar(select(ExternalPlatformLink).where(
        ExternalPlatformLink.restaurant_id == rid, ExternalPlatformLink.platform == platform))


@router.put("/restaurants/{rid}/links")
def save_link(rid: int, body: LinkIn, db: Session = Depends(get_db)):
    restaurant_or_404(db, rid)
    if not valid_platform_url(body.platform, body.url):
        raise HTTPException(422, f"Enter the https address of a listing page on {body.platform}")
    link = link_for(db, rid, body.platform) or ExternalPlatformLink(restaurant_id=rid, platform=body.platform)
    link.url, link.supports_booking = body.url, body.supports_booking
    link.verified, link.verified_at = False, None  # any edit needs re-verification
    db.add(link)
    db.commit()
    return {"ok": True}


@router.post("/restaurants/{rid}/links/{platform}/verify")
def verify_link(rid: int, platform: str, db: Session = Depends(get_db)):
    link = link_for(db, rid, platform)
    if not link:
        raise HTTPException(404, "Save the link first")
    link.verified, link.verified_at = True, datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.delete("/restaurants/{rid}/links/{platform}", status_code=204)
def delete_link(rid: int, platform: str, db: Session = Depends(get_db)):
    if link := link_for(db, rid, platform):
        db.delete(link)
        db.commit()
