"""Built-up share around a place: a light-pollution proxy for night mode (no paid night-light data needed)."""
from __future__ import annotations

import math

RADIUS_M = 1000.0
DENSE_COVER = 0.25  # building footprint share of a dense town centre → 100


def urban_share(lat: float, lon: float, buildings, tree=None, radius_m: float = RADIUS_M) -> int:
    """0–100: building footprint within `radius_m` relative to a dense town centre."""
    if not buildings:
        return 0
    kx = 111_320.0 * math.cos(math.radians(lat))
    ky = 110_540.0
    if tree is not None:
        from shapely.geometry import box

        dl, dn = radius_m / ky, radius_m / kx
        idx = tree.query(box(lon - dn, lat - dl, lon + dn, lat + dl))
        cand = [buildings[int(i)] for i in idx]
    else:
        cand = buildings
    area = 0.0
    for b in cand:
        c = b.poly.centroid
        if math.hypot((c.x - lon) * kx, (c.y - lat) * ky) <= radius_m:
            area += b.poly.area * kx * ky
    share = area / (math.pi * radius_m ** 2)
    return int(round(min(1.0, share / DENSE_COVER) * 100))
