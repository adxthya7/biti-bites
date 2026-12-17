import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from .api import admin, auth, community, restaurants
from .core.config import get_settings
from .core.db import SessionLocal
from .core.ratelimit import rate_limit

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("biti")
settings = get_settings()
settings.check_production()

if settings.sentry_dsn:  # pip install sentry-sdk to enable
    import sentry_sdk
    sentry_sdk.init(settings.sentry_dsn, environment=settings.environment, send_default_pii=False)


app = FastAPI(title="BITI BITES API", version="1.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json")
app.middleware("http")(rate_limit)
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
                   allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Authorization", "Content-Type"])


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    log.exception("Unhandled error on %s", request.url.path)
    return JSONResponse({"detail": "Something went wrong on our side."}, 500)


@app.get("/api/health")
def health():
    with SessionLocal() as db:
        n = db.execute(text("select count(*) from restaurants")).scalar()
    return {"status": "ok", "restaurants": n}


for module in (auth, community, restaurants, admin):
    app.include_router(module.router)
