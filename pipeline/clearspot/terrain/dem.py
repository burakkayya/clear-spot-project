"""Copernicus DEM GLO-30 (AWS open data) download and bilinear sampling.

Attribution: Copernicus DEM © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018,
provided under COPERNICUS by the European Union and ESA.
"""
from __future__ import annotations

import math
from pathlib import Path

import numpy as np
import rasterio

from ..config import RAW_DIR
from ..sources.http import NotFound, get_with_backoff
from ..tiles import parse_tile

BASE = "https://copernicus-dem-30m.s3.amazonaws.com"


def tile_url(lat: int, lon: int) -> str:
    ns, ew = ("N" if lat >= 0 else "S"), ("E" if lon >= 0 else "W")
    name = f"Copernicus_DSM_COG_10_{ns}{abs(lat):02d}_00_{ew}{abs(lon):03d}_00_DEM"
    return f"{BASE}/{name}/{name}.tif"


def ensure_tiles(tids: list[str], neighbors: bool = False) -> list[Path]:
    """Download (once) the DEM tiles for the given 1° tiles; sea-only tiles do not exist and are skipped."""
    wanted = set()
    for tid in tids:
        lat, lon = parse_tile(tid)
        rng = (-1, 0, 1) if neighbors else (0,)
        wanted |= {(lat + a, lon + b) for a in rng for b in rng}
    out = []
    folder = RAW_DIR / "dem"
    folder.mkdir(parents=True, exist_ok=True)
    for lat, lon in sorted(wanted):
        path = folder / f"N{lat:02d}E{lon:03d}.tif"
        missing = folder / f"N{lat:02d}E{lon:03d}.none"
        if not path.exists() and not missing.exists():
            try:
                path.write_bytes(get_with_backoff(tile_url(lat, lon), timeout=600))
            except NotFound:
                missing.touch()
        if path.exists():
            out.append(path)
    return out


class Sampler:
    """Holds DEM rasters in memory; height(lat, lon) is bilinear, 0 outside data (sea)."""

    def __init__(self, paths: list[Path]):
        self.rasters = []
        for p in paths:
            with rasterio.open(p) as src:
                arr = src.read(1).astype("float32")
                nod = src.nodata
                if nod is not None:
                    arr[arr == nod] = 0
                b = src.bounds
                self.rasters.append((b.left, b.bottom, b.right, b.top, arr))

    def height(self, lat, lon) -> np.ndarray:
        lat = np.atleast_1d(np.asarray(lat, float))
        lon = np.atleast_1d(np.asarray(lon, float))
        out = np.zeros(np.broadcast(lat, lon).shape, "float32")
        lat, lon = np.broadcast_arrays(lat, lon)
        for left, bottom, right, top, arr in self.rasters:
            m = (lon >= left) & (lon < right) & (lat > bottom) & (lat <= top)
            if not m.any():
                continue
            ny, nx = arr.shape
            fx = (lon[m] - left) / (right - left) * nx - 0.5
            fy = (top - lat[m]) / (top - bottom) * ny - 0.5
            x0 = np.clip(np.floor(fx).astype(int), 0, nx - 2)
            y0 = np.clip(np.floor(fy).astype(int), 0, ny - 2)
            tx = np.clip(fx - x0, 0, 1)
            ty = np.clip(fy - y0, 0, 1)
            out[m] = (arr[y0, x0] * (1 - tx) * (1 - ty) + arr[y0, x0 + 1] * tx * (1 - ty)
                      + arr[y0 + 1, x0] * (1 - tx) * ty + arr[y0 + 1, x0 + 1] * tx * ty)
        return out

    def land(self, lat, lon) -> np.ndarray:
        return self.height(lat, lon) > 0.5


def offset(lat: float, lon: float, bearing_deg, dist_m):
    b = np.radians(bearing_deg)
    return (lat + np.asarray(dist_m) * np.cos(b) / 110_540,
            lon + np.asarray(dist_m) * np.sin(b) / (111_320 * math.cos(math.radians(lat))))
