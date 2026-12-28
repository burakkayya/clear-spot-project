"""Parallax: a high cloud seen from a geostationary satellite appears displaced away from the sub-satellite point."""
from __future__ import annotations

import numpy as np

EARTH_R = 6_371_000.0
GEO_R = 42_164_000.0


def viewing_zenith(lat, lon, sat_lon: float = 0.0):
    gamma = np.arccos(np.cos(np.radians(lat)) * np.cos(np.radians(np.asarray(lon) - sat_lon)))
    return np.arctan2(np.sin(gamma), np.cos(gamma) - EARTH_R / GEO_R)


def shift(lat, lon, cloud_top_m, sat_lon: float = 0.0):
    """(dlat, dlon, km) to move an observed cloud to its true position (towards the sub-satellite point)."""
    d = np.asarray(cloud_top_m) * np.tan(viewing_zenith(lat, lon, sat_lon))
    p1, l1, l2 = np.radians(lat), np.radians(lon), np.radians(sat_lon)
    bearing = np.arctan2(np.sin(l2 - l1), -np.sin(p1) * np.cos(l2 - l1))  # from the pixel to (0°N, sat_lon)
    return d * np.cos(bearing) / 110_540, d * np.sin(bearing) / (111_320 * np.cos(p1)), d / 1000
