"""Solar position (NREL SPA via pvlib)."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pvlib


def solar_position(times: pd.DatetimeIndex, lat, lon) -> tuple[np.ndarray, np.ndarray]:
    """Apparent elevation and azimuth (degrees, azimuth clockwise from north).

    `lat`/`lon` may be scalars (one location, many times) or arrays broadcastable
    against `times` for many locations at one time each.
    """
    times = pd.DatetimeIndex(times)
    if np.ndim(lat) == 0 and np.ndim(lon) == 0:
        sp = pvlib.solarposition.get_solarposition(times, float(lat), float(lon))
        return sp["apparent_elevation"].to_numpy(), sp["azimuth"].to_numpy()
    lat_a, lon_a = np.broadcast_arrays(np.asarray(lat, float), np.asarray(lon, float))
    el = np.empty((len(times),) + lat_a.shape)
    az = np.empty_like(el)
    for idx in np.ndindex(lat_a.shape):
        sp = pvlib.solarposition.get_solarposition(times, lat_a[idx], lon_a[idx])
        el[(slice(None),) + idx] = sp["apparent_elevation"].to_numpy()
        az[(slice(None),) + idx] = sp["azimuth"].to_numpy()
    return el, az

