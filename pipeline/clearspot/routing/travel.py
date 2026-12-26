"""Monthly travel tables: 20×20 origins (0.05°) in a tile → up to 1200 spots of the 3×3 neighbourhood."""
from __future__ import annotations

import numpy as np

from ..config import TRAVEL_STEP
from ..tiles import grid_coords, tile_bounds, tile_id
from . import osrm

MAX_DESTS = 1200
UNREACHABLE = 255


def build_travel(tid: str, spots: list[dict], base: str = osrm.DEFAULT_BASE) -> tuple[dict, bytes]:
    # the tile's own places first (terraces rate lower than big parks, yet they are the ones nearby)
    dests = sorted(spots, key=lambda s: (tile_id(s["lat"], s["lon"]) != tid, -s.get("quality", 0), s["id"]))[:MAX_DESTS]
    la, lo = grid_coords(tid, TRAVEL_STEP)
    origins = [(float(a), float(b)) for a in la for b in lo]  # row-major, south → north
    mins = osrm.table(origins, [(s["lat"], s["lon"]) for s in dests], base=base)
    walk = np.array([s.get("accessWalkMin", 0) or 0 for s in dests], float)
    total = np.rint(mins + walk[None, :])
    body = np.where(np.isnan(total) | (total >= UNREACHABLE), UNREACHABLE, total).astype(np.uint8)
    lon0, lat0, _, _ = tile_bounds(tid)
    n = len(la)
    header = {"schema": 1, "tile": tid, "origins": {"lat0": lat0, "lon0": lon0, "d": TRAVEL_STEP, "nLat": n, "nLon": n},
              "dests": [s["id"] for s in dests], "unit": "min", "unreachable": UNREACHABLE}
    return header, body.tobytes()
