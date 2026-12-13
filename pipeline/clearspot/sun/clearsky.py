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


def is_sunny(dni: np.ndarray) -> np.ndarray:
    return np.asarray(dni) > SUNNY_DNI
