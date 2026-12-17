import numpy as np

from clearspot.climate import flex, stats
from clearspot.export.climate import build_climate_tile
from clearspot.export.validate import validate


def test_sunny_fraction_from_cloud_cover():
    assert stats.sunny_frac(np.zeros((10, 2, 2))).tolist() == [[1.0, 1.0], [1.0, 1.0]]
    half = np.concatenate([np.zeros((5, 1, 1)), np.ones((5, 1, 1))])
    assert stats.sunny_frac(half)[0, 0] == 0.5


def test_cove_calm_depends_on_exposure_to_the_wind():
    speed = np.array([8.0, 8.0]); dir_from = np.array([180.0, 0.0])
    exposure = [0, 0, 0, 0, 100, 0, 0, 0]  # open only to the south
    assert flex.cove_calm(speed, dir_from, exposure).tolist() == [False, True]


def test_flexibility_of_complementary_coves():
    days = 10
    a = np.array([d % 2 == 0 for d in range(days)]); b = ~a
    xy = np.array([[0.0, 0.0], [5.0, 0.0]])  # km
    assert flex.flexibility(np.stack([a, b], axis=1), xy, radius_km=25).tolist() == [1.0, 1.0]
    assert flex.flexibility(a[:, None], xy[:1], radius_km=25).tolist() == [0.5]


def test_climate_tile_matches_contract():
    months = [{"sunnyHoursFrac": 0.5, "waveCalmFrac": 0.6}] * 12
    validate("climate", build_climate_tile("t36_27", "era5", months, {"osm-w1": [0.9] * 12}))


def test_months_without_era5_data_are_null_not_zero():
    months = [{"sunnyHoursFrac": 0.5}] * 11 + [{"sunnyHoursFrac": None}]
    tile = build_climate_tile("t36_27", "era5", months, {"osm-w1": [0.9] * 11 + [None]})
    assert tile["months"][11]["sunnyHoursFrac"] is None and tile["spots"]["osm-w1"]["flex"][11] is None
