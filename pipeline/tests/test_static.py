import math
from pathlib import Path

import numpy as np
import pytest

from clearspot.candidates.osm_extract import clip, extract, prefilter
from clearspot.export.static import build_spots_tile
from clearspot.export.validate import validate

MINI = Path(__file__).parent / "data" / "mini.osm"


class FlatLandWest:
    """Land (100 m) west of 27.4995 E and everywhere inland; sea east of it."""

    def height(self, lat, lon):
        lat, lon = np.broadcast_arrays(np.atleast_1d(np.asarray(lat, float)), np.atleast_1d(np.asarray(lon, float)))
        return np.where((lon < 27.4995) | (lat > 38), 100.0, 0.0).astype("float32")

    def land(self, lat, lon):
        return self.height(lat, lon) > 0.5


def test_prefilter_splits_layers(tmp_path):
    files = prefilter(MINI, tmp_path)
    assert set(files) == {"candidates", "buildings", "roads", "rivers", "trees"}
    assert len(extract(files["candidates"], ["t39_32"])["t39_32"]) == 4


def test_clip_bbox(tmp_path):
    files = prefilter(MINI, tmp_path)
    out = clip(files["roads"], (27.4, 36.6, 27.6, 36.7), tmp_path / "r.osm.pbf")
    assert out.exists()


def test_build_spots_tile_from_mini(tmp_path):
    files = prefilter(MINI, tmp_path)
    cands = extract(files["candidates"], ["t36_27"])["t36_27"]
    tile = build_spots_tile("t36_27", cands, FlatLandWest(), osm_files=files, depth_at=lambda la, lo: 6.0, horizon_radius_m=3000)
    validate("spots", tile)
    by_name = {s["name"]["default"]: s for s in tile["spots"]}
    pal = by_name["Palamutbükü"]
    assert pal["access"] == "car" and pal["sea"]["substrate"] == "pebble" and pal["sea"]["depthM"] == 6.0
    assert abs(((pal["sea"]["normalDeg"] - 90 + 180) % 360) - 180) <= 25
    assert by_name["Gizli Koy"]["access"] == "boat"
    assert all(0 <= sp["shade"] <= 100 for sp in tile["spots"])
