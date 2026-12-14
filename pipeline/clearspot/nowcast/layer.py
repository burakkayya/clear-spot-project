"""Live-run hook: FCI cloud mask → parallax + thin cirrus → advection → blend with the model sun probability.

Active only with EUMETSAT credentials. The satellite product is fetched once per live run (shared by all
tiles); any failure leaves the model-only fields untouched (run_live also guards each layer call).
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
from . import advect, blend, cirrus, parallax

log = logging.getLogger(__name__)
_history: dict[str, deque] = {}
_run_cache: dict[pd.Timestamp, object] = {}


def _latest_for_run(key: pd.Timestamp):
    """One FCI download per live run; a failure is cached too so the other tiles don't retry it."""
    if key not in _run_cache:
        _run_cache.clear()
        try:
            _run_cache[key] = eumetsat_fci.latest()
        except Exception as exc:  # LayerDisabled included
            _run_cache[key] = exc
    return _run_cache[key]


def satellite_layer(tid: str, times: pd.DatetimeIndex, fields: dict) -> tuple[dict, list[str]]:
    ds = _latest_for_run(pd.Timestamp(times[0]))
    if isinstance(ds, LayerDisabled):
        return fields, []
    if isinstance(ds, Exception):
        log.warning("FCI unavailable: %s", ds)
        return fields, []
    lat, lon = grid_coords(tid, GRID_STEP)
    cloudy = ds["cloudy"].astype(float)
    if "phase" in ds and "cot" in ds:
        cloudy = cloudy.where(~cirrus.is_thin(ds["phase"], ds["cot"]), 0.0)
    cloud_now = np.clip(to_grid(cloudy, lat, lon).values, 0, 1)
    if "cth" in ds:  # move each cloud to where its shadow-casting column really is
        cth = np.nan_to_num(to_grid(ds["cth"], lat, lon).values, nan=0.0)
        la, lo = np.meshgrid(lat, lon, indexing="ij")
        cloud_now = parallax.correct(cloud_now >= 0.5, cth, la, lo).astype(float)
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
