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



def solar_position_fast(times: pd.DatetimeIndex, lat: np.ndarray, lon: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Vectorised NOAA approximation for whole grids (< 0.3° error), shape (len(times),) + lat.shape."""
    times = pd.DatetimeIndex(times)
    lat = np.asarray(lat, float)
    lon = np.asarray(lon, float)
    doy = times.dayofyear.to_numpy()[:, None]
    hour = (times.hour + times.minute / 60 + times.second / 3600).to_numpy()[:, None]
    g = 2 * np.pi / 365 * (doy - 1 + (hour - 12) / 24)
    eot = 229.18 * (0.000075 + 0.001868 * np.cos(g) - 0.032077 * np.sin(g)
                    - 0.014615 * np.cos(2 * g) - 0.040849 * np.sin(2 * g))
    decl = (0.006918 - 0.399912 * np.cos(g) + 0.070257 * np.sin(g) - 0.006758 * np.cos(2 * g)
            + 0.000907 * np.sin(2 * g) - 0.002697 * np.cos(3 * g) + 0.00148 * np.sin(3 * g))
    flat_lat = np.radians(lat.reshape(1, -1))
    tst = hour * 60 + eot + 4 * lon.reshape(1, -1)
    ha = np.radians(tst / 4 - 180)
    cos_zen = np.sin(flat_lat) * np.sin(decl) + np.cos(flat_lat) * np.cos(decl) * np.cos(ha)
    el = 90 - np.degrees(np.arccos(np.clip(cos_zen, -1, 1)))
    az = np.degrees(np.arctan2(np.sin(ha), np.cos(ha) * np.sin(flat_lat) - np.tan(decl) * np.cos(flat_lat))) + 180
    shape = (len(times),) + lat.shape
    return el.reshape(shape), (az % 360).reshape(shape)
