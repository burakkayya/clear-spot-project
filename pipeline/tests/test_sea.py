import gzip
import json
from datetime import datetime, timezone

import numpy as np
import pytest

from clearspot.export.validate import validate
from clearspot.publish import LocalPublisher
from clearspot.scoring import sea
from fakes import FakeSource

RUN = datetime(2026, 12, 14, 0, tzinfo=timezone.utc)
NOW = datetime(2026, 12, 14, 9, 7, tzinfo=timezone.utc)


def test_wave_classes_and_boundaries():
    assert sea.wave_class(0.05) == "glassy"
    assert sea.wave_class(0.1) == "calm"
    assert sea.wave_class(0.3) == "light"
    assert sea.wave_class(1.25) == "rough" and sea.wave_class(1.3) == "rough"
    assert sea.wave_class(0.8) == "wavy"


def test_only_land_close_by_shelters_a_cove():
    closed, wide_gulf, open_sea = [1] * 8, [16] * 8, [100] * 8  # 0.5, 8 and 50 km of open water
    assert sea.cove_wave(2.0, 200.0, closed) == pytest.approx(0.2)
    assert sea.cove_wave(2.0, 200.0, wide_gulf) == pytest.approx(2.0)  # the model's wave already knows a shore 8 km away
    assert sea.cove_wave(2.0, 200.0, open_sea) == pytest.approx(2.0)


def test_waves_come_in_from_the_sides_too():
    south_only = [0, 0, 0, 0, 100, 0, 0, 0]
    assert 0 < sea.cove_wave(1.0, 225.0, south_only) < sea.cove_wave(1.0, 180.0, south_only) < 1
    assert sea.cove_wave(1.0, 0.0, south_only) == 0


def test_model_waves_are_lifted_to_what_satellites_measure():
    assert sea.offshore_wave(0.4) == pytest.approx(0.54, abs=0.01)  # the model is about 11 cm short around 1 m and below
    assert sea.offshore_wave(3.0) == pytest.approx(3.0, abs=0.05)
    assert sea.offshore_wave(0.0) == 0.0  # no sea in the model there


def test_swell_and_wind_sea_split():
    swell, wind_sea = sea.split_swell(1.0, 8.0, 10.0, 3.0)
    assert 0 < wind_sea < 0.3 and swell > 0.9


def test_clarity_pebble_calm_and_sand_after_rain():
    assert sea.clarity(None, 0.2, "pebble", 0.0, 9.0) >= 80
    assert sea.clarity(None, 0.6, "sand", 40.0, 1.0) <= 40
    assert sea.clarity(60, 0.1, "rock", 0.0, 9.0) == 60  # a measurement replaces the prior


def test_foam():
    assert sea.foam(0.2, 8.0) == 0
    assert sea.foam(1.5, 10.0) > 60


def test_run_sea_writes_valid_tile(tmp_path):
    import shutil
    from clearspot.config import CONTRACTS_DIR
    pub = LocalPublisher(tmp_path)
    (tmp_path / "v1/static/t36_27").mkdir(parents=True)
    spots = json.loads((CONTRACTS_DIR / "fixtures/spots.t36_27.json").read_text(encoding="utf-8"))
    next(s for s in spots["spots"] if s["id"] == "osm-w2003")["sea"]["exposure"] = [0, 1, 2, 2, 3, 2, 1, 0]  # hills all around, 1.5 km of water
    with gzip.open(tmp_path / "v1/static/t36_27/spots.json.gz", "wt", encoding="utf-8") as f:
        json.dump(spots, f)
    from clearspot.runs import run_sea
    run_sea(NOW, ["t36_27"], source=FakeSource(clear=True), run=RUN, publisher=pub)
    with gzip.open(tmp_path / "v1/sea/t36_27.json.gz", "rt", encoding="utf-8") as f:
        tile = validate("sea", json.load(f))
    assert set(tile["spots"]) == {"osm-w2001", "osm-w2002", "osm-w2003"}
    assert tile["hours"][0] == "2026-12-14T09:00:00Z"
    exposed, sheltered = tile["spots"]["osm-w2002"]["hs"][0], tile["spots"]["osm-w2003"]["hs"][0]
    assert exposed > sheltered


