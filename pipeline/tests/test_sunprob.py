import numpy as np
import pandas as pd
import xarray as xr

from clearspot.scoring.regrid import to_grid, to_times
from clearspot.scoring.sunprob import sun_probability, sun_share
from clearspot.sun.clearsky import dni_clear, dni_clear_grid, linke_for
from clearspot.sun.geometry import solar_position, solar_position_fast

NOON = pd.DatetimeIndex(["2026-12-21T09:45:00Z"])


def z(v):
    return np.array([v], dtype=float)


def test_clear_sky_noon_is_sunny():
    assert sun_probability(z(800), sun_share(z(0), z(0), z(0)), z(26.6))[0] >= 95


def test_full_low_or_middle_cloud_is_not_sunny_however_strong_the_sun():
    assert sun_probability(z(950), sun_share(z(1), z(0), z(0)), z(60))[0] <= 20
    assert sun_probability(z(950), sun_share(z(0), z(1), z(0)), z(60))[0] <= 20
    assert sun_probability(z(800), sun_share(z(1), z(1), z(0)), z(26.6))[0] <= 5


def test_half_a_low_deck_is_a_coin_toss():
    assert 45 <= sun_probability(z(800), sun_share(z(0.5), z(0), z(0)), z(26.6))[0] <= 65


def test_thin_high_cloud_lets_sun_through():
    assert sun_probability(z(800), sun_share(z(0), z(0), z(1)), z(26.6))[0] >= 60


def test_night_cell_is_255():
    out = sun_probability(z(0), sun_share(z(0), z(0), z(0)), z(-5))
    assert out.dtype == np.uint8 and out[0] == 255


def test_fast_solar_position_matches_spa():
    el, az = solar_position(NOON, 39.93, 32.85)
    fel, faz = solar_position_fast(NOON, np.array([[39.93]]), np.array([[32.85]]))
    assert abs(fel[0, 0, 0] - el[0]) < 0.3 and abs(faz[0, 0, 0] - az[0]) < 0.5


def test_grid_dni_close_to_pvlib():
    ref = dni_clear(NOON, 39.93, 32.85, elevation_m=900.0)[0]
    el, _ = solar_position_fast(NOON, np.array([39.93]), np.array([32.85]))
    grid = dni_clear_grid(NOON, el, altitude_m=900.0, linke=linke_for(NOON[0], 39.93, 32.85))
    assert abs(grid[0, 0] - ref) / ref < 0.12


def test_regrid_reproduces_linear_ramp():
    lat = np.arange(35.0, 43.0, 0.25)
    lon = np.arange(25.0, 45.0, 0.25)
    da = xr.DataArray(lat[:, None] * 2 + lon[None, :], coords={"latitude": lat, "longitude": lon}, dims=("latitude", "longitude"))
    tl, tn = np.array([39.01, 39.37]), np.array([32.01, 32.99])
    out = to_grid(da, tl, tn)
    assert np.allclose(out.values, tl[:, None] * 2 + tn[None, :], atol=1e-6)


def test_to_times_interpolates_and_clamps():
    vt = pd.date_range("2026-12-14T00:00", periods=3, freq="3h")
    da = xr.DataArray([0.0, 0.9, 1.2], coords={"step": [0, 3, 6], "valid_time": ("step", vt)}, dims=("step",))
    out = to_times(da, pd.DatetimeIndex(["2026-12-14T01:30", "2026-12-14T06:00"]), clamp=(0.0, 1.0))
    assert np.allclose(out.values, [0.45, 1.0])


def test_to_times_ignores_reference_time_coord():
    vt = pd.date_range("2026-12-14T00:00", periods=2, freq="3h")
    da = xr.DataArray([0.0, 0.6], coords={"step": [0, 3], "valid_time": ("step", vt), "time": np.datetime64("2026-12-14")}, dims=("step",))
    out = to_times(da, pd.DatetimeIndex(["2026-12-14T01:30"]))
    assert np.allclose(out.values, [0.3])
