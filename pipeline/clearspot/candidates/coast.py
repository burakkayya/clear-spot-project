"""Beach orientation, wave exposure and access mode.

`land(lat, lon) -> bool array` comes from the DEM sampler (height > 0) so no coastline
geometry is needed.
"""
from __future__ import annotations

import math

import numpy as np
from shapely.geometry import Point

WALK_SPEED_M_MIN = 75.0  # 4.5 km/h
DETOUR = 1.3


def _offset(lat: float, lon: float, bearing_deg: np.ndarray, dist_m: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    b = np.radians(bearing_deg)
    dlat = dist_m * np.cos(b) / 110_540
    dlon = dist_m * np.sin(b) / (111_320 * math.cos(math.radians(lat)))
    return lat + dlat, lon + dlon


def orientation(lat: float, lon: float, land, radius_m: float = 300) -> float:
    """Seaward normal (degrees clockwise from north) = circular mean of sea directions on a ring."""
    bearings = np.arange(0, 360, 10.0)
    la, lo = _offset(lat, lon, bearings, np.full(bearings.shape, radius_m))
    sea = ~np.asarray(land(la, lo), bool)
    rad = np.radians(bearings[sea])
    if not sea.any() or sea.all() or math.hypot(np.sin(rad).sum(), np.cos(rad).sum()) < 1e-6:
        return 180.0  # open water all around or no water: unknown orientation, assume south
    return float(np.degrees(math.atan2(np.sin(rad).sum(), np.cos(rad).sum())) % 360)


def exposure(lat: float, lon: float, land, max_fetch_m: float = 50_000, step_m: float = 250) -> list[int]:
    """8 sectors (wave FROM N, NE, … NW): open-water fetch as % of max_fetch."""
    out = []
    dists = np.arange(step_m, max_fetch_m + step_m, step_m)
    for s in range(8):
        bearing = s * 45.0
        la, lo = _offset(lat, lon, np.full(dists.shape, bearing), dists)
        hit = np.asarray(land(la, lo), bool)
        sea_idx = np.flatnonzero(~hit)
        if sea_idx.size == 0 or dists[sea_idx[0]] > 500:  # land right behind the beach: closed
            out.append(0)
            continue
        first = sea_idx[0]
        after = np.flatnonzero(hit[first:])
        fetch = dists[first + after[0]] - dists[first] if after.size else max_fetch_m
        out.append(int(round(100 * min(fetch, max_fetch_m) / max_fetch_m)))
    return out


def access(lat: float, lon: float, roads) -> tuple[str, int | None]:
    """('car', None) within 200 m of a drivable road, ('walk', minutes) within 1.5 km, else ('boat', None)."""
    p = Point(lon, lat)
    best = float("inf")
    for r in roads:
        if not r.drivable:
            continue
        d = r.line.distance(p) * 111_000 * (0.5 + 0.5 * math.cos(math.radians(lat)))
        best = min(best, d)
    if best <= 200:
        return "car", None
    if best <= 1500:
        return "walk", int(round(best * DETOUR / WALK_SPEED_M_MIN))
    return "boat", None


INLAND_WALK_MAX_M = 4000.0


def land_access(lat: float, lon: float, roads, walk_max_m: float = INLAND_WALK_MAX_M) -> tuple[str, int | None] | None:
    """Inland places: ('car', None) by a road, ('walk', minutes) up to `walk_max_m`, None when too far for an honest estimate."""
    from shapely.ops import nearest_points

    p = Point(lon, lat)
    kx, ky = 111_320 * math.cos(math.radians(lat)), 110_540

    def metres(r) -> float:
        q = nearest_points(r.line, p)[0]
        return math.hypot((q.x - lon) * kx, (q.y - lat) * ky)

    best = min((metres(r) for r in roads if r.drivable), default=float("inf"))
    if best <= 200:
        return "car", None
    if best <= walk_max_m:
        return "walk", int(round(best * DETOUR / WALK_SPEED_M_MIN))
    return None


def inland_access(lat: float, lon: float, roads) -> tuple[str, int | None]:
    """Like `land_access`, but a place far from any road is kept as walk-only (the app times the walk from the user)."""
    return land_access(lat, lon, roads) or ("walk", None)
