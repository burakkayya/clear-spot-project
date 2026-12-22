"""Nowcast first, model later: weight 1 at 0 min → 0.5 at 90 min → 0 at 300 min (overridable per region)."""
from __future__ import annotations

import numpy as np

KNOTS = ((0.0, 1.0), (90.0, 0.5), (300.0, 0.0))


def weights(lead_min: float, knots=KNOTS) -> float:
    xs, ys = zip(*knots)
    return float(np.interp(lead_min, xs, ys))


def combine(nowcast_prob: np.ndarray, model_prob: np.ndarray, lead_min: float) -> np.ndarray:
    w = weights(lead_min)
    return w * np.asarray(nowcast_prob, float) + (1 - w) * np.asarray(model_prob, float)
