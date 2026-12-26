"""Night lights seen from space: VIIRS annual average (EOG VNL V2, repackaged by OpenGeoHub on Zenodo, CC BY 4.0, no account)."""
from __future__ import annotations

from pathlib import Path

import numpy as np

from ..config import RAW_DIR
from .http import get_with_backoff

YEAR = 2024
URL = ("https://zenodo.org/records/17294744/files/"
       f"nightlights.average_viirs.v21_m_500m_s_{YEAR}0101_{YEAR}1231_go_epsg4326_v20250904.tif?download=1")


def ensure() -> Path:
    path = RAW_DIR / "viirs" / f"viirs-{YEAR}.tif"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(get_with_backoff(URL, timeout=600))
    return path


def radiance(path: Path, bounds: tuple[float, float, float, float]):
    """Upward radiance (nW/cm²/sr) inside (lon_min, lat_min, lon_max, lat_max), with its transform and CRS.

    The record mentions a ×10 scale, but this file holds plain nW/cm²/sr: its values match the ones Yerli et al. 2021
    (arXiv:2103.10456, table 4) read at nine Turkish observatories.
    """
    import rasterio
    from rasterio.windows import from_bounds

    with rasterio.open(path) as src:
        win = from_bounds(*bounds, src.transform).round_offsets().round_lengths()
        return np.clip(src.read(1, window=win), 0, None).astype("float32"), src.window_transform(win), src.crs
