"""Match archived forecasts with what the sky did at the nearest half hour: measured direct sunlight (sunny = at least 120 W/m²) or satellite pictures."""
from __future__ import annotations

import numpy as np
import pandas as pd
import xarray as xr

from ..config import GRID_STEP
from ..sun.clearsky import SUNNY_DNI
from ..tiles import tile_bounds
from .metrics import HORIZONS, score

MAX_APART = pd.Timedelta(minutes=16)


def compare(df: pd.DataFrame, dni: xr.DataArray, sunny: float = SUNNY_DNI, min_lead: int = 0) -> tuple[dict, dict]:
    df = df[df["lead_min"] >= min_lead].reset_index(drop=True) if len(df) else df
    if df.empty:
        return {}, {}
    valid = pd.to_datetime(df["issued"]).dt.tz_localize(None) + pd.to_timedelta(df["lead_min"], unit="m")
    lat = np.empty(len(df)); lon = np.empty(len(df))
    for tile, idx in df.groupby("tile").groups.items():
        w, s, _, _ = tile_bounds(tile)
        lat[idx] = s + (df.loc[idx, "i"].to_numpy() + 0.5) * GRID_STEP
        lon[idx] = w + (df.loc[idx, "j"].to_numpy() + 0.5) * GRID_STEP
    when = valid.to_numpy()
    slot = np.asarray(dni.indexes["time"].get_indexer(valid, method="nearest"))
    light = dni.isel(time=xr.DataArray(slot, dims="p")).sel(latitude=xr.DataArray(lat, dims="p"), longitude=xr.DataArray(lon, dims="p"), method="nearest").to_numpy()
    known = np.isfinite(light) & (np.abs(dni["time"].to_numpy()[slot] - when) <= MAX_APART.to_timedelta64())  # a forecast past midnight UTC has no pair here
    obs = light >= sunny
    prob = df["prob"].to_numpy() / 100.0
    day = (prob <= 1.0) & known  # 255 = night, not verified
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
