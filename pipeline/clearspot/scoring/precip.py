"""Precipitation rate/type encoding for live tiles."""
from __future__ import annotations

import numpy as np

# ECMWF ptype: 0 none, 1 rain, 3 freezing rain, 5 snow, 6 wet snow, 7 rain/snow mix, 8 ice pellets, 12 freezing drizzle
_TYPE_MAP = {0: 0, 1: 1, 3: 1, 12: 1, 5: 2, 6: 2, 7: 3, 8: 3}


def rate_and_type(rate_mm_h, ptype) -> tuple[np.ndarray, np.ndarray]:
    """(uint8 rate ×10 capped at 254, uint8 type 0 none / 1 rain / 2 snow / 3 mixed)."""
    r = np.clip(np.rint(np.nan_to_num(np.asarray(rate_mm_h, float)) * 10), 0, 254).astype(np.uint8)
    p = np.nan_to_num(np.asarray(ptype, float)).astype(int)
    mapped = np.vectorize(lambda v: _TYPE_MAP.get(int(v), 1), otypes=[np.uint8])(p) if p.size else p.astype(np.uint8)
    return r, np.where(r > 0, mapped, 0).astype(np.uint8)
