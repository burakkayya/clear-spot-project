"""Chance of sun from the weather model's own sunlight, cloud water and cloud cover, learned from measured direct sunlight.

Cloud cover alone cannot tell a thin veil from a lid. The model also says how much light reaches the ground (`ssrd`) and how much water
and ice hangs above (`tclw`, `tciw`); small decision trees weigh them. Trained by tools/fit_sun.py on CM SAF SARAH-3 (13 days of
December 2026: train again when other seasons are at hand). The run takes the smaller of this and the cloud cover formula. On days left
out of the training, "85 % or more" a day ahead at 57 airports was sunny in 94 % by CM SAF, and 92 % had no low or full cloud by the
observers (cloud cover alone: 87 and 92 %, said more often).
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
import xarray as xr
from scipy.ndimage import uniform_filter

from ..sun.geometry import solar_position_fast
from .regrid import to_grid, to_times

FIELDS = ["ssrd", "tclw", "tciw"]  # on top of the cloud covers
NAMES = ["lcc", "mcc", "hcc", "tcc", "light", "water", "ice", "lcc_around", "mcc_around", "sun_height"]
FILE = Path(__file__).with_name("sunmodel.npz")
DARK = 40.0  # W/m²: below this a clear sky gives too little light to compare with


def _clear_light(sin_el: np.ndarray) -> np.ndarray:
    """Global light on the ground under a clear sky, W/m²."""
    s = np.clip(sin_el, 0, None)
    return 1361 * 1.1 * s * 0.74 ** (np.clip(1 / np.clip(s, 0.05, None), 1, 12) ** 0.678)


def _light(sfc: xr.Dataset, times: pd.DatetimeIndex) -> xr.DataArray:
    """Share of the clear-sky light that reaches the ground at `times`, on the model grid."""
    vt = pd.DatetimeIndex(sfc["valid_time"].values)
    total = np.nan_to_num(np.asarray(sfc["ssrd"].values, float))  # step 0 has no sum yet
    la, lo = np.meshgrid(sfc.latitude.values, sfc.longitude.values, indexing="ij")
    share, mids = [], []
    for k in range(len(vt) - 1):
        span = vt[k + 1] - vt[k]
        el, _ = solar_position_fast(pd.DatetimeIndex([vt[k] + span * f for f in np.linspace(0, 1, 7)]), la, lo)
        clear = _clear_light(np.sin(np.radians(el))).mean(axis=0)
        got = (total[k + 1] - total[k]) / span.total_seconds()
        share.append(np.where(clear > DARK, got / np.maximum(clear, DARK), np.nan)); mids.append((vt[k] + span / 2).value / 3.6e12)
    share, mids = np.stack(share), np.array(mids)
    filled = share.copy()
    for k in range(len(mids)):  # dusk and dawn borrow the nearest window with daylight
        for other in np.argsort(np.abs(mids - mids[k]), kind="stable"):
            filled[k] = np.where(np.isnan(filled[k]), share[other], filled[k])
    at = np.interp([pd.Timestamp(t).value / 3.6e12 for t in times], mids, np.arange(len(mids)))
    low = np.minimum(at.astype(int), len(mids) - 1); high = np.minimum(low + 1, len(mids) - 1); w = (at - low)[:, None, None]
    return xr.DataArray(np.clip(filled[low] * (1 - w) + filled[high] * w, 0, 1.3), dims=("time", "latitude", "longitude"),
                        coords={"latitude": sfc.latitude.values, "longitude": sfc.longitude.values})


def features(sfc: xr.Dataset, times: pd.DatetimeIndex, lat, lon) -> np.ndarray:
    """(time, lat, lon, NAMES)"""
    times = pd.DatetimeIndex(times)
    times = times.tz_convert("UTC").tz_localize(None) if times.tz is not None else times
    around = {k: sfc[k].copy(data=uniform_filter(np.asarray(sfc[k].values, float), (0, 5, 5), mode="nearest")) for k in ("lcc", "mcc")}
    cover = [to_grid(to_times(a, times, clamp=(0, 1)), lat, lon).values for a in [sfc[k] for k in ("lcc", "mcc", "hcc", "tcc")] + list(around.values())]
    water = [np.log1p(1e3 * to_grid(to_times(sfc[k], times, clamp=(0, None)), lat, lon).values) for k in ("tclw", "tciw")]
    la, lo = np.meshgrid(lat, lon, indexing="ij")
    height = np.sin(np.radians(solar_position_fast(times, la, lo)[0]))
    return np.stack([*cover[:4], to_grid(_light(sfc, times), lat, lon).values, *water, *cover[4:], height], axis=-1).astype(np.float32)


@lru_cache(1)
def _trees() -> dict[str, np.ndarray]:
    with np.load(FILE) as f:
        return {k: f[k] for k in f.files}


def predict(x: np.ndarray, trees: dict | None = None) -> np.ndarray:
    """Chance of sun (0–1) for features (..., NAMES)."""
    t = trees or _trees()
    flat = x.reshape(-1, x.shape[-1])
    row = np.arange(len(flat))
    total = np.full(len(flat), float(t["base"]))
    for feature, limit, left, right, value in zip(t["feature"], t["limit"], t["left"], t["right"], t["value"]):
        node = np.zeros(len(flat), int)
        while True:
            inner = feature[node] >= 0
            if not inner.any():
                break
            go_left = flat[row, np.maximum(feature[node], 0)] <= limit[node]
            node = np.where(inner, np.where(go_left, left[node], right[node]), node)
        total += value[node]
    return (1 / (1 + np.exp(-total))).reshape(x.shape[:-1])


def available(sfc: xr.Dataset) -> bool:
    return set(FIELDS) | {"tcc"} <= set(sfc.data_vars) and sfc.sizes.get("step", 0) >= 2 and FILE.exists()


def sun_chance(sfc: xr.Dataset, times: pd.DatetimeIndex, lat, lon, coarse: float = 0.1) -> np.ndarray:
    """Chance of sun (0–1), (time, lat, lon). Worked out every 0.1° (the model itself has 0.25°) and drawn smoothly in between."""
    lat, lon = np.asarray(lat, float), np.asarray(lon, float)
    if len(lat) < 15:
        return predict(features(sfc, times, lat, lon))
    la, lo = (np.linspace(a.min(), a.max(), int(np.ceil(np.ptp(a) / coarse)) + 1) for a in (lat, lon))
    p = xr.DataArray(predict(features(sfc, times, la, lo)), dims=("time", "latitude", "longitude"), coords={"latitude": la, "longitude": lo})
    return to_grid(p, lat, lon).values
