import os

os.environ["DATABASE_URL"] = "postgresql+psycopg://biti:biti@localhost:5432/biti_test"
os.environ["AUTH_RATE_LIMIT_PER_MINUTE"] = "1000"
os.environ["RATE_LIMIT_PER_MINUTE"] = "100000"

from datetime import datetime

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import importer
from app.core import ratelimit
from app.core.db import engine
from app.main import app
from app.services import discovery
from app.services import hours as hrs
from tests import sample_data

IMPORT = {}


@pytest.fixture(scope="session", autouse=True)
def catalog(tmp_path_factory):
    with engine.begin() as c:
        c.execute(text("drop schema public cascade; create schema public"))
    command.upgrade(Config("alembic.ini"), "head")
    d = tmp_path_factory.mktemp("import")
    sample_data.write(d / "sample.csv")
    import io, contextlib, json
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        importer.main([str(d / "sample.csv"), "--report-dir", str(d / "report")])
    IMPORT["summary"] = json.loads(buf.getvalue())
    IMPORT["dir"] = d / "report"


@pytest.fixture(autouse=True)
def clean():
    ratelimit.reset()
    discovery.clear_cache()
    yield
    with engine.begin() as c:
        c.execute(text("truncate users, search_history, external_platform_links, restaurant_images restart identity cascade"))
        c.execute(text("delete from restaurants where source_id is null"))
        c.execute(text("update restaurants set is_hidden=false, rating_avg=null, rating_count=0, view_count=0"))


@pytest.fixture
def frozen(monkeypatch):
    """Wednesday 14:00 India time."""
    monkeypatch.setattr(hrs, "now_ist", lambda: datetime(2026, 12, 16, 14, 0, tzinfo=hrs.IST))


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def auth(client):
    def make(email="a@example.com", name="Asha Rao"):
        r = client.post("/api/auth/register", json={"email": email, "password": "Passw0rd1", "full_name": name})
        assert r.status_code == 201, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}
    return make


@pytest.fixture
def admin(client, auth):
    h = auth("admin@example.com", "Admin User")
    with engine.begin() as c:
        c.execute(text("update users set role='admin' where email='admin@example.com'"))
    return h


def find(client, name, **params):
    items = client.get("/api/restaurants", params={"city": "Chennai", "q": name, "page_size": 60, **params}).json()["items"]
    return next(i for i in items if i["name"] == name)
