"""Parallax: a high cloud seen from a geostationary satellite appears displaced away from the sub-satellite point."""
from __future__ import annotations

import math

import numpy as np

EARTH_R = 6_371_000.0
GEO_R = 42_164_000.0


def viewing_zenith(lat: float, lon: float, sat_lon: float = 0.0) -> float:
    gamma = math.acos(math.cos(math.radians(lat)) * math.cos(math.radians(lon - sat_lon)))
    return math.atan2(math.sin(gamma), math.cos(gamma) - EARTH_R / GEO_R)


def shift(lat: float, lon: float, cloud_top_m: float, sat_lon: float = 0.0) -> tuple[float, float, float]:
    """(dlat, dlon, km) to move an observed cloud to its true position (towards the sub-satellite point)."""
    d = cloud_top_m * math.tan(viewing_zenith(lat, lon, sat_lon))
    # bearing from the pixel to the sub-satellite point (0°N, sat_lon)
    p1, l1, p2, l2 = map(math.radians, (lat, lon, 0.0, sat_lon))
    bearing = math.atan2(math.sin(l2 - l1) * math.cos(p2), math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(l2 - l1))
    dlat = d * math.cos(bearing) / 110_540
    dlon = d * math.sin(bearing) / (111_320 * math.cos(math.radians(lat)))
    return dlat, dlon, d / 1000


def correct(cloudy: np.ndarray, cth_m: np.ndarray, lat: np.ndarray, lon: np.ndarray, sat_lon: float = 0.0) -> np.ndarray:
    """Move each cloudy pixel of a regular lat/lon grid to its parallax-corrected cell (nearest neighbour)."""
    out = np.zeros_like(cloudy, dtype=bool)
    dlat_cell = float(np.abs(lat[1, 0] - lat[0, 0])) or 1.0
    dlon_cell = float(np.abs(lon[0, 1] - lon[0, 0])) or 1.0
    for i, j in zip(*np.nonzero(cloudy)):
        dla, dlo, _ = shift(float(lat[i, j]), float(lon[i, j]), float(cth_m[i, j]), sat_lon)
        ii = int(round(i + dla / dlat_cell * np.sign(lat[1, 0] - lat[0, 0])))
        jj = int(round(j + dlo / dlon_cell * np.sign(lon[0, 1] - lon[0, 0])))
        if 0 <= ii < out.shape[0] and 0 <= jj < out.shape[1]:
            out[ii, jj] = True
    return out
