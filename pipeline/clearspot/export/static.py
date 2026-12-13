"""Static spot tiles: candidates + horizon + wind shelter + access + sea attributes."""
from __future__ import annotations

import math
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

from shapely.geometry import Point
from shapely.strtree import STRtree

from ..candidates import coast
from ..candidates.osm_extract import Candidate, buildings, clip, roads
from ..candidates.rank import quality, select
from ..sources import emodnet
from ..terrain import horizon, shelter
from ..terrain.dem import offset
from ..tiles import tile_bounds
from .encode import iso
from .validate import validate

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
        blds = buildings(clip(osm_files["buildings"], _box(tid, 0.01), Path(tmp) / "b.osm.pbf"), pts, 250) if pts else []
        rds = roads(clip(osm_files["roads"], _box(tid, 0.03), Path(tmp) / "r.osm.pbf"), pts, 1600) if pts else []
        rivs = roads(clip(osm_files["rivers"], _box(tid, 0.06), Path(tmp) / "w.osm.pbf"), sea_pts, 6000, key="waterway") if sea_pts else []
    tree = STRtree([b.poly for b in blds]) if blds else None
    spots = []
    for c in sel:
        ele = float(sampler.height(c.lat, c.lon)[0])
        access, walk = coast.access(c.lat, c.lon, rds)
        if c.kind not in SEA_KINDS and access == "boat":
            access, walk = "walk", 30
        spot = {
            "id": c.id, "kind": c.kind, "name": c.name, "lat": round(c.lat, 6), "lon": round(c.lon, 6), "ele": round(ele),
            "quality": quality(c), "horizon": horizon.profile(sampler, c.lat, c.lon, ele, horizon_radius_m),
            "shelter": shelter.sectors(sampler, blds, c.lat, c.lon, tree=tree), "access": access,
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
