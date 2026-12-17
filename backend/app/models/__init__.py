"""Database models. The restaurant catalog is our own database, loaded by app/importer.py."""
from datetime import datetime

from sqlalchemy import (JSON, Boolean, CheckConstraint, DateTime, Float, ForeignKey, Index, Integer,
                        String, Text, UniqueConstraint, func)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..core.db import Base


def pk() -> Mapped[int]:
    return mapped_column(Integer, primary_key=True)


def fk(target: str, **kw):
    return mapped_column(ForeignKey(target, ondelete="CASCADE"), **kw)


def created() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = pk()
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str | None] = mapped_column(String(20))
    profile_image: Mapped[str | None] = mapped_column(String(500))
    role: Mapped[str] = mapped_column(String(10), default="user")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    token_version: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = created()
    preferences: Mapped["UserPreference"] = relationship(back_populates="user", uselist=False,
                                                         cascade="all, delete-orphan")


class UserPreference(Base):
    __tablename__ = "user_preferences"
    id: Mapped[int] = pk()
    user_id: Mapped[int] = fk("users.id", unique=True)
    preferred_city: Mapped[str | None] = mapped_column(String(80))
    favourite_cuisines: Mapped[list] = mapped_column(JSON, default=list)
    food_preference: Mapped[str] = mapped_column(String(20), default="any")
    max_cost_for_two: Mapped[int | None] = mapped_column(Integer)
    user: Mapped[User] = relationship(back_populates="preferences")


class PasswordReset(Base):
    __tablename__ = "password_resets"
    id: Mapped[int] = pk()
    user_id: Mapped[int] = fk("users.id", index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used: Mapped[bool] = mapped_column(Boolean, default=False)


class Restaurant(Base):
    """A listing from the imported catalog (see app/importer.py) or added by an admin."""
    __tablename__ = "restaurants"
    id: Mapped[int] = pk()
    source_id: Mapped[str | None] = mapped_column(String(40), unique=True)
    name: Mapped[str] = mapped_column(String(150), index=True)
    kind: Mapped[str] = mapped_column(String(20), index=True, default="restaurant")
    diet: Mapped[str | None] = mapped_column(String(20))
    cost_for_two: Mapped[int | None] = mapped_column(Integer, index=True)
    price_band: Mapped[int | None] = mapped_column(Integer, index=True)
    menu_count: Mapped[int] = mapped_column(Integer, default=0)
    hours_raw: Mapped[str | None] = mapped_column(String(600))
    source_url: Mapped[str | None] = mapped_column(String(300))
    is_chain: Mapped[bool] = mapped_column(Boolean, default=False)
    quality: Mapped[int] = mapped_column(Integer, default=0, index=True)
    rating_avg: Mapped[float | None] = mapped_column(Float, index=True)
    rating_count: Mapped[int] = mapped_column(Integer, default=0)
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False)
    view_count: Mapped[int] = mapped_column(Integer, default=0, index=True)
    created_at: Mapped[datetime] = created()
    location: Mapped["RestaurantLocation"] = relationship(uselist=False, cascade="all, delete-orphan")
    cuisines: Mapped[list["Cuisine"]] = relationship(secondary="restaurant_cuisines")
    images: Mapped[list["RestaurantImage"]] = relationship(cascade="all, delete-orphan")
    links: Mapped[list["ExternalPlatformLink"]] = relationship(cascade="all, delete-orphan")


class RestaurantLocation(Base):
    __tablename__ = "restaurant_locations"
    __table_args__ = (Index("ix_loc_city_locality", "city", "locality"),)
    id: Mapped[int] = pk()
    restaurant_id: Mapped[int] = fk("restaurants.id", unique=True)
    latitude: Mapped[float] = mapped_column(Float, index=True)
    longitude: Mapped[float] = mapped_column(Float)
    address: Mapped[str | None] = mapped_column(String(500))
    locality: Mapped[str | None] = mapped_column(String(120))
    city: Mapped[str] = mapped_column(String(80), index=True)
    state: Mapped[str | None] = mapped_column(String(60))
    pincode: Mapped[str | None] = mapped_column(String(6), index=True)


