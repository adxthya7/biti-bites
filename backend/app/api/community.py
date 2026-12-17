"""Community reviews and favourites."""
import hashlib
import time

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from ..core.config import get_settings
from ..core.db import get_db
from ..core.security import current_user, optional_user
from ..models import Favourite, Restaurant, RestaurantReview, ReviewReport, User
from ..schemas import ReportIn, ReviewIn
from ..services import discovery
from .restaurants import get_restaurant

router = APIRouter(prefix="/api", tags=["community"])


def recompute_rating(db: Session, rid: int) -> None:
    avg, n = db.execute(select(func.avg(RestaurantReview.rating), func.count())
                        .where(RestaurantReview.restaurant_id == rid, RestaurantReview.status == "visible")).one()
    db.execute(update(Restaurant).where(Restaurant.id == rid).values(rating_avg=float(avg) if n else None, rating_count=n))
    db.commit()


def review_out(r: RestaurantReview, user: User | None) -> dict:
    return {"id": r.id, "rating": r.rating, "content": r.content, "author": r.user.full_name,
            "author_photo": r.user.profile_image, "created_at": r.created_at, "updated_at": r.updated_at,
            "mine": bool(user and user.id == r.user_id)}


@router.get("/restaurants/{rid}/reviews")
def list_reviews(rid: int, sort: str = Query("recent", pattern="^(recent|highest|lowest)$"),
                 page: int = Query(1, ge=1), db: Session = Depends(get_db),
                 user: User | None = Depends(optional_user)):
    get_restaurant(db, rid)
    where = (RestaurantReview.restaurant_id == rid, RestaurantReview.status == "visible")
    dist = dict(db.execute(select(RestaurantReview.rating, func.count()).where(*where)
                           .group_by(RestaurantReview.rating)).all())
    total = sum(dist.values())
    order = {"recent": [RestaurantReview.created_at.desc()],
             "highest": [RestaurantReview.rating.desc(), RestaurantReview.created_at.desc()],
             "lowest": [RestaurantReview.rating, RestaurantReview.created_at.desc()]}[sort]
    rows = db.scalars(select(RestaurantReview).where(*where).order_by(*order, RestaurantReview.id.desc())
                      .offset((page - 1) * 10).limit(10).options(selectinload(RestaurantReview.user)))
    mine = db.scalar(select(RestaurantReview).where(
        RestaurantReview.restaurant_id == rid, RestaurantReview.user_id == user.id)) if user else None
    return {"items": [review_out(r, user) for r in rows], "total": total, "page": page,
            "pages": max(1, -(-total // 10)),
            "average": round(sum(k * v for k, v in dist.items()) / total, 1) if total else None,
            "distribution": {str(s): dist.get(s, 0) for s in range(5, 0, -1)},
            "mine": review_out(mine, user) if mine else None}


@router.post("/restaurants/{rid}/reviews", status_code=201)
def add_review(rid: int, body: ReviewIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    get_restaurant(db, rid)
    review = RestaurantReview(restaurant_id=rid, user=user, **body.model_dump())
    db.add(review)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "You have already reviewed this restaurant. Edit your review instead.")
    recompute_rating(db, rid)
    return review_out(review, user)


def own_review(db: Session, review_id: int, user: User) -> RestaurantReview:
    review = db.get(RestaurantReview, review_id)
    if not review:
        raise HTTPException(404, "Review not found")
    if review.user_id != user.id and user.role != "admin":
        raise HTTPException(403, "You can only change your own review")
    return review


@router.put("/reviews/{review_id}")
def edit_review(review_id: int, body: ReviewIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    review = own_review(db, review_id, user)
    if review.user_id != user.id:
        raise HTTPException(403, "Only the author can edit a review")
    review.rating, review.content = body.rating, body.content
    db.commit()
    recompute_rating(db, review.restaurant_id)
    db.refresh(review)
    return review_out(review, user)


@router.delete("/reviews/{review_id}", status_code=204)
def delete_review(review_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    review = own_review(db, review_id, user)
    rid = review.restaurant_id
    db.delete(review)
    db.commit()
    recompute_rating(db, rid)


@router.post("/reviews/{review_id}/report", status_code=201)
def report(review_id: int, body: ReportIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    review = db.get(RestaurantReview, review_id)
    if not review or review.status != "visible":
        raise HTTPException(404, "Review not found")
    if review.user_id == user.id:
        raise HTTPException(400, "You cannot report your own review")
    db.execute(insert(ReviewReport).values(review_id=review_id, user_id=user.id, reason=body.reason)
               .on_conflict_do_nothing())
    db.commit()
    return {"message": "Thanks. A moderator will review it."}


@router.get("/users/favourites")
def favourites(page: int = Query(1, ge=1), db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = select(Restaurant).join(Favourite).where(Favourite.user_id == user.id, Restaurant.is_hidden.is_(False))
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(Favourite.created_at.desc(), Favourite.id.desc()).offset((page - 1) * 12).limit(12)
                      .options(selectinload(Restaurant.location))).all()
    items = discovery.hydrate(db, [(r, r.location, None) for r in rows], user)
    return {"items": items, "unavailable": [], "total": total, "page": page, "pages": max(1, -(-total // 12))}


@router.post("/users/favourites/{rid}", status_code=201)
def add_favourite(rid: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    get_restaurant(db, rid)
    db.execute(insert(Favourite).values(user_id=user.id, restaurant_id=rid).on_conflict_do_nothing())
    db.commit()
    return {"is_favourite": True}


@router.delete("/users/favourites/{rid}", status_code=204)
def remove_favourite(rid: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    db.execute(delete(Favourite).where(Favourite.user_id == user.id, Favourite.restaurant_id == rid))
    db.commit()


@router.post("/uploads/signature")
def upload_signature(user: User = Depends(current_user)):
    s = get_settings()
    if not (s.cloudinary_cloud_name and s.cloudinary_api_key and s.cloudinary_api_secret):
        raise HTTPException(503, "Image uploads need Cloudinary credentials on the server")
    params = {"folder": f"biti-bites/{user.id}", "timestamp": int(time.time()), "allowed_formats": "jpg,png,webp"}
    to_sign = "&".join(f"{k}={params[k]}" for k in sorted(params))
    return {**params, "api_key": s.cloudinary_api_key,
            "signature": hashlib.sha1((to_sign + s.cloudinary_api_secret).encode()).hexdigest(),
            "upload_url": f"https://api.cloudinary.com/v1_1/{s.cloudinary_cloud_name}/image/upload"}
