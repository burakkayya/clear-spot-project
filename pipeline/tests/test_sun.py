import numpy as np
import pandas as pd

from clearspot.sun.clearsky import SUNNY_DNI, dni_clear, is_sunny
from clearspot.sun.geometry import solar_position

ANK = (39.93, 32.85)
NOON = pd.DatetimeIndex(["2026-12-21T09:45:00Z"])
EVENING = pd.DatetimeIndex(["2026-12-21T16:00:00Z"])


def test_winter_noon_elevation_ankara():
    el, az = solar_position(NOON, *ANK)
    assert abs(el[0] - 26.6) <= 0.5
    assert abs(az[0] - 180.0) <= 3.0


def test_clear_sky_dni_at_noon_in_plausible_range():
    dni = dni_clear(NOON, *ANK, elevation_m=900.0)
    assert 700.0 <= dni[0] <= 1000.0


def test_dni_zero_after_sunset():
    el, _ = solar_position(EVENING, *ANK)
    assert el[0] < 0
    assert dni_clear(EVENING, *ANK, elevation_m=900.0)[0] == 0.0


def test_wmo_sunny_threshold():
    assert SUNNY_DNI == 120.0
    assert is_sunny(np.array([119.9, 120.1])).tolist() == [False, True]
