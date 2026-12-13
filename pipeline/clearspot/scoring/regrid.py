"""Spatial (bilinear) and temporal (linear) interpolation of model fields."""
from __future__ import annotations

import numpy as np
import pandas as pd
import xarray as xr


def to_grid(da: xr.DataArray, lat: np.ndarray, lon: np.ndarray) -> xr.DataArray:
    """Bilinear interpolation onto cell centers; other dims are kept."""
    return da.interp(latitude=np.asarray(lat), longitude=np.asarray(lon), method="linear")


def to_times(da: xr.DataArray, times: pd.DatetimeIndex, clamp: tuple[float, float] | None = None) -> xr.DataArray:
    """Linear interpolation in time using the `valid_time` coordinate of the `step` dim."""
    vt = pd.DatetimeIndex(np.asarray(da["valid_time"].values)).tz_localize(None)
    work = da.drop_vars([c for c in ("time",) if c in da.coords and "time" not in da.dims])
    work = work.assign_coords(step=("step", vt.values)).rename(step="time")
    if "valid_time" in work.coords:
        work = work.drop_vars("valid_time")
    target = pd.DatetimeIndex(times)
    if target.tz is not None:
        target = target.tz_convert("UTC").tz_localize(None)
    out = work.interp(time=target.values, kwargs={"fill_value": "extrapolate"})
    return out.clip(*clamp) if clamp else out
