"""EMODnet Bathymetry (CC BY 4.0) depth lookup via WCS, cached per 0.05° cell."""
from __future__ import annotations

import io
import logging
from functools import lru_cache

import numpy as np

from .http import get_with_backoff

log = logging.getLogger(__name__)
WCS = "https://ows.emodnet-bathymetry.eu/wcs"
DEFAULT_DEPTH_M = 5.0


@lru_cache(maxsize=4096)
def _cell(lat_c: float, lon_c: float):
    import rasterio

    url = (f"{WCS}?service=WCS&version=2.0.1&request=GetCoverage&coverageId=emodnet__mean&format=image/tiff"
           f"&subset=Lat({lat_c:.3f},{lat_c + 0.05:.3f})&subset=Long({lon_c:.3f},{lon_c + 0.05:.3f})")
    with rasterio.MemoryFile(io.BytesIO(get_with_backoff(url, timeout=60))) as mem, mem.open() as src:
        return src.read(1).astype(float), src.bounds


def depth_at(lat: float, lon: float) -> float:
    """Positive depth in metres (EMODnet stores negative elevation); default when unavailable."""
    try:
        arr, b = _cell(np.floor(lat / 0.05) * 0.05, np.floor(lon / 0.05) * 0.05)
        ny, nx = arr.shape
        y = int(np.clip((b.top - lat) / (b.top - b.bottom) * ny, 0, ny - 1))
        x = int(np.clip((lon - b.left) / (b.right - b.left) * nx, 0, nx - 1))
        v = arr[y, x]
        return float(round(max(0.5, -v), 1)) if np.isfinite(v) and v < 0 else DEFAULT_DEPTH_M
    except Exception as exc:
        log.debug("EMODnet unavailable: %s", exc)
        return DEFAULT_DEPTH_M
