"""Shade cover at a place: share of a 40 m circle under mapped trees, woods or buildings (shade mode)."""
from __future__ import annotations

import math

from shapely import affinity
from shapely.geometry import Point
from shapely.ops import unary_union

RADIUS_M = 40.0


def shade_cover(lat: float, lon: float, trees, buildings, radius_m: float = RADIUS_M, tree_tree=None, bld_tree=None) -> int:
    """0–100. `trees` are shapely geometries in lon/lat (crowns, rows, woods); `buildings` carry `.poly`."""
    kx, ky = 111_320.0 * math.cos(math.radians(lat)), 110_540.0
    circle_deg = affinity.scale(Point(lon, lat).buffer(1.0, 48), radius_m / kx, radius_m / ky)
    near_t = [trees[int(i)] for i in tree_tree.query(circle_deg)] if tree_tree is not None else list(trees)
    near_b = [buildings[int(i)].poly for i in bld_tree.query(circle_deg)] if bld_tree is not None else [b.poly for b in buildings]
    geoms = [g for g in near_t + near_b if g.intersects(circle_deg)]
    if not geoms:
        return 0
    covered = unary_union(geoms).intersection(circle_deg).area / circle_deg.area
    return int(round(min(1.0, covered) * 100))
