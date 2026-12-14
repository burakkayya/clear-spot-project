"""ERA5 hourly fields from the public NSF NCAR bucket on AWS (no account; Copernicus licence, attribution required).

Only the Turkey box and daylight hours are read through HTTP range requests (~1 min per month and variable).
"""
from __future__ import annotations

import calendar
import logging

import numpy as np
import xarray as xr

from ..config import TURKEY_BBOX

log = logging.getLogger(__name__)
BASE = "https://nsf-ncar-era5.s3.amazonaws.com/e5.oper.an.sfc"
VARS = {"tcc": ("128_164_tcc", "TCC"), "u10": ("128_165_10u", "VAR_10U"), "v10": ("128_166_10v", "VAR_10V")}
DAY_HOURS_UTC = slice(6, 15)  # 09–17 Istanbul


def url(var: str, year: int, month: int) -> str:
    code, _ = VARS[var]
    last = calendar.monthrange(year, month)[1]
    return f"{BASE}/{year}{month:02d}/e5.oper.an.sfc.{code}.ll025sc.{year}{month:02d}0100_{year}{month:02d}{last}23.nc"


def month_daylight(var: str, year: int, month: int, bbox=TURKEY_BBOX) -> xr.DataArray:
    """(day, hour, latitude, longitude) daylight values for one month over the box."""
    import fsspec

    lon0, lat0, lon1, lat1 = bbox
    with fsspec.open(url(var, year, month), block_size=4 * 2**20) as f:
        ds = xr.open_dataset(f, engine="h5netcdf")
        da = ds[VARS[var][1]].sel(latitude=slice(lat1 + 0.25, lat0 - 0.25), longitude=slice(lon0 - 0.25, lon1 + 0.25))
        da = da.where(da["time"].dt.hour.isin(range(DAY_HOURS_UTC.start, DAY_HOURS_UTC.stop)), drop=True).load()
    return da.sortby("latitude")
