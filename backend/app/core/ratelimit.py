"""Sliding-window limiter, per process. Use Redis if you run more than one instance."""
import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse

from .config import get_settings

_hits: dict[str, deque] = defaultdict(deque)
AUTH_PATHS = ("/api/auth/login", "/api/auth/register", "/api/auth/forgot-password", "/api/auth/reset-password")


def reset() -> None:
    _hits.clear()


async def rate_limit(request: Request, call_next):
    s = get_settings()
    # The platform proxy appends the real client address last.
    forwarded = request.headers.get("x-forwarded-for")
    if s.environment == "production" and forwarded:
        ip = forwarded.split(",")[-1].strip()
    else:
        ip = request.client.host if request.client else "unknown"
    auth = request.url.path in AUTH_PATHS
    limit = s.auth_rate_limit_per_minute if auth else s.rate_limit_per_minute
    key = f"{ip}:{'auth' if auth else 'api'}"
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= limit and request.method != "OPTIONS":
        return JSONResponse({"detail": "Too many requests. Try again in a minute."}, 429, {"Retry-After": "60"})
    q.append(now)
    return await call_next(request)
