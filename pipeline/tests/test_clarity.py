"""Measured sea clarity: Copernicus Marine and Sentinel-2, without the network."""
import json
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import pytest
import xarray as xr

from clearspot.config import Settings
from clearspot.runs import SeaClarity
from clearspot.scoring import sea
from clearspot.sources import LayerDisabled, cmems, sentinel2
from clearspot.sources.cmems import Marine, Measured

NOW = datetime(2026, 12, 28, 9, tzinfo=timezone.utc)
BAY = {"bay": (36.60, 29.05, 180.0)}  # looks south
KEYS = Settings(**{**Settings.from_env().__dict__, "has_cmems": True, "has_cdse": True})


def test_both_scales_agree_on_clear_and_murky_water():
    # medians measured on 14–27 Dec 2026: Fethiye 0.17 FNU and 0.043 1/m, Sinop 2.7 FNU, off Istanbul 0.3 1/m
    assert sea.from_turbidity(0.17) > 90 and sea.from_kd490(0.043) > 90
    assert 40 < sea.from_turbidity(2.7) < 60 and 40 < sea.from_kd490(0.3) < 60
    assert sea.from_turbidity(0.0) == 97 and sea.from_turbidity(500) == 0
    v = [sea.from_turbidity(x) for x in np.geomspace(0.1, 80, 40)]
    assert all(a >= b for a, b in zip(v, v[1:]))


def test_waves_and_rain_still_stir_up_measured_water():
    assert sea.clarity(95, 0.1, "sand", 0, 9) == 95
    # 2,733 looks at Muğla's coves up to three days later: rough water costs about 10 points 400 m off the beach, heavy rain up to 15
    assert sea.clarity(95, 1.0, "sand", 0, 9) == 85 and 80 <= sea.clarity(95, 0.1, "sand", 60, 0.0) < 85


def opener(turbid_days, kd=0.05):
    """turbid_days: {days ago: FNU}; the 300 m product is empty, the gap-free one always has `kd`."""
    def open_(name):
        var, step = ("TUR", 0.001) if "tur-spm" in name else ("KD490", 0.003 if "300m" in name else 0.01)
        la, lo = np.arange(36.3, 36.9, step)[::-1], np.arange(28.8, 29.3, step)
        t = pd.date_range("2026-12-15", "2026-12-27")
        v = np.full((t.size, la.size, lo.size), np.nan, np.float32)
        if var == "TUR":
            for ago, fnu in turbid_days.items():
                v[-ago] = fnu
        elif "gapfree" in name:
            v[:] = kd
        v[:, la > 36.60] = np.nan  # land
        return xr.Dataset({var: (("time", "latitude", "longitude"), v)}, {"time": t, "latitude": la, "longitude": lo})
    return open_


def test_marine_takes_the_newest_fine_look_and_falls_back_to_the_gap_free_map():
    m = Marine(opener=opener({1: 0.2, 5: 9.0})).measure(BAY, NOW)["bay"]
    assert m.score == pytest.approx(sea.from_turbidity(0.2), abs=0.1) and "tur-spm" in m.source and m.at == pd.Timestamp("2026-12-27")
    old = Marine(opener=opener({10: 9.0})).measure(BAY, NOW)["bay"]
    assert "gapfree" in old.source and old.score == pytest.approx(90, abs=0.5)


def test_one_odd_look_does_not_decide():
    m = Marine(opener=opener({1: 9.0, 2: 0.2, 3: 0.2, 4: 0.2, 5: 0.2, 6: 9.0, 7: 9.0, 8: 9.0})).measure(BAY, NOW)["bay"]
    assert m.score == pytest.approx(sea.from_turbidity(0.2), abs=0.1)  # the middle one of the last five
    assert m.at == pd.Timestamp("2026-12-27")


def test_marine_survives_a_missing_product():
    def broken(name):
        if "tur-spm" in name:
            raise OSError("gone")
        return opener({})(name)
    assert "gapfree" in Marine(opener=broken).measure(BAY, NOW)["bay"].source


def test_accounts_are_required():
    none = Settings(**{**KEYS.__dict__, "has_cmems": False, "has_cdse": False})
    with pytest.raises(LayerDisabled):
        Marine(none)
    with pytest.raises(LayerDisabled):
        sentinel2.DataSpace(none)


