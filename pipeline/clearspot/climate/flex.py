"""Flexibility: how often at least one good cove exists nearby, whatever the wind does."""
from __future__ import annotations

import numpy as np

CALM_AT_COVE = 4.0  # m/s of wind reaching the cove (speed × exposure towards the wind)


def cove_calm(speed: np.ndarray, dir_from_deg: np.ndarray, exposure8: list[int]) -> np.ndarray:
    sector = (np.rint((np.asarray(dir_from_deg) % 360) / 45).astype(int)) % 8
    reach = np.asarray(speed) * np.asarray(exposure8, float)[sector] / 100.0
    return reach < CALM_AT_COVE


def flexibility(ok: np.ndarray, xy_km: np.ndarray, radius_km: float = 25.0) -> np.ndarray:
    """ok: (days, spots) bool. For each spot: share of days with at least one OK spot within radius."""
    ok = np.asarray(ok, bool)
    xy = np.asarray(xy_km, float)
    d = np.hypot(xy[:, None, 0] - xy[None, :, 0], xy[:, None, 1] - xy[None, :, 1])
    near = d <= radius_km                        # (spots, spots)
    any_ok = (ok[:, None, :] & near[None, :, :]).any(axis=2)  # (days, spots)
    return np.round(any_ok.mean(axis=0), 3)
