import gzip
import json
from datetime import datetime, timezone

import numpy as np

from clearspot.export.encode import decode
from clearspot.publish import LocalPublisher
from clearspot.runs import run_live, run_model
from fakes import FakeSource

NOW = datetime(2026, 12, 14, 9, 7, tzinfo=timezone.utc)
RUN = datetime(2026, 12, 14, 0, tzinfo=timezone.utc)


def read(path):
    with gzip.open(path, "rt", encoding="utf-8") as f:
        return json.load(f)


def test_run_live_writes_tile_and_index(tmp_path):
    pub = LocalPublisher(tmp_path)
    out = run_live(NOW, ["t39_32"], source=FakeSource(clear=True), run=RUN, publisher=pub)
    assert out == {"t39_32": "2026-12-14T09:07:00Z"}
    tile = read(tmp_path / "v1/live/t39_32.json.gz")
    assert tile["validFrom"] == "2026-12-14T09:00:00Z"
    sun = decode(tile["fields"]["sunProb"], np.uint8).reshape(21, 50, 50)
    assert sun[0].min() >= 95 and sun[0].max() <= 100  # clear midday
    fog = decode(tile["fields"]["fogTopM"], np.uint16)
    assert fog.max() == 0  # clear sky: no low cloud, no fog sea
    idx = json.loads((tmp_path / "v1/index.json").read_text(encoding="utf-8"))
    assert idx["tiles"]["t39_32"]["live"] == "2026-12-14T09:07:00Z" and idx["layers"]["ecmwf"] == "ok"


def test_run_live_overcast_is_dark(tmp_path):
    pub = LocalPublisher(tmp_path)
    run_live(NOW, ["t39_32"], source=FakeSource(clear=False), run=RUN, publisher=pub)
    sun = decode(read(tmp_path / "v1/live/t39_32.json.gz")["fields"]["sunProb"], np.uint8)
    day = sun[sun != 255]
    assert day.max() <= 5


def test_run_model_writes_model_tile(tmp_path):
    pub = LocalPublisher(tmp_path)
    run_model(NOW, ["t39_32"], source=FakeSource(clear=True), run=RUN, publisher=pub)
    tile = read(tmp_path / "v1/model/t39_32.json.gz")
    assert tile["blocks"]["dates"] == ["2026-12-15", "2026-12-16"]
    assert len(tile["daily"]["dates"]) == 15 and tile["daily"]["dates"][0] == "2026-12-14"
    assert decode(tile["daily"]["sunProb"], np.uint8).min() == 100
    assert decode(tile["daily"]["tmax"], np.int8).max() == 5


def test_model_tile_carries_the_next_48_hours(tmp_path):
    pub = LocalPublisher(tmp_path)
    run_model(NOW, ["t39_32"], source=FakeSource(clear=True), run=RUN, publisher=pub)
    h = read(tmp_path / "v1/model/t39_32.json.gz")["hours"]
    assert h["start"] == "2026-12-14T09:00:00Z" and h["n"] == 48
    sun = decode(h["sunProb"], np.uint8).reshape(48, 10, 10)
    assert sun[0].min() >= 95  # 12:00–13:00 local
    assert (sun[10] == 255).all()  # 22:00 local: night
    assert sun[24].min() >= 95  # tomorrow, same hour
    assert decode(h["t2m"], np.int8).max() == 5
    assert decode(h["wind10"], np.uint8).max() == 12  # 3 m/s × 4
    rain = decode(h["rain"], np.uint8)
    assert rain.shape == (4800,) and rain.min() >= 1  # 0.5 mm per 3 h step


def test_live_tile_carries_clear_sky_probability_for_night_mode(tmp_path):
    pub = LocalPublisher(tmp_path)
    night = datetime(2026, 12, 14, 19, 0, tzinfo=timezone.utc)
    run_live(night, ["t39_32"], source=FakeSource(clear=True), run=RUN, publisher=pub)
    tile = read(tmp_path / "v1/live/t39_32.json.gz")
    clear = decode(tile["fields"]["clearProb"], np.uint8).reshape(21, 50, 50)
    assert clear.min() >= 95  # clear sky at night: sun probability is 255 but the sky is clear
    run_live(night, ["t39_32"], source=FakeSource(clear=False), run=RUN, publisher=pub)
    assert decode(read(tmp_path / "v1/live/t39_32.json.gz")["fields"]["clearProb"], np.uint8).max() <= 5


