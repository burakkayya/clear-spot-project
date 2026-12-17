"""Coarse pedestrian wind shelter per 30° sector from DEM + OSM buildings (until CFD tables exist)."""
from __future__ import annotations

import numpy as np
from shapely.geometry import Point
from shapely.strtree import STRtree

from .dem import Sampler, offset

MAX_SHELTER = 80


def sectors(sampler: Sampler, buildings: list, lat: float, lon: float, tree: STRtree | None = None) -> list[int]:
    if tree is None and buildings:
        tree = STRtree([b.poly for b in buildings])
    ground = float(sampler.height(lat, lon)[0])
    dists = np.arange(30.0, 201.0, 10.0)
    out = []
    for s in range(12):
        best = 0.0
        for spread in (-10.0, 0.0, 10.0):
            la, lo = offset(lat, lon, np.full(dists.shape, s * 30.0 + spread), dists)
            heights = sampler.height(la, lo) - ground
            if tree is not None:
                for k, (a, b) in enumerate(zip(la, lo)):
                    for idx in tree.query(Point(b, a), predicate="intersects"):
                        heights[k] = max(heights[k], buildings[int(idx)].height_m + max(0.0, float(heights[k])))
            ang = np.degrees(np.arctan2(heights, dists)).max()
            best = max(best, float(ang))
        out.append(int(np.clip(round(best * 2.2), 0, MAX_SHELTER)))
    return out
