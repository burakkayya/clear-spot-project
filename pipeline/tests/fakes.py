"""Synthetic ECMWF-like datasets for offline tests."""
from datetime import datetime, timedelta

import numpy as np
import pandas as pd
import xarray as xr

from clearspot.scoring.sunmodel import _clear_light
from clearspot.sun.geometry import solar_position_fast

LAT = np.arange(35.5, 42.75, 0.25)
LON = np.arange(25.25, 45.25, 0.25)


class FakeSource:
    """Mimics clearspot.sources.ecmwf.fetch with smooth synthetic fields."""

    def __init__(self, clear: bool = True, low_only: bool = False, t2m_k: float = 278.15):
        self.clear = clear
        self.low_only = low_only  # fog/stratus: only low cloud
        self.t2m_k = t2m_k
        self.calls = []

    def __call__(self, run: datetime, steps, params, *, model="ifs", stream="oper", levels=None, **_):
        self.calls.append((stream, tuple(steps), tuple(params)))
        vt = pd.DatetimeIndex([run.replace(tzinfo=None) + timedelta(hours=s) for s in steps])
        shape = (len(steps), len(LAT), len(LON))
        coords = {"step": list(steps), "latitude": LAT, "longitude": LON, "valid_time": ("step", vt)}
        dims = ("step", "latitude", "longitude")
        data = {}
        for p in params:
            if p in ("t", "gh"):
                continue
            if p in ("tcc", "lcc", "mcc", "hcc"):
                v = np.zeros(shape) if self.clear or (self.low_only and p in ("mcc", "hcc")) else np.ones(shape)
            elif p in ("2t", "mx2t6", "mn2t6"):
                v = np.full(shape, self.t2m_k)
            elif p == "10u":
                v = np.full(shape, 3.0)
            elif p == "10v":
                v = np.full(shape, 0.0)
            elif p == "tp":
                v = np.cumsum(np.full(shape, 0.0005), axis=0)
            elif p == "ssrd":  # the light that fits the clouds above
                la, lo = np.meshgrid(LAT, LON, indexing="ij")
                light = [_clear_light(np.sin(np.radians(solar_position_fast(pd.date_range(a, b, periods=7), la, lo)[0]))).mean(0) * (b - a).total_seconds()
                         for a, b in zip(vt, vt[1:])]
                v = np.cumsum([np.zeros(la.shape), *light], axis=0) * (0.97 if self.clear else 0.15)
            elif p == "ptype":
                v = np.ones(shape)
            elif p == "z":
                v = np.full(shape, 900 * 9.80665)
            elif p == "tpg1":
                v = np.full(shape, 30.0)
            elif p == "swh":
                v = np.full(shape, 1.0)
            elif p == "mwd":
                v = np.full(shape, 180.0)
            elif p in ("mwp", "pp1d"):
                v = np.full(shape, 6.0)
            else:
                v = np.zeros(shape)
            if stream == "enfo" and p in ("tcc", "2t", "mx2t6", "mn2t6"):
                members = np.stack([v] * 4)
                data[p] = (("number",) + dims, members)
            else:
                data[p] = (dims, v)
        ds = xr.Dataset(data, coords=coords if "number" not in str(data) else coords)
        if any(p in ("t", "gh") for p in params):
            lev = [1000, 925, 850, 700]
            t = np.stack([np.full(shape, k) for k in (272.0, 277.0, 274.0, 265.0)], axis=1)
            gh = np.stack([np.full(shape, k) for k in (110.0, 800.0, 1480.0, 3050.0)], axis=1)
            ds = ds.assign({"t": (("step", "level", "latitude", "longitude"), t),
                            "gh": (("step", "level", "latitude", "longitude"), gh)}).assign_coords(level=lev)
        if stream == "enfo":
            ds = ds.assign_coords(number=np.arange(4))
        return ds
