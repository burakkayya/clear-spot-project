"""What the sky really did: CM SAF SARAH-3 direct sunlight (DNI) every 30 minutes, two days late. Free registration.

There is no hourly sunshine-duration product (only daily and monthly sums), so sunshine is read from the light itself: above
120 W/m² the sun counts as shining (WMO), the same line our forecast is drawn at. Files come from an order at wui.cmsaf.eu.
"""
from __future__ import annotations

import os
from datetime import date
from pathlib import Path

import xarray as xr

from ..config import RAW_DIR, Settings
from ..sources import LayerDisabled


def folder() -> Path:
    return Path(os.environ.get("CMSAF_DIR", RAW_DIR / "sarah"))


def files(day: date) -> list[Path]:
    return sorted(folder().glob(f"**/DNIin{day:%Y%m%d}*.nc"))


def load_dni(day: date, settings: Settings | None = None) -> xr.DataArray:
    """Direct sunlight (W/m²) of one day, (time, latitude, longitude), from the files delivered to RAW_DIR/sarah."""
    settings = settings or Settings.from_env()
    if not settings.has_cmsaf:
        raise LayerDisabled("CM SAF account missing (CMSAF_USER/CMSAF_PASS); verification stays 'pending'")
    found = files(day)
    if not found:
        raise LayerDisabled(f"no SARAH-3 DNI files for {day} in {folder()}")
    parts = []
    for f in found:
        with xr.open_dataset(f) as ds:
            parts.append(ds["DNI"].load())
    da = xr.concat(parts, "time").sortby("time") if len(parts) > 1 else parts[0]
    return da.rename({k: v for k, v in (("lat", "latitude"), ("lon", "longitude")) if k in da.dims})
