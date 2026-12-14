"""Live-run hook: FCI cloud mask → parallax + thin cirrus → advection → blend with the model sun probability.

Active only with EUMETSAT credentials. Any failure leaves the model-only fields untouched.
"""
from __future__ import annotations

import logging
from collections import deque

import numpy as np
import pandas as pd

from ..config import GRID_STEP
from ..scoring.regrid import to_grid
from ..sources import LayerDisabled, eumetsat_fci
from ..tiles import grid_coords
from . import advect, blend, cirrus

log = logging.getLogger(__name__)
_history: dict[str, deque] = {}


def satellite_layer(tid: str, times: pd.DatetimeIndex, fields: dict) -> tuple[dict, list[str]]:
    try:
        ds = eumetsat_fci.latest()
    except LayerDisabled:
        return fields, []
    except Exception as exc:
        log.warning("FCI unavailable: %s", exc)
        return fields, []
    lat, lon = grid_coords(tid, GRID_STEP)
    cloudy = ds["cloudy"].astype(float)
    if "phase" in ds and "cot" in ds:
        cloudy = cloudy.where(~cirrus.is_thin(ds["phase"], ds["cot"]), 0.0)
    cloud_now = np.clip(to_grid(cloudy, lat, lon).values, 0, 1)
    hist = _history.setdefault(tid, deque(maxlen=3))
    hist.append(cloud_now)
    if len(hist) < 2:
        return fields, ["fci"]
    ens = advect.forecast(np.stack(hist), steps=len(times), members=10)
    sun_now = (1.0 - ens.mean(axis=0)) * 100  # (steps, y, x)
    model = fields["sunProb"].astype(float)
    night = fields["sunProb"] == 255
    blended = np.stack([blend.combine(sun_now[k], model[k], k * 15) for k in range(len(times))])
    fields = dict(fields)
    fields["sunProb"] = np.where(night, 255, np.clip(np.rint(blended), 0, 100)).astype(np.uint8)
    return fields, ["fci-nowcast"]
