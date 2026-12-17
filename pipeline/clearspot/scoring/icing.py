"""Road icing flag used to drop recommendations behind icy roads."""
from __future__ import annotations

import numpy as np

ICY_T_MAX_C = 1.0
ICY_PRECIP_MIN_MM = 0.5


def icy(t2m_c, precip_last12h_mm) -> np.ndarray:
    return (np.asarray(t2m_c, float) <= ICY_T_MAX_C) & (np.asarray(precip_last12h_mm, float) >= ICY_PRECIP_MIN_MM)
