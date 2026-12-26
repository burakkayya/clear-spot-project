"""Night-sky brightness tiles: how dark the sky gets at each place on a clear, moonless night."""
from __future__ import annotations

import numpy as np

from ..config import GRID_STEP
from ..tiles import grid_coords, tile_bounds
from .encode import b64
from .validate import validate

MAG0, PER_MAG = 16.0, 40  # skyMag byte = (mag/arcsec² − 16) × 40


def build_light_tile(tid: str, glow, source: str) -> dict:
    lats, lons = grid_coords(tid, GRID_STEP)
    lo, la = np.meshgrid(lons, lats)
    mag = glow.at(la, lo)
    west, south, _, _ = tile_bounds(tid)
    return validate("light", {
        "schema": 1, "tile": tid, "source": source,
        "grid": {"lat0": south, "lon0": west, "dLat": GRID_STEP, "dLon": GRID_STEP, "nLat": len(lats), "nLon": len(lons)},
        "skyMag": b64(np.clip(np.round((mag - MAG0) * PER_MAG), 0, 254), "uint8"),
    })
