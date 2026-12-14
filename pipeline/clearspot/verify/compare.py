"""Match archived forecasts with SARAH-3 sunshine duration: observed sunny = ≥ 30 sunny minutes in the hour."""
from __future__ import annotations

import numpy as np
import pandas as pd
import xarray as xr

from ..config import GRID_STEP
from ..tiles import tile_bounds
from .metrics import HORIZONS, score

SUNNY_MIN_PER_HOUR = 30


def compare(df: pd.DataFrame, sdu: xr.DataArray) -> tuple[dict, dict]:
    if df.empty:
        return {}, {}
    valid = pd.to_datetime(df["issued"]).dt.tz_localize(None) + pd.to_timedelta(df["lead_min"], unit="m")
    lat = np.empty(len(df)); lon = np.empty(len(df))
    for tile, idx in df.groupby("tile").groups.items():
        w, s, _, _ = tile_bounds(tile)
        lat[idx] = s + (df.loc[idx, "i"].to_numpy() + 0.5) * GRID_STEP
        lon[idx] = w + (df.loc[idx, "j"].to_numpy() + 0.5) * GRID_STEP
    obs = sdu.sel(time=xr.DataArray(valid.dt.floor("h").to_numpy(), dims="p"), latitude=xr.DataArray(lat, dims="p"),
                  longitude=xr.DataArray(lon, dims="p"), method="nearest").to_numpy() >= SUNNY_MIN_PER_HOUR
    prob = df["prob"].to_numpy() / 100.0
    day = prob <= 1.0  # 255 = night, not verified
    by_h = {}
    for name, (a, b) in HORIZONS.items():
        m = day & (df["lead_min"].to_numpy() >= a) & (df["lead_min"].to_numpy() < b)
        if m.any():
            by_h[name] = score(prob[m], obs[m])
    by_t = {}
    for tile in df["tile"].unique():
        m = day & (df["tile"].to_numpy() == tile)
        if m.any():
            sc = score(prob[m], obs[m])
            by_t[tile] = {"week": {"hitRate": sc["hitRate"], "n": sc["n"]}}
    return by_h, by_t
