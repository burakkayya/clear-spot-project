"""MTG FCI Level-2 cloud products (EUMETSAT Data Store, "Core" data, CC BY 4.0). Gated on EUMETSAT_KEY/SECRET.

Collections and variable names follow the FCI L2 product user guides; they are mapped through NAMES so a
format surprise fails loudly in `read` instead of producing silent nonsense. Validate against real files
once the account exists (docs/KALAN-ISLER.md).
"""
from __future__ import annotations

import os
from pathlib import Path

import numpy as np
import xarray as xr

from ..config import RAW_DIR, TURKEY_BBOX, Settings
from . import LayerDisabled

COLLECTIONS = {"CLM": "EO:EUM:DAT:0678", "CTTH": "EO:EUM:DAT:0682", "OCA": "EO:EUM:DAT:0684"}
NAMES = {"cloudy": ("cloud_state", "cloud_mask"), "cth": ("cloud_top_height", "cth"),
         "cot": ("cloud_optical_thickness", "cot"), "phase": ("cloud_phase", "phase")}
CLOUDY_STATES = (2, 3)  # 2 = cloud (probably), 3 = cloud (confident); 0/1 = no data / clear


def read(path: Path | str) -> xr.Dataset:
    src = xr.open_dataset(path)
    out = {}
    for std, candidates in NAMES.items():
        name = next((c for c in candidates if c in src.data_vars), None)
        if name is not None:
            out[std] = src[name]
    if "cloudy" not in out:
        raise ValueError(f"unexpected FCI file structure: {list(src.data_vars)}")
    out["cloudy"] = out["cloudy"].isin(CLOUDY_STATES)
    return xr.Dataset(out)


def latest(settings: Settings | None = None, products=("CLM", "CTTH", "OCA"), bbox=TURKEY_BBOX) -> xr.Dataset:
    settings = settings or Settings.from_env()
    if not settings.has_eumetsat:
        raise LayerDisabled("EUMETSAT credentials missing (EUMETSAT_KEY/EUMETSAT_SECRET)")
    import eumdac

    token = eumdac.AccessToken((os.environ["EUMETSAT_KEY"], os.environ["EUMETSAT_SECRET"]))
    store = eumdac.DataStore(token)
    folder = RAW_DIR / "fci"
    folder.mkdir(parents=True, exist_ok=True)
    parts = []
    for prod in products:
        coll = store.get_collection(COLLECTIONS[prod])
        newest = next(iter(coll.search()))
        with newest.open() as fsrc:
            path = folder / Path(fsrc.name).name
            path.write_bytes(fsrc.read())
        parts.append(read(path))
    ds = xr.merge(parts, compat="override")
    lon0, lat0, lon1, lat1 = bbox
    return ds.where((ds["latitude"] >= lat0) & (ds["latitude"] <= lat1) & (ds["longitude"] >= lon0) & (ds["longitude"] <= lon1), drop=True)
