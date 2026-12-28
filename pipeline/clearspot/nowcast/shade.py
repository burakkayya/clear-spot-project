"""From clouds as a satellite sees them to the shade they throw on the ground."""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import ndimage

from ..sources.eumetsat_fci import LAT, LON, STEP, Frame
from ..sun.geometry import solar_position_fast
from . import parallax

_lon, _lat = np.meshgrid(LON, LAT)
KM_LAT = 110.54
KM_LON = 111.32 * np.cos(np.radians(_lat))
SUNNY_LIGHT = 0.25  # share of the clear-sky beam that still throws a shadow
FOG_TOP_M = 2500.0


def move(field: np.ndarray, cloudy: np.ndarray, dlat: np.ndarray, dlon: np.ndarray) -> np.ndarray:
    """Carry each cloudy cell by (dlat, dlon) degrees; where two land on one cell the stronger stays, 1–2 cell gaps are closed."""
    out = np.zeros_like(field)
    i, j = np.nonzero(cloudy)
    ii = np.rint(i - dlat[i, j] / STEP).astype(int)  # rows run north to south
    jj = np.rint(j + dlon[i, j] / STEP).astype(int)
    ok = (ii >= 0) & (ii < field.shape[0]) & (jj >= 0) & (jj < field.shape[1])
    np.maximum.at(out, (ii[ok], jj[ok]), field[i[ok], j[ok]])
    return ndimage.grey_closing(out, size=(3, 3))


def blocked(f: Frame, sin_el: np.ndarray | float, above_fog: bool = False) -> np.ndarray:
    """0–1 per cell: how surely the cloud there takes the sun away. Ice cloud dims the beam, broken low cloud hides it part of the time."""
    o = np.nan_to_num(f.opacity, nan=0.5)
    light = (1.0 - np.minimum(o, 0.999)) ** (1.0 / np.maximum(sin_el, 0.1))
    out = np.where(f.ice, 1.0 - np.minimum(light / SUNNY_LIGHT, 1.0), o)
    if above_fog:
        out = np.where((f.top > 0) & (f.top < FOG_TOP_M), 0.0, out)
    return out.astype(np.float32)


def true_place(f: Frame) -> tuple[np.ndarray, np.ndarray]:
    """(dlat, dlon) from where the satellite sees each cloud to where it stands."""
    return parallax.shift(_lat, _lon, f.top)[:2]


def overhead(f: Frame, place: tuple[np.ndarray, np.ndarray] | None = None) -> np.ndarray:
    """Cloud cover straight above each cell (for the night sky)."""
    o = np.nan_to_num(f.opacity, nan=0.5)
    return move(o, o > 0, *(place or true_place(f)))


def shade(f: Frame, when: pd.Timestamp, above_fog: bool = False, place: tuple[np.ndarray, np.ndarray] | None = None) -> np.ndarray:
    """0–1 per cell: shade on the ground if the clouds of `f` stood there at `when`. At noon in December a cloud 9 km up shades a place 17 km north."""
    el, az = (np.radians(np.repeat(np.repeat(a[0], 10, 0), 10, 1)[:LAT.size, :LON.size])
              for a in solar_position_fast(pd.DatetimeIndex([when]), _lat[::10, ::10] - 4.5 * STEP, _lon[::10, ::10] + 4.5 * STEP))  # the sun moves little in 0.2°
    el = np.clip(el, np.radians(6.0), None)
    dlat, dlon = place or true_place(f)
    away = f.top / 1000.0 / np.tan(el)
    b = blocked(f, np.sin(el), above_fog)
    return move(b, b > 0, dlat - away * np.cos(az) / KM_LAT, dlon - away * np.sin(az) / KM_LON)