def test_sheltered_bay_still_gets_local_wind_chop():
    from clearspot.scoring.sea import local_wind_sea
    bay = [0, 0, 0, 2, 12, 1, 1, 2]  # Fethiye Kumburnu: ~6 km of open water to the south only
    south = local_wind_sea(10.0, 180.0, bay)
    assert 0.3 <= south <= 0.5
    assert local_wind_sea(10.0, 0.0, bay) == 0.0       # offshore wind: flat
    assert local_wind_sea(0.0, 180.0, bay) == 0.0
    assert local_wind_sea(25.0, 180.0, [100] * 8) <= 0.21 * 25 ** 2 / 9.81  # never beyond a fully developed sea


def finer(heights, broken=()):
    """A fine model with one bay (36.60 N, 29.05 E) of these heights and land everywhere else."""
    import numpy as np
    import xarray as xr
    from clearspot.sources import cmems

    def open_(name, box):
        if any(b in name for b in broken):
            raise OSError("gone")
        la, lo = np.array([36.60, 36.64]), np.array([29.05, 29.09])
        v = np.full((len(heights), 2, 2), np.nan)
        v[:, 0, 0] = heights if "med" in name else np.nan
        return xr.DataArray(v, {"time": TIMES[:len(heights)], "latitude": la, "longitude": lo}, ("time", "latitude", "longitude"))
    return cmems.Waves(TIMES[:len(heights)], open_)


TIMES = __import__("pandas").date_range("2026-12-14T09:00", periods=25, freq="3h")


def test_the_finer_waves_answer_only_for_water_they_know():
    w = finer([0.4, 0.8])
    model, heights = w.at(36.59, 29.05)
    assert model == "med" and list(heights) == [0.4, 0.8]
    assert w.at(36.60, 29.20) is None
    assert finer([0.4], broken=("med",)).at(36.60, 29.05) is None and finer([0.4], broken=("med", "blk")).at(36.60, 29.05) is None


def test_finer_waves_are_levelled_on_the_satellites():
    assert sea.offshore_wave_fine(0.0, "med") == 0.0
    assert 0.35 < sea.offshore_wave_fine(0.35, "blk") < sea.offshore_wave_fine(0.35, "med") < 0.5
    assert sea.offshore_wave_fine(2.5, "med") < 2.5


def test_run_sea_prefers_the_finer_waves(tmp_path):
    import numpy as np
    from clearspot.config import CONTRACTS_DIR
    from clearspot.runs import run_sea

    class Everywhere:
        def __init__(self, h): self.h = h
        def at(self, lat, lon): return None if self.h is None else ("med", np.full(25, self.h))

    def heights(h):
        pub = LocalPublisher(tmp_path)
        (tmp_path / "v1/static/t36_27").mkdir(parents=True, exist_ok=True)
        with gzip.open(tmp_path / "v1/static/t36_27/spots.json.gz", "wt", encoding="utf-8") as f:
            f.write((CONTRACTS_DIR / "fixtures/spots.t36_27.json").read_text(encoding="utf-8"))
        run_sea(NOW, ["t36_27"], source=FakeSource(clear=True), run=RUN, publisher=pub, fine=None if h == "none" else lambda times: Everywhere(h))
        with gzip.open(tmp_path / "v1/sea/t36_27.json.gz", "rt", encoding="utf-8") as f:
            return json.load(f)["spots"]["osm-w2002"]["hs"]
    assert min(heights(3.0)) > max(heights("none"))
    assert heights(None) == heights("none")  # water the finer model does not know keeps ECMWF's waves


def test_the_finer_model_already_sees_land_a_few_kilometres_away():
    ring = [6] * 8  # 3 km of water on every side
    assert sea.cove_wave(1.0, 180, ring) == pytest.approx(0.6)
    assert sea.cove_wave(1.0, 180, ring, sea.SHELTER_FINE_M) == pytest.approx(1.0)
    assert sea.cove_wave(1.0, 180, [1] * 8, sea.SHELTER_FINE_M) == pytest.approx(0.25)  # a cove 500 m wide
