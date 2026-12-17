"""Prepare the throw-away biti_e2e database: fresh schema, migrations, sample catalog."""
import subprocess
import sys
import tempfile
from pathlib import Path

from sqlalchemy import create_engine, text

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tests import sample_data  # noqa: E402

URL = "postgresql+psycopg://biti:biti@localhost:5432/biti_e2e"
ROOT = Path(__file__).resolve().parents[1]
env = {"DATABASE_URL": URL, "PATH": "/usr/bin:/bin"}

with create_engine(URL, isolation_level="AUTOCOMMIT").connect() as c:
    c.execute(text("DROP SCHEMA public CASCADE"))
    c.execute(text("CREATE SCHEMA public"))
subprocess.run([str(ROOT / ".venv/bin/alembic"), "upgrade", "head"], cwd=ROOT, env=env, check=True)
with tempfile.TemporaryDirectory() as d:
    sample_data.write(Path(d) / "sample.csv")
    subprocess.run([str(ROOT / ".venv/bin/python"), "-m", "app.importer", str(Path(d) / "sample.csv"), "--report-dir", d], cwd=ROOT, env=env, check=True)
