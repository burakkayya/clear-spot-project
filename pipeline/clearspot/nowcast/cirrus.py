"""Thin ice cloud (cirrus) lets direct sunlight through: count it as sunny."""
from __future__ import annotations

import numpy as np

ICE = 2
THIN_COT = 3.6


def is_thin(phase: np.ndarray, cot: np.ndarray, threshold: float = THIN_COT) -> np.ndarray:
    return (np.asarray(phase) == ICE) & (np.asarray(cot, float) < threshold)
