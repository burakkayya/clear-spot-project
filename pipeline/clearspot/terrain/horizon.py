"""72-bin terrain horizon (degrees above horizontal), bins of 5° clockwise from north."""
from __future__ import annotations

import numpy as np

from .dem import Sampler, offset

EARTH_R = 6_371_000.0


def profile(sampler: Sampler, lat: float, lon: float, ele: float | None = None, radius_m: float = 20_000,
            eye_m: float = 2.0) -> list[float]:
    h0 = (float(sampler.height(lat, lon)[0]) if ele is None else ele) + eye_m
    near = np.arange(30.0, min(2000.0, radius_m), 30.0)
    far = np.arange(2000.0, radius_m + 1, 200.0)
    dists = np.concatenate([near, far])
    out = []
    for k in range(72):
        la, lo = offset(lat, lon, np.full(dists.shape, k * 5 + 2.5), dists)
        h = sampler.height(la, lo) - dists ** 2 / (2 * EARTH_R)
        ang = np.degrees(np.arctan2(h - h0, dists))
        out.append(round(float(max(0.0, ang.max())), 2))
    return out
