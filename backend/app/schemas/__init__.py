import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Sort = Literal["recommended", "rating", "reviews", "distance", "price_low", "price_high", "popular", "recent"]


class Password(BaseModel):
    password: str = Field(min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def strong(cls, v: str) -> str:
        if len(v.encode()) > 72:
            raise ValueError("Password is too long")
        if not (re.search(r"[A-Za-z]", v) and re.search(r"\d", v)):
            raise ValueError("Use at least one letter and one number")
        return v


class Register(Password):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)


class Login(BaseModel):
    email: EmailStr
    password: str = Field(max_length=72)


class Forgot(BaseModel):
    email: EmailStr


class Reset(Password):
    token: str = Field(max_length=200)


class Profile(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(None, pattern=r"^\+?[0-9 -]{7,18}$")
    profile_image: str | None = Field(None, max_length=500, pattern=r"^https://res\.cloudinary\.com/")
    preferred_city: str | None = Field(None, max_length=80)
    favourite_cuisines: list[str] = Field(default_factory=list, max_length=16)
    food_preference: Literal["any", "vegetarian", "non_vegetarian"] = "any"
    max_cost_for_two: int | None = Field(None, ge=100, le=100000)


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    content: str = Field(min_length=10, max_length=2000)

    @field_validator("content")
    @classmethod
    def trimmed(cls, v: str) -> str:
        if len(v.strip()) < 10:
            raise ValueError("Write at least 10 characters")
        return v.strip()


class ReportIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


class Filters(BaseModel):
    model_config = ConfigDict(extra="ignore")
    q: str | None = Field(None, max_length=200)
    city: str | None = Field(None, max_length=80)
    locality: str | None = Field(None, max_length=80)
    pincode: str | None = Field(None, pattern=r"^\d{6}$")
    cuisine: str | None = Field(None, max_length=60)
    kind: list[str] = Field(default_factory=list, max_length=9)
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    min_rating: float | None = Field(None, ge=1, le=5)
    min_cost: int | None = Field(None, ge=0)
    max_cost: int | None = Field(None, ge=0)
    price_band: list[int] = Field(default_factory=list, max_length=4)
    max_distance: float | None = Field(None, gt=0, le=50)
    open_now: bool = False
    open_late: bool = False
    pure_veg: bool = False
    independent: bool = False
    min_quality: int | None = Field(None, ge=0, le=10)
    sort: Sort = "recommended"
    page: int = Field(1, ge=1, le=500)
    page_size: int = Field(24, ge=1, le=60)

    @field_validator("kind")
    @classmethod
    def known_kinds(cls, v):
        from ..services.catalog import KINDS
        bad = [k for k in v if k not in KINDS]
        if bad:
            raise ValueError(f"Unknown kind: {bad[0]}")
        return v

    @field_validator("price_band")
    @classmethod
    def bands(cls, v):
        if any(b not in (1, 2, 3, 4) for b in v):
            raise ValueError("price_band must be 1-4")
        return v


class AiQuery(BaseModel):
    query: str = Field(min_length=3, max_length=200)
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    city: str | None = Field(None, max_length=80)


class LinkIn(BaseModel):
    platform: Literal["swiggy", "zomato"]
    url: str = Field(max_length=500)
    supports_booking: bool = False


class AdminRestaurant(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    kind: str = "restaurant"
    cuisines: list[str] = Field(default_factory=list, max_length=12)
    diet: Literal["pure-veg", "halal"] | None = None
    address: str | None = Field(None, max_length=500)
    locality: str | None = Field(None, max_length=120)
    city: str = Field(min_length=2, max_length=80)
    state: str | None = Field(None, max_length=60)
    pincode: str | None = Field(None, pattern=r"^\d{6}$")
    latitude: float = Field(ge=6, le=38)
    longitude: float = Field(ge=68, le=98)
    cost_for_two: int | None = Field(None, ge=50, le=20000)
    price_band: int | None = Field(None, ge=1, le=4)
    hours_raw: str | None = Field(None, max_length=600)
    is_hidden: bool = False

    @field_validator("kind")
    @classmethod
    def known(cls, v):
        from ..services.catalog import KINDS
        if v not in KINDS:
            raise ValueError("Unknown kind")
        return v


class ImageIn(BaseModel):
    url: str = Field(max_length=500, pattern=r"^https://res\.cloudinary\.com/")


class AdminUser(BaseModel):
    role: Literal["user", "admin"]
    is_active: bool
