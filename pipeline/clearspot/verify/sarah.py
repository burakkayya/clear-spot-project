"""CM SAF SARAH-3 hourly sunshine duration (SDU). Free registration; ordered data arrives by FTP (~2 days late)."""
from __future__ import annotations

import os
from datetime import date
from pathlib import Path

import xarray as xr

from ..config import RAW_DIR, Settings
from ..sources import LayerDisabled


def load_sdu(day: date, settings: Settings | None = None) -> xr.DataArray:
    """Minutes of sunshine per hour on the SARAH grid for one day (reads files delivered to RAW_DIR/sarah)."""
    settings = settings or Settings.from_env()
    if not settings.has_cmsaf:
        raise LayerDisabled("CM SAF account missing (CMSAF_USER/CMSAF_PASS); verification stays 'pending'")
    folder = Path(os.environ.get("CMSAF_DIR", RAW_DIR / "sarah"))
    files = sorted(folder.glob(f"SDUhm{day:%Y%m%d}*.nc"))
    if not files:
        raise LayerDisabled(f"no SARAH-3 SDU files for {day} in {folder}")
    ds = xr.open_mfdataset([str(f) for f in files], combine="by_coords")
    return ds["SDU"].rename({"lat": "latitude", "lon": "longitude"}) if "lat" in ds.dims else ds["SDU"]
