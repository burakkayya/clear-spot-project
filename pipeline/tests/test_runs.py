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
    assert sun[0].max() <= 10  # the valley sits in the stratus (full low cloud lets ~8 % through)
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
