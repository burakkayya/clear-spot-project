"""Winter inversion: height of the fog / low-cloud top above sea level."""
from __future__ import annotations

import numpy as np

MIN_STEP_C = 0.5   # temperature rise between levels that counts as inversion
MIN_LCC = 0.5      # low cloud needed for a fog sea


def fog_top_m(t_levels: dict[int, np.ndarray], z_levels_m: dict[int, np.ndarray], lcc, surface_ele_m,
              t2m=None) -> np.ndarray:
    """uint16 fog top (m a.s.l.), 0 when no inversion or too little low cloud.

    Profile = surface (t2m at surface_ele_m) + pressure levels above ground, bottom-up.
    The top is the highest level of the first contiguous warming layer from the ground.
    """
    surface = np.asarray(surface_ele_m, float)
    lcc = np.asarray(lcc, float)
    levels = sorted(t_levels, reverse=True)  # 1000 → 700 hPa = bottom → top
    base_t = np.asarray(t2m, float) if t2m is not None else np.asarray(t_levels[levels[0]], float)
    prev_t = base_t.copy()
    top = np.zeros(surface.shape, float)
    rising = np.ones(surface.shape, bool)       # still inside the first warming layer
    started = np.zeros(surface.shape, bool)
    for lev in levels:
        z = np.asarray(z_levels_m[lev], float)
        t = np.asarray(t_levels[lev], float)
        above = z > surface + 20
        warm = above & rising & (t > prev_t + MIN_STEP_C)
        top = np.where(warm, z, top)
        started |= warm
        # the layer ends at the first above-ground level that does not warm further
        rising &= ~(above & started & ~warm) & ~(above & ~started & ~warm)
        prev_t = np.where(above, t, prev_t)
    top = np.where(lcc >= MIN_LCC, top, 0)
    return np.clip(np.rint(top), 0, 65535).astype(np.uint16)
