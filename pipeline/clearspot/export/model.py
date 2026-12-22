"""Model tile (tomorrow blocks + 15-day daily) builder."""
from __future__ import annotations

from datetime import datetime

import numpy as np

from ..config import MODEL_STEP
from ..tiles import tile_bounds
from .encode import b64, check, iso

N = int(round(1 / MODEL_STEP))


def build_model_tile(tid: str, run: datetime, issued_at: datetime, blocks: dict, daily: dict) -> dict:
    lon0, lat0, _, _ = tile_bounds(tid)
    nd = len(daily["dates"])
    ds = (nd, N, N)
    return {
        "schema": 1, "tile": tid, "run": iso(run), "issuedAt": iso(issued_at),
        "grid": {"lat0": lat0, "lon0": lon0, "dLat": MODEL_STEP, "dLon": MODEL_STEP, "nLat": N, "nLon": N},
        "blocks": {"dates": list(blocks["dates"]), "parts": ["morning", "noon", "afternoon"],
                   "sunProb": b64(check("blocks.sunProb", blocks["sunProb"], (len(blocks["dates"]), 3, N, N), np.uint8))},
        "daily": {"dates": list(daily["dates"]),
                  "sunProb": b64(check("sunProb", daily["sunProb"], ds, np.uint8)),
                  "precipProb": b64(check("precipProb", daily["precipProb"], ds, np.uint8)),
                  "tmax": b64(check("tmax", daily["tmax"], ds, np.int8)),
                  "tmin": b64(check("tmin", daily["tmin"], ds, np.int8)),
                  "ensembleSpread": b64(check("ensembleSpread", daily["ensembleSpread"], ds, np.uint8))},
    }
