from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..core import security as sec
from ..core.config import get_settings
from ..core.db import get_db
from ..models import PasswordReset, User, UserPreference
from ..schemas import Forgot, Login, Profile, Register, Reset
from ..services.email import send_reset_email

router = APIRouter(prefix="/api", tags=["auth"])


def user_out(u: User) -> dict:
    p = u.preferences
    return {"id": u.id, "email": u.email, "full_name": u.full_name, "phone": u.phone,
            "profile_image": u.profile_image, "role": u.role,
            "preferred_city": p.preferred_city if p else None,
            "favourite_cuisines": p.favourite_cuisines if p else [],
            "food_preference": p.food_preference if p else "any",
            "max_cost_for_two": p.max_cost_for_two if p else None}


def session_out(u: User) -> dict:
    return {"access_token": sec.create_access_token(u), "token_type": "bearer", "user": user_out(u)}


@router.post("/auth/register", status_code=201)
def register(body: Register, db: Session = Depends(get_db)):
    user = User(email=body.email.lower(), full_name=body.full_name.strip(),
                password_hash=sec.hash_password(body.password), preferences=UserPreference(favourite_cuisines=[]))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account with this email already exists")
    return session_out(user)


@router.post("/auth/login")
def login(body: Login, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not user.is_active or not sec.verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Incorrect email or password")
    return session_out(user)


@router.post("/auth/logout", status_code=204)
def logout(user: User = Depends(sec.current_user), db: Session = Depends(get_db)):
    user.token_version += 1  # revokes every token issued to this account
    db.commit()


@router.post("/auth/forgot-password")
def forgot(body: Forgot, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower(), User.is_active))
    if user:
        token, digest = sec.new_reset_token()
        db.add(PasswordReset(user_id=user.id, token_hash=digest,
                             expires_at=datetime.now(timezone.utc) + timedelta(minutes=30)))
        db.commit()
        tasks.add_task(send_reset_email, user.email, f"{get_settings().frontend_url}/reset-password#token={token}")
    return {"message": "If that email is registered, a reset link is on its way."}


@router.post("/auth/reset-password")
def reset(body: Reset, db: Session = Depends(get_db)):
    used = db.execute(update(PasswordReset).where(
        PasswordReset.token_hash == sec.hash_token(body.token), PasswordReset.used.is_(False),
        PasswordReset.expires_at > datetime.now(timezone.utc)).values(used=True)
        .returning(PasswordReset.user_id)).scalar()
    if not used:
        raise HTTPException(400, "This reset link is invalid or has expired")
    user = db.get(User, used)
    user.password_hash = sec.hash_password(body.password)
    user.token_version += 1
    db.commit()
    return {"message": "Password updated. Please log in."}


@router.get("/users/me")
def me(user: User = Depends(sec.current_user)):
    return user_out(user)


@router.put("/users/me")
def update_me(body: Profile, user: User = Depends(sec.current_user), db: Session = Depends(get_db)):
    user.full_name, user.email = body.full_name, body.email.lower()
    user.phone, user.profile_image = body.phone, body.profile_image
    prefs = user.preferences or UserPreference()
    prefs.preferred_city, prefs.favourite_cuisines = body.preferred_city, body.favourite_cuisines
    prefs.food_preference, prefs.max_cost_for_two = body.food_preference, body.max_cost_for_two
    user.preferences = prefs
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "That email is already in use")
    return user_out(user)
