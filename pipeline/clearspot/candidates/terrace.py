"""Café, restaurant and bar terraces: where the outdoor tables stand, given a point mapped inside the building."""
from __future__ import annotations

import math

from shapely import affinity
from shapely.geometry import LineString, Point
from shapely.ops import nearest_points

TERRACE_KINDS = ("cafe", "restaurant", "bar")
OUT_M = 3.0  # tables stand about this far from the façade
STREET_MAX_M = 80.0


def _local(geom, lat: float, lon: float):
    """lon/lat → metres east/north of the point."""
    kx, ky = 111_320.0 * math.cos(math.radians(lat)), 110_540.0
    return affinity.scale(affinity.translate(geom, -lon, -lat), kx, ky, origin=(0, 0))


def street_side(lat: float, lon: float, buildings, roads, *, bld_tree=None, road_tree=None) -> tuple[float, float]:
    """The point just outside the façade facing the nearest street; unchanged when it already is in the open."""
    here = Point(lon, lat)
    near_b = [buildings[int(i)] for i in bld_tree.query(here)] if bld_tree is not None else buildings
    around = [b.poly for b in near_b if b.poly.covers(here)]
    if not around:
        return lat, lon
    home = _local(around[0], lat, lon)
    reach = here.buffer(STREET_MAX_M / 80_000)
    near_r = [roads[int(i)] for i in road_tree.query(reach)] if road_tree is not None else roads
    origin = Point(0, 0)
    street = min((nearest_points(origin, _local(r.line, lat, lon))[1] for r in near_r), key=origin.distance, default=None)
    if street is not None and 0.5 < origin.distance(street) <= STREET_MAX_M and not home.covers(street):
        path = LineString([origin, street])
        cut = path.intersection(home.boundary)
        wall = max((path.project(Point(c)) for g in getattr(cut, "geoms", [cut]) for c in g.coords), default=0.0)
        out = path.interpolate(min(wall + OUT_M, path.length))
    else:  # no street known: straight out through the nearest wall
        wall_pt = nearest_points(origin, home.boundary)[1]
        d = max(origin.distance(wall_pt), 1e-6)
        out = Point(wall_pt.x * (d + OUT_M) / d, wall_pt.y * (d + OUT_M) / d)
    kx, ky = 111_320.0 * math.cos(math.radians(lat)), 110_540.0
    return lat + out.y / ky, lon + out.x / kx
