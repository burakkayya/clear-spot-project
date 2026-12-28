"""Live-run hook: real FCI scans → shade on the ground → moved ahead in time → blended with the model.

Active only with EUMETSAT credentials. The scans are fetched once per live run (shared by all tiles); any failure leaves the
model-only fields untouched (run_live also guards each layer call).
"""
from __future__ import annotations

import logging

import numpy as np
import pandas as pd
from scipy import ndimage

from ..config import GRID_STEP
from ..sources import LayerDisabled, eumetsat_fci
from ..sources.eumetsat_fci import LAT, LON, STEP
from ..sun.geometry import solar_position_fast
from ..tiles import grid_coords
from ..verify import seen
from . import advect, blend, shade

log = logging.getLogger(__name__)
WINDOW_DEG = 2.0       # motion is read from this much around each place
MAX_CELLS = 14.0       # ~180 km/h; anything faster is a mismatch, not wind
FRAME_MIN = 10.0
_runs: dict[pd.Timestamp, object] = {}


class Scans:
    """The scans of one live run and the shade they throw at each lead time over all of Turkey (made when first asked for)."""

    def __init__(self, frames):
        self.frames, self._ahead, self._motion = frames, {}, None
        self._place = shade.true_place(frames[-1])
        self._overhead = shade.overhead(frames[-1], self._place)

    @property
    def newest(self):
        return self.frames[-1]

    def ahead(self, kind: str, when: pd.Timestamp) -> np.ndarray:
        """0–1 per cell of LAT × LON at `when`: shade ("sun"), shade seen from above the fog ("above") or cloud overhead ("night")."""
        if (kind, when) not in self._ahead:
            f = self.newest
            now = self._overhead if kind == "night" else shade.shade(f, when, kind == "above", self._place)
            frames = max((when - f.time) / pd.Timedelta(minutes=FRAME_MIN), 0.0)
            self._ahead[kind, when] = advect.ahead(now, *self.motion(), frames).astype(np.float32)
        return self._ahead[kind, when]

    def motion(self) -> tuple[np.ndarray, np.ndarray]:
        """Cloud motion in cells per frame, read in overlapping 4° windows every degree and blended in between."""
        if self._motion is None:
            step, half = int(1 / STEP), int(WINDOW_DEG / STEP)
            rows, cols = np.arange(step // 2, LAT.size, step), np.arange(step // 2, LON.size, step)
            v = np.array([[self._vector(slice(max(r - half, 0), r + half), slice(max(c - half, 0), c + half)) for c in cols] for r in rows])
            known = np.isfinite(v[..., 0])
            if not known.any():
                v[:] = 0.0
            elif not known.all():  # nothing to follow there: take the nearest place that has clouds
                near = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True)
                v = v[tuple(near)]
            v = np.stack([ndimage.gaussian_filter(ndimage.median_filter(v[..., k], 3, mode="nearest"), 0.7, mode="nearest") for k in (0, 1)])
            at = np.meshgrid((np.arange(LAT.size) - rows[0]) / step, (np.arange(LON.size) - cols[0]) / step, indexing="ij")
            self._motion = tuple(ndimage.map_coordinates(k, at, order=1, mode="nearest") for k in v)
        return self._motion

    def _vector(self, r: slice, c: slice) -> tuple[float, float]:
        steps = []
        for a, b in zip(self.frames, self.frames[1:]):
            x, y = (np.nan_to_num(f.opacity[r, c], nan=0.5) for f in (a, b))
            if x.std() < 0.05 or y.std() < 0.05:  # all clear or all grey
                continue
            v = np.array(advect.phase_correlation(x, y)) / max((b.time - a.time) / pd.Timedelta(minutes=FRAME_MIN), 1.0)
            if np.hypot(*v) <= MAX_CELLS:
                steps.append(v)
        return tuple(np.median(steps, axis=0)) if steps else (np.nan, np.nan)


def _scans(key: pd.Timestamp):
    """One fetch per live run; a failure is kept too so the other tiles don't retry it."""
    if key not in _runs:
        _runs.clear()
        try:
            _runs[key] = scans = Scans(eumetsat_fci.frames())
            _keep(scans.newest, scans._place)
        except Exception as exc:  # LayerDisabled included
            _runs[key] = exc
            if not isinstance(exc, LayerDisabled):
                log.warning("FCI unavailable: %s", exc)
    return _runs[key]


def _keep(f, place) -> None:
    """Leave a picture of the sunlight on the ground for tonight's check of the forecasts."""
    el, _ = solar_position_fast(pd.DatetimeIndex([f.time]), np.array([39.0]), np.array([35.0]))
    if el[0, 0] <= 3 or np.isnan(f.opacity).mean() > 0.3:
        return
    try:
        seen.keep(f.time, 1.0 - shade.shade(f, f.time, place=place))
    except Exception as exc:  # a bonus; never costs the forecast
        log.warning("could not keep the sunlight picture: %s", exc)


def satellite_layer(tid: str, times: pd.DatetimeIndex, fields: dict) -> tuple[dict, list[str]]:
    scans = _scans(pd.Timestamp(times[0]))
    if isinstance(scans, Exception):
        return fields, []
    lat, lon = grid_coords(tid, GRID_STEP)
    here = np.ix_(np.rint((LAT[0] - np.asarray(lat)) / STEP).astype(int), np.rint((np.asarray(lon) - LON[0]) / STEP).astype(int))
    if np.isnan(scans.newest.opacity[here]).mean() > 0.3:
        return fields, []
    el, _ = solar_position_fast(times, np.array([np.mean(lat)]), np.array([np.mean(lon)]))
    fields = dict(fields)
    for name, kind in (("sunProb", "sun"), ("sunProbAboveFog", "above"), ("clearProb", "night")):
        if name not in fields:
            continue
        model = fields[name].astype(float)
        out = model.copy()
        for k, when in enumerate(times):
            lead = (when - scans.newest.time) / pd.Timedelta(minutes=1)
            w = blend.weights(max(lead, 0.0))
            if w <= 0 or (kind != "night" and el[k, 0] <= 0):
                continue
            sky = 1.0 - scans.ahead(kind, when)[here]
            if kind != "night":
                sky = sky * np.clip((el[k, 0] - 1.0) / 3.0, 0.0, 1.0)  # a sun on the horizon warms nobody
            out[k] = w * sky * 100 + (1 - w) * model[k]
        keep = fields[name] == 255 if kind != "night" else np.zeros_like(model, bool)
        fields[name] = np.where(keep, 255, np.clip(np.rint(out), 0, 100)).astype(np.uint8)
    return fields, ["fci-nowcast"]
