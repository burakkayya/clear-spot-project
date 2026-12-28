import json
import sqlite3
from datetime import datetime, timezone

import numpy as np
import pytest

from clearspot.config import Settings
from clearspot.export.validate import validate
from clearspot.publish import LocalPublisher
from clearspot.sources import LayerDisabled
from clearspot.verify import archive, feedback, metrics, sarah


def test_perfect_forecast():
    p = np.array([1.0, 0.0, 0.9, 0.1]); o = np.array([True, False, True, False])
    s = metrics.score(p, o)
    assert s["hitRate"] == 1.0 and s["brier"] == pytest.approx(0.005) and s["falseAlarm"] == 0.0 and s["n"] == 4


def test_always_sunny_on_cloudy_days_is_all_false_alarms():
    s = metrics.score(np.ones(10), np.zeros(10, bool))
    assert s["falseAlarm"] == 1.0 and s["hitRate"] == 0.0


def test_metrics_pending_without_observations(tmp_path):
    pub = LocalPublisher(tmp_path)
    m = metrics.write_metrics(pub, {}, {}, now=datetime(2026, 12, 14, tzinfo=timezone.utc))
    validate("metrics", m)
    assert m["status"] == "pending" and m["gate"]["pass"] is None


def test_gate_uses_false_alarm_of_first_three_hours(tmp_path):
    pub = LocalPublisher(tmp_path)
    good = {"0-1": {"hitRate": 0.9, "brier": 0.08, "falseAlarm": 0.1, "n": 500}, "1-3": {"hitRate": 0.85, "brier": 0.1, "falseAlarm": 0.14, "n": 900}}
    assert metrics.write_metrics(pub, good, {}, now=datetime.now(timezone.utc))["gate"]["pass"] is True
    bad = {**good, "1-3": {**good["1-3"], "falseAlarm": 0.3}}
    assert metrics.write_metrics(pub, bad, {}, now=datetime.now(timezone.utc))["gate"]["pass"] is False


def test_archive_roundtrip(tmp_path):
    sun = np.random.default_rng(0).integers(0, 101, (21, 50, 50), dtype=np.uint8)
    issued = datetime(2026, 12, 14, 9, 0, tzinfo=timezone.utc)
    archive.record(tmp_path, issued, "t39_32", sun)
    df = archive.load(tmp_path, issued.date())
    assert set(df["lead_min"]) == {0, 60, 120, 180, 240, 300}
    row = df[(df.lead_min == 60) & (df.i == 3) & (df.j == 6)].iloc[0]
    assert row.prob == sun[4, 3, 6] and row.tile == "t39_32"


def test_sarah_needs_credentials(monkeypatch):
    for k in ("CMSAF_USER", "CMSAF_PASS"):
        monkeypatch.delenv(k, raising=False)
    with pytest.raises(LayerDisabled):
        sarah.load_dni(datetime(2026, 12, 12).date(), Settings.from_env())


def test_feedback_aggregates_by_tile(tmp_path):
    db = tmp_path / "fb.sqlite"
    con = sqlite3.connect(db)
    con.execute("create table feedback (id integer primary key, received_at text, cell text, spot_id text, verdict text, date text, lang text)")
    rows = [("c3993_3285", "up"), ("c3993_3285", "up"), ("c3990_3280", "down"), ("c3662_2911", "up")]
    con.executemany("insert into feedback (received_at, cell, spot_id, verdict, date, lang) values ('2026-12-14', ?, null, ?, '2026-12-13', 'tr')", rows)
    con.commit()
    out = feedback.aggregate(db, today=datetime(2026, 12, 14).date())
    assert out["t39_32"] == {"up": 2, "down": 1} and out["t36_29"] == {"up": 1, "down": 0}


def test_compare_archive_with_measured_sunlight():
    import pandas as pd
    import xarray as xr
    from clearspot.verify.compare import compare
    issued = pd.Timestamp("2026-12-12T09:00:00")
    df = pd.DataFrame({"issued": issued, "tile": "t39_32", "lead_min": [0, 60, 180, 300], "i": 3, "j": 6, "prob": [90, 80, 80, 90]})
    times = pd.date_range("2026-12-12T09:00", periods=8, freq="30min")  # ends 12:30: the 14:00 forecast has nothing to be compared with
    light = np.full((8, 3, 3), 400.0); light[6:] = 119.0
    dni = xr.DataArray(light, coords={"time": times, "latitude": [39.05, 39.07, 39.09], "longitude": [32.11, 32.13, 32.15]},
                       dims=("time", "latitude", "longitude"))
    by_h, by_t = compare(df, dni)
    assert by_h["0-1"]["hitRate"] == 1.0 and by_h["3-5"] == {"hitRate": 0.0, "brier": 0.64, "falseAlarm": 1.0, "n": 1}
    assert by_t["t39_32"]["week"]["n"] == 3


