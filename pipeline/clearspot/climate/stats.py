"""Monthly climate fractions from hourly fields."""
from __future__ import annotations

import numpy as np

SUNNY_TCC = 0.35  # total cloud cover below which an hour counts as sunny (ERA5 proxy until SARAH-3)
CALM_WIND = 5.0   # m/s daytime mean wind below which the sea counts as calm (proxy: no ERA5 waves in the open bucket)


def sunny_frac(tcc_hourly: np.ndarray) -> np.ndarray:
    """Fraction of daylight hours with tcc < SUNNY_TCC, per cell (time axis first)."""
    return (np.asarray(tcc_hourly) < SUNNY_TCC).mean(axis=0)


def calm_frac(daily_speed: np.ndarray) -> float:
    return float((np.asarray(daily_speed) < CALM_WIND).mean())
