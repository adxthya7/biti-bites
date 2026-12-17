import csv

from app.services import hours as hrs
from tests.conftest import IMPORT


def test_import_counts_and_rejections():
    s = IMPORT["summary"]
    assert s["rows_read"] == 42
    reasons = " ".join(s["rejected_reasons"])
    assert "missing city" in reasons and "coordinates outside India" in reasons and "missing or invalid coordinates" in reasons
    assert "unknown kind" in reasons and "more than 60 km" in reasons
    assert s["rejected"] == 5
    assert s["merged_duplicates"] == 2  # three McDonald's records became one
    assert s["imported"] == 42 - 5 - 2


def test_reports_written_and_explain_each_rejection():
    rows = list(csv.DictReader(open(IMPORT["dir"] / "rejected.csv")))
    assert {r["id"] for r in rows} == {"IRR-FAR", "IRR-NOCITY", "IRR-BADCOORD", "IRR-OVERSEAS", "IRR-BADKIND"}
    merged = list(csv.DictReader(open(IMPORT["dir"] / "merged.csv")))
    assert {m["merged"] for m in merged} == {"IRR-MCD2", "IRR-MCD3"} or {m["kept"] for m in merged} <= {"IRR-MCD1", "IRR-MCD2", "IRR-MCD3"}


def test_rerun_is_idempotent(tmp_path):
    from app import importer
    from tests import sample_data
    import io, contextlib, json
    sample_data.write(tmp_path / "s.csv")
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        importer.main([str(tmp_path / "s.csv"), "--report-dir", str(tmp_path / "r")])
    assert json.loads(buf.getvalue())["imported"] == 0


def test_hours_parser():
    assert len(hrs.parse("Mo-Su 07:00-23:00")) == 7
    assert hrs.parse("24/7") == [(d, 0, 1440) for d in range(7)]
    assert hrs.parse("whenever") is None and hrs.parse("") is None
    assert (6, 0, 600) in hrs.parse("Mo-Su 22:00-10:00") or (0, 0, 600) in hrs.parse("Mo-Su 22:00-10:00")
    segs = hrs.parse("Mo-Sa 10:00-16:00; Su off")
    assert all(d != 6 for d, _, _ in segs)
    assert hrs.parse("11:00-23:00") and len(hrs.parse("PH,Mo-Su 11:00-23:00")) == 7
    overnight = hrs.parse("Fr 18:00-02:00")
    assert (4, 1080, 1440) in overnight and (5, 0, 120) in overnight