def test_sunlight_files_are_read_and_waiting_days_are_caught_up(tmp_path, monkeypatch):
    import pandas as pd
    import xarray as xr
    from clearspot import config, jobs
    from clearspot.verify import seen as pictures
    monkeypatch.setattr(pictures, "RAW_DIR", tmp_path / "raw")
    monkeypatch.setenv("CMSAF_DIR", str(tmp_path)); monkeypatch.setenv("CMSAF_USER", "u"); monkeypatch.setenv("CMSAF_PASS", "p")
    monkeypatch.setattr(config, "OUT_DIR", tmp_path / "out")
    for d in ("20261222", "20261223"):
        (tmp_path / "ORD1").mkdir(exist_ok=True)
        xr.Dataset({"DNI": (("time", "lat", "lon"), np.full((48, 2, 2), 200.0))}, {"time": pd.date_range(d, periods=48, freq="30min"), "lat": [39.0, 39.05], "lon": [32.0, 32.05]}
                   ).to_netcdf(tmp_path / f"ORD1/DNIin{d}0000004231000101MA.nc")
    da = sarah.load_dni(datetime(2026, 12, 22).date(), Settings.from_env())
    assert da.dims == ("time", "latitude", "longitude") and da.sizes["time"] == 48
    seen = []
    monkeypatch.setattr(jobs, "_verify_day", lambda day, pub, now: seen.append(day.isoformat()) or {"status": "ok"})
    now = datetime(2026, 12, 28, 3, tzinfo=timezone.utc)
    jobs.verify(None, now)
    assert seen == ["2026-12-22", "2026-12-23"]
    seen.clear(); jobs.verify(None, datetime(2027, 1, 20, tzinfo=timezone.utc))
    assert seen == ["2027-01-19"]  # nothing delivered: the newest day still publishes the feedback


def test_the_satellite_pictures_check_yesterday_without_any_delivery(tmp_path, monkeypatch):
    import pandas as pd
    from clearspot import config, jobs, runs
    from clearspot.sources.eumetsat_fci import LAT, LON
    from clearspot.verify import seen
    monkeypatch.setattr(seen, "RAW_DIR", tmp_path); monkeypatch.setattr(config, "OUT_DIR", tmp_path / "out"); monkeypatch.setattr(runs, "ARCHIVE_DIR", tmp_path / "archive")
    monkeypatch.setenv("CMSAF_DIR", str(tmp_path / "none")); monkeypatch.setenv("CLEARSPOT_FEEDBACK_DB", str(tmp_path / "none.sqlite"))
    sunny = np.ones((LAT.size, LON.size)); sunny[:, LON > 32.5] = 0.0
    for t in ("2026-12-10T10:00", "2026-12-27T09:00", "2026-12-27T10:00", "2026-12-27T10:10"):  # 17 days old, twice in time, not near a half hour
        seen.keep(pd.Timestamp(t), sunny)
    assert [f.stem for f in sorted((tmp_path / "seen").iterdir())] == ["20261227T0900", "20261227T1000"]
    archive.record(tmp_path / "archive", datetime(2026, 12, 27, 9, tzinfo=timezone.utc), "t39_32", np.full((21, 50, 50), 90, np.uint8))
    seen_day = []
    real = jobs._verify_day
    monkeypatch.setattr(jobs, "_verify_day", lambda day, pub, now: seen_day.append(day.isoformat()) or real(day, LocalPublisher(tmp_path / "pub"), now))
    jobs.verify(None, datetime(2026, 12, 28, 3, tzinfo=timezone.utc))
    m = json.loads((tmp_path / "pub/v1/verify/metrics.json").read_text())
    assert seen_day == ["2026-12-27"] and m["status"] == "ok"
    assert list(m["horizons"]) == ["1-3"] and m["horizons"]["1-3"]["hitRate"] == pytest.approx(0.5, abs=0.05)


def test_week_metric_pools_the_last_seven_days():
    from datetime import date
    from clearspot.verify.weekly import roll_week
    hist: dict = {}
    hist, _ = roll_week(hist, date(2026, 12, 1), {"t39_32": {"week": {"hitRate": 1.0, "n": 4}}})
    hist, _ = roll_week(hist, date(2026, 12, 6), {"t39_32": {"week": {"hitRate": 0.75, "n": 4}}})
    hist, week = roll_week(hist, date(2026, 12, 8), {"t39_32": {"week": {"hitRate": 0.25, "n": 4}}})
    assert week["t39_32"]["week"] == {"hitRate": 0.5, "n": 8}  # Dec 2–8: Dec 6 and Dec 8 only
    assert sorted(hist) == ["2026-12-06", "2026-12-08"]


def test_feedback_counts_ride_along_in_tile_metrics(tmp_path):
    from clearspot.verify.weekly import with_feedback
    tiles = with_feedback({"t39_32": {"week": {"hitRate": 0.8, "n": 10}}}, {"t39_32": {"up": 5, "down": 1}, "t36_27": {"up": 2, "down": 0}})
    assert tiles["t39_32"]["feedback"] == {"up": 5, "down": 1}
    assert tiles["t36_27"] == {"feedback": {"up": 2, "down": 0}}
    m = metrics.write_metrics(LocalPublisher(tmp_path), {"0-1": {"hitRate": 0.9, "brier": 0.1, "falseAlarm": 0.1, "n": 10}}, tiles,
                              datetime(2026, 12, 14, tzinfo=timezone.utc))
    validate("metrics", m)


def test_nightly_verify_publishes_feedback_while_sarah_is_pending(tmp_path, monkeypatch):
    from datetime import date
    from clearspot import jobs
    db = tmp_path / "fb.sqlite"
    con = sqlite3.connect(db)
    con.execute("create table feedback (id integer primary key, received_at text, cell text, spot_id text, verdict text, date text, lang text)")
    con.execute("insert into feedback (received_at, cell, spot_id, verdict, date, lang) values ('2026-12-12', 'c3993_3285', null, 'up', '2026-12-12', 'tr')")
    con.commit(); con.close()
    monkeypatch.setenv("CLEARSPOT_FEEDBACK_DB", str(db))

    def pending(*a, **k):
        raise LayerDisabled("no CM SAF account")
    monkeypatch.setattr(sarah, "load_dni", pending)
    m = jobs._verify_day(date(2026, 12, 12), LocalPublisher(tmp_path), datetime(2026, 12, 14, 3, tzinfo=timezone.utc))
    assert m["status"] == "pending" and m["tiles"]["t39_32"]["feedback"] == {"up": 1, "down": 0}
