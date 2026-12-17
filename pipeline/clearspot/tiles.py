"""1°×1° tile ids and grid coordinates."""
from __future__ import annotations

import math
from functools import lru_cache

import numpy as np
from shapely.geometry import Polygon, box

from .config import TILE_OUTLINE_BUFFER, TURKEY_BBOX, TURKEY_OUTLINE


def tile_id(lat: float, lon: float) -> str:
    return f"t{math.floor(lat)}_{math.floor(lon)}"


def parse_tile(tid: str) -> tuple[int, int]:
    lat, lon = tid[1:].split("_")
    return int(lat), int(lon)


def tile_bounds(tid: str) -> tuple[float, float, float, float]:
    """(lon_min, lat_min, lon_max, lat_max)."""
    lat, lon = parse_tile(tid)
    return (float(lon), float(lat), float(lon + 1), float(lat + 1))


@lru_cache(maxsize=1)
def turkey_tiles() -> list[str]:
    area = Polygon(TURKEY_OUTLINE).buffer(TILE_OUTLINE_BUFFER)
    lon0, lat0, lon1, lat1 = TURKEY_BBOX
    out = []
    for lat in range(math.floor(lat0), math.ceil(lat1)):
        for lon in range(math.floor(lon0), math.ceil(lon1)):
            if area.intersects(box(lon, lat, lon + 1, lat + 1)):
                out.append(f"t{lat}_{lon}")
    return out


def grid_coords(tid: str, step: float) -> tuple[np.ndarray, np.ndarray]:
    """Cell-center latitudes (ascending) and longitudes (ascending) of a tile grid."""
    lon0, lat0, _, _ = tile_bounds(tid)
    n = int(round(1.0 / step))
    idx = np.arange(n)
    return lat0 + (idx + 0.5) * step, lon0 + (idx + 0.5) * step
