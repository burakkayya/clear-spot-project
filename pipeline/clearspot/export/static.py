"""Static spot tiles: candidates + horizon + wind shelter + access + sea attributes."""
from __future__ import annotations

import math
import tempfile
from dataclasses import replace
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from shapely.geometry import Point
from shapely.strtree import STRtree

from ..candidates import coast
from ..candidates.osm_extract import Candidate, buildings, clip, roads, trees
from ..candidates.shade import RADIUS_M as SHADE_RADIUS_M, shade_cover
from ..candidates.rank import quality, select
from ..candidates.terrace import TERRACE_KINDS, street_side
from ..sources import emodnet
from ..terrain import horizon, shelter
from ..terrain.dem import offset
from ..tiles import tile_bounds
from .encode import iso
from .validate import validate

BUILDINGS_M = 250  # wind shelter, shade and building shadows look no further
SEA_KINDS = ("beach", "cove")
SUBSTRATE = {"sand": "sand", "fine_gravel": "sand", "pebbles": "pebble", "pebblestone": "pebble", "gravel": "pebble",
             "shingle": "pebble", "rock": "rock", "rocks": "rock", "stone": "rock"}


def _box(tid: str, margin: float) -> tuple[float, float, float, float]:
    w, s, e, n = tile_bounds(tid)
    return (w - margin, s - margin, e + margin, n + margin)


def build_spots_tile(tid: str, candidates: list[Candidate], sampler, *, osm_files: dict[str, Path],
                     depth_at: Callable[[float, float], float] = emodnet.depth_at, horizon_radius_m: float = 20_000,
                     cap: int = 400, now: datetime | None = None) -> dict:
    sel = select(candidates, cap)
    pts = [(c.lat, c.lon) for c in sel]
    sea_pts = [(c.lat, c.lon) for c in sel if c.kind in SEA_KINDS]
    with tempfile.TemporaryDirectory() as tmp:
        blds = buildings(clip(osm_files["buildings"], _box(tid, 0.01), Path(tmp) / "b.osm.pbf"), pts, BUILDINGS_M) if pts else []
        rds = roads(clip(osm_files["roads"], _box(tid, 0.05), Path(tmp) / "r.osm.pbf"), pts, coast.INLAND_WALK_MAX_M + 100) if pts else []
        tr = trees(clip(osm_files["trees"], _box(tid, 0.01), Path(tmp) / "t.osm.pbf"), pts, SHADE_RADIUS_M + 500) if pts and "trees" in osm_files else []
        rivs = roads(clip(osm_files["rivers"], _box(tid, 0.06), Path(tmp) / "w.osm.pbf"), sea_pts, 6000, key="waterway") if sea_pts else []
    tree = STRtree([b.poly for b in blds]) if blds else None
    ttree = STRtree(tr) if tr else None
    rtree = STRtree([r.line for r in rds]) if rds else None
    spots = []
    for c in sel:
        if c.kind in TERRACE_KINDS:
            la, lo = street_side(c.lat, c.lon, blds, rds, bld_tree=tree, road_tree=rtree)
            c = replace(c, lat=la, lon=lo)
        ele = float(sampler.height(c.lat, c.lon)[0])
        if c.kind in SEA_KINDS:
            access, walk = coast.access(c.lat, c.lon, rds)
        else:
            access, walk = coast.inland_access(c.lat, c.lon, rds)  # far from roads: kept, timed on foot by the app
        spot = {
            "id": c.id, "kind": c.kind, "name": c.name, "lat": round(c.lat, 6), "lon": round(c.lon, 6), "ele": round(ele),
            "quality": quality(c), "horizon": horizon.with_buildings(horizon.profile(sampler, c.lat, c.lon, ele, horizon_radius_m), c.lat, c.lon, blds, BUILDINGS_M, tree),
            "shelter": shelter.sectors(sampler, blds, c.lat, c.lon, tree=tree), "access": access,
            "shade": shade_cover(c.lat, c.lon, tr, blds, tree_tree=ttree, bld_tree=tree),
        }
        if walk is not None:
            spot["accessWalkMin"] = int(walk)
        if c.kind in SEA_KINDS:
            normal = coast.orientation(c.lat, c.lon, sampler.land)
            p = Point(c.lon, c.lat)
            river_km = min((r.line.distance(p) * 111 for r in rivs), default=99.0)
            sla, slo = offset(c.lat, c.lon, normal, 150.0)
            spot["sea"] = {"normalDeg": round(normal, 1), "exposure": coast.exposure(c.lat, c.lon, sampler.land),
                           "substrate": SUBSTRATE.get(c.tags.get("surface", ""), "unknown"),
                           "riverMouthKm": round(float(river_km), 2), "depthM": float(depth_at(float(sla), float(slo)))}
        spots.append(spot)
    return validate("spots", {"schema": 1, "tile": tid, "builtAt": iso(now or datetime.now(timezone.utc)), "spots": spots})
