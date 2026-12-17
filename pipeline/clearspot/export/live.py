"""Live tile (10-minute nowcast) builder."""
from __future__ import annotations

from datetime import datetime

import numpy as np

from ..config import GRID_STEP, NOWCAST_STEPS, STEP_MINUTES
from ..tiles import tile_bounds
from .encode import b64, check, iso

N = int(round(1 / GRID_STEP))
HN = 10


def build_live_tile(tid: str, issued_at: datetime, valid_from: datetime, fields: dict[str, np.ndarray],
                    hourly: dict[str, np.ndarray], sources: list[str]) -> dict:
    lon0, lat0, _, _ = tile_bounds(tid)
    s3 = (NOWCAST_STEPS, N, N)
    out_fields = {
        "sunProb": b64(check("sunProb", fields["sunProb"], s3, np.uint8)),
        "precipRate": b64(check("precipRate", fields["precipRate"], s3, np.uint8)),
        "precipType": b64(check("precipType", fields["precipType"], s3, np.uint8)),
        "fogTopM": b64(check("fogTopM", fields["fogTopM"], (N, N), np.uint16)),
    }
    if fields.get("clearProb") is not None:
        out_fields["clearProb"] = b64(check("clearProb", fields["clearProb"], s3, np.uint8))
    if fields.get("sunProbAboveFog") is not None:
        out_fields["sunProbAboveFog"] = b64(check("sunProbAboveFog", fields["sunProbAboveFog"], s3, np.uint8))
    if fields.get("roadIce") is not None:
        out_fields["roadIce"] = b64(check("roadIce", fields["roadIce"], (N, N), np.uint8))
    if fields.get("cloudTopM") is not None:
        out_fields["cloudTopM"] = b64(check("cloudTopM", fields["cloudTopM"], (N, N), np.uint16))
    hs = (6, HN, HN)
    return {
        "schema": 1, "tile": tid, "issuedAt": iso(issued_at), "validFrom": iso(valid_from),
        "stepMinutes": STEP_MINUTES, "steps": NOWCAST_STEPS,
        "grid": {"lat0": lat0, "lon0": lon0, "dLat": GRID_STEP, "dLon": GRID_STEP, "nLat": N, "nLon": N},
        "fields": out_fields,
        "hourly": {"hours": 6, "gridStep": 0.1, "nLat": HN, "nLon": HN,
                   "t2m": b64(check("t2m", hourly["t2m"], hs, np.int8)),
                   "wind10": b64(check("wind10", hourly["wind10"], hs, np.uint8)),
                   "windDir": b64(check("windDir", hourly["windDir"], hs, np.uint8))},
        "sources": list(sources),
    }
