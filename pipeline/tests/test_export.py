import gzip
import json
from datetime import datetime, timezone

import numpy as np
import pytest

from clearspot.config import CONTRACTS_DIR, Settings
from clearspot.export.encode import b64, decode
from clearspot.export.index import update_index
from clearspot.export.live import build_live_tile
from clearspot.export.model import build_model_tile
from clearspot.export.validate import validate
from clearspot.publish import LocalPublisher, R2Publisher, get_publisher
from clearspot.sources import LayerDisabled

T0 = datetime(2026, 12, 14, 9, 0, tzinfo=timezone.utc)


def live_inputs():
    rng = np.random.default_rng(1)
    fields = {
        "sunProb": rng.integers(0, 101, (21, 50, 50), dtype=np.uint8),
        "precipRate": np.zeros((21, 50, 50), np.uint8),
        "precipType": np.zeros((21, 50, 50), np.uint8),
        "fogTopM": np.full((50, 50), 1050, np.uint16),
    }
    hourly = {"t2m": np.full((6, 10, 10), -3, np.int8), "wind10": np.full((6, 10, 10), 12, np.uint8),
              "windDir": np.full((6, 10, 10), 22, np.uint8)}
    return fields, hourly


def test_b64_roundtrip_dtypes():
    for arr in (np.array([0, 7, 255], np.uint8), np.array([-5, 3], np.int8), np.array([0, 1050, 65535], np.uint16)):
        assert np.array_equal(decode(b64(arr), arr.dtype), arr)


def test_fixtures_are_valid():
    for kind in ("index", "live", "model", "sea", "spots", "travel", "metrics", "climate", "light"):
        name = {"index": "index.json", "metrics": "metrics.json", "sea": "sea.t36_27.json", "climate": "climate.t36_27.json"}.get(kind, f"{kind}.t39_32.json")
        validate(kind, json.loads((CONTRACTS_DIR / "fixtures" / name).read_text(encoding="utf-8")))


def test_build_live_tile_matches_contract():
    fields, hourly = live_inputs()
    tile = build_live_tile("t39_32", T0, T0, fields, hourly, ["ecmwf-ifs"])
    validate("live", tile)
    assert np.array_equal(decode(tile["fields"]["sunProb"], np.uint8).reshape(21, 50, 50), fields["sunProb"])
    assert tile["grid"]["lat0"] == 39.0 and tile["issuedAt"] == "2026-12-14T09:00:00Z"


def test_build_live_tile_rejects_wrong_shape():
    fields, hourly = live_inputs()
    fields["sunProb"] = fields["sunProb"][:20]
    with pytest.raises(ValueError):
        build_live_tile("t39_32", T0, T0, fields, hourly, [])


def test_build_model_tile_matches_contract():
    dates = [f"2026-12-{15 + d:02d}" for d in range(15)]
    blocks = {"dates": dates[:2], "sunProb": np.full((2, 3, 10, 10), 60, np.uint8)}
    daily = {"dates": dates, **{k: np.full((15, 10, 10), 50, np.uint8) for k in ("sunProb", "precipProb", "ensembleSpread")},
             "tmax": np.full((15, 10, 10), 8, np.int8), "tmin": np.full((15, 10, 10), -2, np.int8)}
    hours = {"start": T0, "t2m": np.full((48, 10, 10), 8, np.int8),
             **{k: np.full((48, 10, 10), 50, np.uint8) for k in ("sunProb", "wind10", "windDir", "rain")}}
    validate("model", build_model_tile("t39_32", T0, T0, blocks, daily, hours))


def test_local_publisher_writes_gzip(tmp_path):
    pub = LocalPublisher(tmp_path)
    pub.put_json_gz("v1/live/t39_32.json.gz", {"a": 1})
    with gzip.open(tmp_path / "v1/live/t39_32.json.gz", "rt", encoding="utf-8") as f:
        assert json.load(f) == {"a": 1}


def test_index_update_keeps_other_tiles(tmp_path):
    pub = LocalPublisher(tmp_path)
    update_index(pub, {"t39_32": {"live": "2026-12-14T09:00:00Z"}}, {"ecmwf": "ok"}, now=T0)
    idx = update_index(pub, {"t36_27": {"sea": "2026-12-14T09:10:00Z"}}, {"cmems": "disabled"}, now=T0)
    validate("index", idx)
    assert idx["tiles"]["t39_32"]["live"] == "2026-12-14T09:00:00Z"
    assert idx["tiles"]["t36_27"]["sea"] == "2026-12-14T09:10:00Z"
    assert idx["layers"]["ecmwf"] == "ok" and idx["layers"]["cmems"] == "disabled" and idx["layers"]["fci"] == "disabled"
    assert json.loads((tmp_path / "v1/index.json").read_text(encoding="utf-8")) == idx


def test_publisher_defaults_to_local_without_r2(tmp_path, monkeypatch):
    monkeypatch.delenv("R2_BUCKET", raising=False)
    assert isinstance(get_publisher(Settings.from_env(), out_dir=tmp_path), LocalPublisher)
    with pytest.raises(LayerDisabled):
        R2Publisher(Settings.from_env())