def test_live_tile_has_sun_above_the_fog(tmp_path):
    pub = LocalPublisher(tmp_path)
    run_live(NOW, ["t39_32"], source=FakeSource(clear=False, low_only=True), run=RUN, publisher=pub)
    f = read(tmp_path / "v1/live/t39_32.json.gz")["fields"]
    sun = decode(f["sunProb"], np.uint8).reshape(21, 50, 50)
    above = decode(f["sunProbAboveFog"], np.uint8).reshape(21, 50, 50)
    assert sun[0].max() <= 15  # the valley sits in the stratus (measured: full low cloud lets the sun through 13–17 % of the time)
    assert above[0].min() >= 95  # above its top the sky is clear


def test_live_tile_flags_icy_roads(tmp_path):
    pub = LocalPublisher(tmp_path)
    run_live(NOW, ["t39_32"], source=FakeSource(clear=True, t2m_k=272.15), run=RUN, publisher=pub)
    ice = decode(read(tmp_path / "v1/live/t39_32.json.gz")["fields"]["roadIce"], np.uint8)
    assert ice.shape == (2500,) and ice.min() == 1  # −1 °C after ~2 mm in 12 h
    run_live(NOW, ["t39_32"], source=FakeSource(clear=True), run=RUN, publisher=pub)
    assert decode(read(tmp_path / "v1/live/t39_32.json.gz")["fields"]["roadIce"], np.uint8).max() == 0  # +5 °C


def test_a_failing_live_layer_does_not_stop_publishing(tmp_path, monkeypatch):
    from clearspot import runs

    def boom(tid, times, fields):
        raise RuntimeError("satellite grid mismatch")
    monkeypatch.setattr(runs, "LIVE_LAYERS", [boom])
    pub = LocalPublisher(tmp_path)
    out = run_live(NOW, ["t39_32", "t39_33"], source=FakeSource(clear=True), run=RUN, publisher=pub)
    assert set(out) == {"t39_32", "t39_33"}
    assert read(tmp_path / "v1/live/t39_32.json.gz")["sources"] == ["ecmwf-ifs"]


def test_one_broken_tile_does_not_stop_the_others(tmp_path, monkeypatch):
    from clearspot import runs
    real = runs.live_fields

    def flaky(tid, *a, **k):
        if tid == "t39_33":
            raise ValueError("bad grid")
        return real(tid, *a, **k)
    monkeypatch.setattr(runs, "live_fields", flaky)
    pub = LocalPublisher(tmp_path)
    out = run_live(NOW, ["t39_33", "t39_32"], source=FakeSource(clear=True), run=RUN, publisher=pub)
    assert set(out) == {"t39_32"}
    idx = json.loads((tmp_path / "v1/index.json").read_text(encoding="utf-8"))
    assert idx["tiles"]["t39_32"]["live"] == "2026-12-14T09:07:00Z"


def test_rain_probability_survives_a_missing_day_10_to_15_file(tmp_path):
    import pandas as pd
    import xarray as xr
    base = FakeSource(clear=True)

    def source(run, steps, params, *, stream="oper", type_=None, **k):
        if type_ == "ep":
            if list(steps) == [360]:
                raise RuntimeError("503 SlowDown")
            ends = list(range(24, 241, 12))  # the real 240 h file: 24 h windows ending every 12 h
            ds = base(run, ends, params, stream=stream, **k)
            return ds.assign(tpg1=ds["tpg1"] * 0 + 40.0).assign_coords(step=pd.to_timedelta(ends, unit="h"))
        return base(run, steps, params, stream=stream, **k)
    pub = LocalPublisher(tmp_path)
    run_model(NOW, ["t39_32"], source=source, run=RUN, publisher=pub)
    p = decode(read(tmp_path / "v1/model/t39_32.json.gz")["daily"]["precipProb"], np.uint8).reshape(15, 10, 10)
    assert p[:9].min() == 40
