"""Clear-sky direct normal irradiance and the WMO sunshine threshold."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pvlib

SUNNY_DNI = 120.0  # W/m², WMO sunshine definition


def dni_clear(times: pd.DatetimeIndex, lat: float, lon: float, elevation_m: float = 0.0) -> np.ndarray:
    """Ineichen–Perez clear-sky DNI with monthly Linke turbidity climatology (0 at night)."""
    times = pd.DatetimeIndex(times)
    loc = pvlib.location.Location(lat, lon, altitude=elevation_m)
    linke = pvlib.clearsky.lookup_linke_turbidity(times, lat, lon)
    cs = loc.get_clearsky(times, model="ineichen", linke_turbidity=linke)
    return np.nan_to_num(cs["dni"].to_numpy(), nan=0.0)


def linke_for(when, lat: float, lon: float) -> float:
    """Monthly Linke turbidity climatology at a point (pvlib map)."""
    return float(pvlib.clearsky.lookup_linke_turbidity(pd.DatetimeIndex([when]), lat, lon).iloc[0])


def dni_clear_grid(times: pd.DatetimeIndex, elevation_deg: np.ndarray, altitude_m=0.0, linke: float = 3.0) -> np.ndarray:
    """Vectorised Ineichen DNI from precomputed solar elevation (degrees); 0 when the sun is down."""
    times = pd.DatetimeIndex(times)
    el = np.asarray(elevation_deg, float)
    zen = np.clip(90.0 - el, 0, 89.9)
    am = pvlib.atmosphere.get_relative_airmass(zen)
    alt = np.asarray(altitude_m, float)
    am_abs = pvlib.atmosphere.get_absolute_airmass(am, pvlib.atmosphere.alt2pres(alt))
    extra = np.asarray(pvlib.irradiance.get_extra_radiation(times)).reshape((-1,) + (1,) * (el.ndim - 1))
    b = 0.664 + 0.163 / np.exp(-alt / 8000.0)
    dni = b * extra * np.exp(-0.09 * am_abs * (linke - 1))
    return np.where(el > 0, np.nan_to_num(dni, nan=0.0), 0.0)


def is_sunny(dni: np.ndarray) -> np.ndarray:
    return np.asarray(dni) > SUNNY_DNI
