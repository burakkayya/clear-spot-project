"""72-bin terrain horizon (degrees above horizontal), bins of 5° clockwise from north."""
from __future__ import annotations

import math

import numpy as np
import shapely
from shapely.geometry import Point

from .dem import Sampler, offset

EARTH_R = 6_371_000.0
SIT_EYE_M = 1.2  # someone sitting on a bench or at a table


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


def with_buildings(horizon: list[float], lat: float, lon: float, buildings, radius_m: float = 250.0, tree=None) -> list[float]:
    """The same horizon with nearby buildings added: in a city they decide how much sun a bench or a terrace gets.

    Heights count from the local ground (the terrain profile already carries the hills). The building a place stands
    in is left out, or a point mapped inside its own café would sit in a well.
    """
    kx, ky = 111_320.0 * math.cos(math.radians(lat)), 110_540.0
    here = Point(lon, lat)
    near = [buildings[int(i)] for i in tree.query(here.buffer(radius_m / kx))] if tree is not None else buildings
    tall = [b for b in near if b.height_m > SIT_EYE_M]
    if not tall:
        return list(horizon)
    polys = shapely.transform(np.array([b.poly for b in tall], object), lambda xy: (xy - (lon, lat)) * (kx, ky))
    away = shapely.distance(polys, Point(0, 0))
    ok = (away > 0) & (away <= radius_m)
    if not ok.any():
        return list(horizon)
    polys, above = polys[ok], np.array([b.height_m - SIT_EYE_M for b in tall])[ok]
    az = np.radians(np.arange(72)[:, None] * 5 + np.array([1.25, 3.75])).ravel()  # two looks per bin
    ends = np.stack([radius_m * np.sin(az), radius_m * np.cos(az)], axis=1)
    rays = shapely.linestrings(np.stack([np.zeros_like(ends), ends], axis=1))
    shapely.prepare(polys)
    r, b = np.nonzero(shapely.intersects(polys[None, :], rays[:, None]))
    dist = np.maximum(shapely.distance(shapely.intersection(rays[r], polys[b]), Point(0, 0)), 0.5)
    walls = np.zeros(len(az))
    np.maximum.at(walls, r, np.degrees(np.arctan2(above[b], dist)))
    return [round(float(max(base, w)), 2) for base, w in zip(horizon, walls.reshape(72, 2).max(axis=1))]
