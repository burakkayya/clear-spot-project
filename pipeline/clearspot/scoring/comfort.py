"""Simplified UTCI-like "feels like" temperature and comfort classes."""
from __future__ import annotations

import numpy as np

CLASS_EDGES = (-13.0, 0.0, 9.0, 26.0)  # very cold | cold | cool | comfortable | hot


def feels_like(t2m_c, wind_ms, sun_wm2) -> np.ndarray:
    """feels = t + 0.0047·sun − 0.7·wind^0.75, clamped to [-40, 46] °C.

    A deliberately small model: sunshine on skin warms, wind at pedestrian height cools.
    Inputs are local values (wind already reduced by shelter, sun = direct beam on the spot).
    """
    t = np.asarray(t2m_c, float)
    w = np.clip(np.asarray(wind_ms, float), 0, None)
    s = np.clip(np.asarray(sun_wm2, float), 0, None)
    return np.clip(t + 0.0047 * s - 0.7 * w ** 0.75, -40, 46)


def comfort_class(feels) -> np.ndarray:
    """0 very cold (<-13), 1 cold (-13..0), 2 cool (0..9), 3 comfortable (9..26), 4 hot (>26)."""
    f = np.asarray(feels, float)
    return np.where(f > CLASS_EDGES[-1], 4, np.digitize(f, CLASS_EDGES[:-1])).astype(int)
