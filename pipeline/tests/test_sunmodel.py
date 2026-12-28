import numpy as np
import pandas as pd
import pytest
import xarray as xr

from clearspot.scoring import sunmodel

LAT, LON = np.arange(38, 42.1, 0.25), np.arange(30, 35.1, 0.25)


def sky(low=0.0, middle=0.0, high=0.0, light=0.95, water=0.0, ice=0.0, day="2026-12-20"):
    """A model run over a flat land whose light is `light` of what a clear sky gives."""
    vt = pd.date_range(f"{day}T03:00", periods=6, freq="3h")
    la, lo = np.meshgrid(LAT, LON, indexing="ij")
    total = [np.zeros(la.shape)]
    for a, b in zip(vt, vt[1:]):
        el, _ = sunmodel.solar_position_fast(pd.date_range(a, b, periods=7), la, lo)
        total.append(total[-1] + light * sunmodel._clear_light(np.sin(np.radians(el))).mean(0) * 10800)
    flat = lambda v: np.full((6, *la.shape), float(v))
    data = {"lcc": flat(low), "mcc": flat(middle), "hcc": flat(high), "tcc": flat(max(low, middle, high)), "tclw": flat(water), "tciw": flat(ice), "ssrd": np.stack(total)}
    return xr.Dataset({k: (("step", "latitude", "longitude"), v) for k, v in data.items()}, {"latitude": LAT, "longitude": LON, "valid_time": ("step", vt)})


NOON = pd.DatetimeIndex(["2026-12-20T10:00"])


def test_light_share_is_found_back_and_borrowed_after_dark():
    for when in ("2026-12-20T10:00", "2026-12-20T17:30"):
        assert float(sunmodel._light(sky(light=0.6), pd.DatetimeIndex([when])).mean()) == pytest.approx(0.6, abs=0.02)


def test_clear_sky_lid_and_thin_veil():
    at = ([39.9], [32.8])
    clear = sunmodel.sun_chance(sky(), NOON, *at).item()
    lid = sunmodel.sun_chance(sky(low=1, middle=1, light=0.2, water=0.2), NOON, *at).item()
    veil = sunmodel.sun_chance(sky(high=1, light=0.85, ice=0.005), NOON, *at).item()
    thick = sunmodel.sun_chance(sky(high=1, middle=1, light=0.3, ice=0.2, water=0.05), NOON, *at).item()
    assert clear > 0.85 and lid < 0.15 and veil > thick + 0.3


def test_a_whole_tile_is_smooth_and_the_first_step_may_lack_the_light_sum():
    s = sky(); s["ssrd"] = s["ssrd"].copy(data=np.where(np.arange(6)[:, None, None] == 0, np.nan, s["ssrd"]))
    lat, lon = 39 + (np.arange(50) + 0.5) / 50, 32 + (np.arange(50) + 0.5) / 50
    p = sunmodel.sun_chance(s, pd.date_range("2026-12-20T07:00", periods=5, freq="1h"), lat, lon)
    assert p.shape == (5, 50, 50) and np.isfinite(p).all() and p.min() > 0.6


def test_runs_without_the_light_fields_fall_back():
    assert sunmodel.available(sky()) and not sunmodel.available(sky().drop_vars("ssrd"))


def test_the_high_sun_of_summer_is_known_too():
    at, noon = ([39.9], [32.8]), pd.DatetimeIndex(["2026-07-15T10:00"])
    clear = sunmodel.sun_chance(sky(day="2026-07-15", water=0.01), noon, *at).item()
    lid = sunmodel.sun_chance(sky(low=1, middle=1, light=0.25, water=0.3, day="2026-07-15"), noon, *at).item()
    assert clear > 0.9 and lid < 0.15