def test_sentinel_2_is_levelled_on_the_official_map(tmp_path):
    import rasterio
    from pyproj import Transformer
    from rasterio.transform import from_origin
    x, y = Transformer.from_crs(4326, 32635, always_xy=True).transform(29.05, 36.60)
    n = 400
    tr = from_origin(x - n * 10, y + n * 10, 20, 20)
    rows = np.arange(n)[:, None] * np.ones((1, n))
    water = rows > n / 2  # sea south of the bay
    rho = np.where(rows < n / 2 + 25, sentinel2.to_reflectance(3.0), sentinel2.to_reflectance(0.3)) - 0.004  # murky near the beach; scene 0.004 too dark
    files = {}
    for name, v in (("SCL", np.where(water, 6, 4)), ("B04", np.rint((rho + 0.01) * 10000 + 1000)), ("B11", np.full((n, n), 1100))):
        files[name] = tmp_path / f"{name}.tif"
        with rasterio.open(files[name], "w", driver="GTiff", height=n, width=n, count=1, dtype="uint16", crs=32635, transform=tr) as d:
            d.write(v.astype("uint16"), 1)

    def official(bounds):
        la, lo = np.meshgrid(np.linspace(36.572, 36.588, 12), np.linspace(29.03, 29.07, 12))
        return la.ravel(), lo.ravel(), np.full(la.size, 0.3)
    got = sentinel2.sample(files, BAY, official)
    assert got["bay"] == pytest.approx(3.0, abs=0.4)
    assert sentinel2.sample(files, BAY, lambda b: (np.array([]),) * 3) == {}  # nothing to level it on
    assert sentinel2.sample(files, {"far": (38.0, 30.0, 0.0)}, official) == {}


class Fake:
    def __init__(self, found): self.found = found
    def measure(self, spots, now, *a): return {k: v for k, v in self.found.items() if k in spots}
    turbidity_map = None


def spot(k): return {"id": k, "lat": 36.6, "lon": 29.05, "sea": {"normalDeg": 180.0}}


def test_refresh_prefers_the_fine_look_unless_it_contradicts_the_coarse_one(tmp_path):
    day = pd.Timestamp("2026-12-24")
    coarse = {k: Measured(90, pd.Timestamp("2026-12-27"), 6, "gapfree") for k in ("cove", "sandy")} | {"open": Measured(95, day, 0, "tur")}
    fine = {"cove": Measured(80, day, 0, "sentinel-2"), "sandy": Measured(21, day, 0, "sentinel-2"), "hidden": Measured(70, day, 0, "sentinel-2")}
    c = SeaClarity(KEYS, tmp_path, lambda: Fake(coarse), lambda: Fake(fine))
    assert c.refresh({"t36_29": [spot(k) for k in ("cove", "sandy", "open", "hidden")] + [{"id": "hill"}], "t39_32": [{"id": "x"}]}, NOW) == {"t36_29": 4}
    got = {k: (v["score"], v["source"]) for k, v in c.read("t36_29", NOW).items()}
    assert got == {"cove": (80, "sentinel-2"), "sandy": (90, "gapfree"), "open": (95, "tur"), "hidden": (70, "sentinel-2")}
    assert set(c.read("t36_29", datetime(2027, 1, 9, tzinfo=timezone.utc))) == {"cove", "sandy"} - {"cove"}  # old answers are dropped


def test_run_sea_uses_the_measurement(tmp_path):
    import gzip
    from clearspot.config import CONTRACTS_DIR
    from clearspot.publish import LocalPublisher
    from clearspot.runs import run_sea
    from fakes import FakeSource
    (tmp_path / "v1/static/t36_27").mkdir(parents=True)
    with gzip.open(tmp_path / "v1/static/t36_27/spots.json.gz", "wt", encoding="utf-8") as f:
        f.write((CONTRACTS_DIR / "fixtures/spots.t36_27.json").read_text(encoding="utf-8"))
    (tmp_path / "clarity").mkdir()
    (tmp_path / "clarity/t36_27.json").write_text(json.dumps({"osm-w2003": {"score": 33.0, "at": "2026-12-13T09:00:00", "source": "sentinel-2"}}))
    now = datetime(2026, 12, 14, 9, 7, tzinfo=timezone.utc)
    run_sea(now, ["t36_27"], source=FakeSource(clear=True), run=datetime(2026, 12, 14, tzinfo=timezone.utc), publisher=LocalPublisher(tmp_path), clear=SeaClarity(KEYS, tmp_path / "clarity"))
    with gzip.open(tmp_path / "v1/sea/t36_27.json.gz", "rt", encoding="utf-8") as f:
        spots = json.load(f)["spots"]
    assert max(spots["osm-w2003"]["clarity"]) <= 33 and spots["osm-w2003"]["clarityMeasuredAt"] == "2026-12-13T09:00:00Z"
    assert "clarityMeasuredAt" not in spots["osm-w2002"]
