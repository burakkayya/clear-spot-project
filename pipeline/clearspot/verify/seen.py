"""What the sky really did, seen by the weather satellite: the live run already fetches a scan every 10 minutes, so nobody has to order
or deliver anything. One picture per half hour is kept and the nightly check compares yesterday's forecasts with it.

Against CM SAF's own direct sunlight (26 Dec 2026, an independent method) these pictures agree on 80 % of the places.
"""
from __future__ import annotations

from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import xarray as xr

from ..config import RAW_DIR
from ..sources import LayerDisabled
from ..sources.eumetsat_fci import LAT, LON

KEEP_DAYS = 9
MIN_LEAD = 60  # minutes: the first hour of a forecast is made from the same pictures, so it is not scored with them


def folder() -> Path:
    return RAW_DIR / "seen"


def keep(when: pd.Timestamp, sun: np.ndarray, root: Path | None = None) -> None:
    """Store the share of sunlight on the ground (0–1, LAT × LON) unless this half hour already has a picture."""
    root = root or folder()
    slot = pd.Timestamp(when).round("30min")
    path = root / f"{slot:%Y%m%dT%H%M}.npz"
    if path.exists() or abs(pd.Timestamp(when) - slot) > pd.Timedelta(minutes=6):
        return
    root.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    with tmp.open("wb") as f:
        np.savez_compressed(f, sun=np.rint(np.clip(sun[::2, ::2], 0, 1) * 100).astype(np.uint8))
    tmp.replace(path)
    oldest = f"{slot - pd.Timedelta(days=KEEP_DAYS):%Y%m%dT%H%M}"
    for old in root.glob("*T*.npz"):
        if old.stem < oldest:
            old.unlink(missing_ok=True)


def files(day: date) -> list[Path]:
    return sorted(folder().glob(f"{day:%Y%m%d}T*.npz"))


def load(day: date) -> xr.DataArray:
    """Share of sunlight (0–1) of one day, (time, latitude, longitude)."""
    found = files(day)
    if not found:
        raise LayerDisabled(f"no satellite pictures kept for {day}")
    return xr.DataArray(np.stack([np.load(f)["sun"] for f in found]).astype(np.float32) / 100.0, dims=("time", "latitude", "longitude"),
                        coords={"time": pd.to_datetime([f.stem for f in found], format="%Y%m%dT%H%M"), "latitude": LAT[::2], "longitude": LON[::2]})