class RestaurantHours(Base):
    """Weekly opening segments in minutes since midnight (IST). dow: 0=Monday."""
    __tablename__ = "restaurant_hours"
    id: Mapped[int] = pk()
    restaurant_id: Mapped[int] = fk("restaurants.id")
    dow: Mapped[int] = mapped_column(Integer)
    open_min: Mapped[int] = mapped_column(Integer)
    close_min: Mapped[int] = mapped_column(Integer)
    __table_args__ = (Index("ix_hours_lookup", "dow", "open_min", "close_min", "restaurant_id"),
                      Index("ix_hours_restaurant", "restaurant_id"))


class Cuisine(Base):
    __tablename__ = "cuisines"
    id: Mapped[int] = pk()
    slug: Mapped[str] = mapped_column(String(60), unique=True)
    name: Mapped[str] = mapped_column(String(60), unique=True)


class RestaurantCuisine(Base):
    __tablename__ = "restaurant_cuisines"
    restaurant_id: Mapped[int] = fk("restaurants.id", primary_key=True)
    cuisine_id: Mapped[int] = fk("cuisines.id", primary_key=True, index=True)


class RestaurantImage(Base):
    __tablename__ = "restaurant_images"
    id: Mapped[int] = pk()
    restaurant_id: Mapped[int] = fk("restaurants.id", index=True)
    url: Mapped[str] = mapped_column(String(500))
    created_at: Mapped[datetime] = created()


class RestaurantReview(Base):
    """BITI BITES community reviews only."""
    __tablename__ = "restaurant_reviews"
    __table_args__ = (UniqueConstraint("user_id", "restaurant_id"), CheckConstraint("rating between 1 and 5"))
    id: Mapped[int] = pk()
    user_id: Mapped[int] = fk("users.id", index=True)
    restaurant_id: Mapped[int] = fk("restaurants.id", index=True)
    rating: Mapped[int] = mapped_column(Integer)
    content: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="visible")
    created_at: Mapped[datetime] = created()
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), onupdate=func.now())
    user: Mapped[User] = relationship()
    reports: Mapped[list["ReviewReport"]] = relationship(cascade="all, delete-orphan")


class ReviewReport(Base):
    __tablename__ = "review_reports"
    __table_args__ = (UniqueConstraint("review_id", "user_id"),)
    id: Mapped[int] = pk()
    review_id: Mapped[int] = fk("restaurant_reviews.id", index=True)
    user_id: Mapped[int] = fk("users.id")
    reason: Mapped[str] = mapped_column(String(300))
    created_at: Mapped[datetime] = created()


class Favourite(Base):
    __tablename__ = "favourites"
    __table_args__ = (UniqueConstraint("user_id", "restaurant_id"),)
    id: Mapped[int] = pk()
    user_id: Mapped[int] = fk("users.id", index=True)
    restaurant_id: Mapped[int] = fk("restaurants.id", index=True)
    created_at: Mapped[datetime] = created()
    restaurant: Mapped[Restaurant] = relationship()


class ExternalPlatformLink(Base):
    __tablename__ = "external_platform_links"
    __table_args__ = (UniqueConstraint("restaurant_id", "platform"),)
    id: Mapped[int] = pk()
    restaurant_id: Mapped[int] = fk("restaurants.id", index=True)
    platform: Mapped[str] = mapped_column(String(10))
    url: Mapped[str] = mapped_column(String(500))
    supports_booking: Mapped[bool] = mapped_column(Boolean, default=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    restaurant: Mapped[Restaurant] = relationship(overlaps="links")


class SearchHistory(Base):
    __tablename__ = "search_history"
    id: Mapped[int] = pk()
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    query: Mapped[str | None] = mapped_column(String(200))
    city: Mapped[str | None] = mapped_column(String(80), index=True)
    cuisine: Mapped[str | None] = mapped_column(String(60), index=True)
    created_at: Mapped[datetime] = created()
