"""Probability that direct sunlight exceeds the WMO threshold, from cloud cover.

The shares were fitted to measured direct sunlight (CM SAF SARAH-3, every 30 minutes over Turkey, December 2026) and tested on
days left out of the fit. The earlier formula dimmed the beam instead, so even a full low deck often stayed "sunny".
"""
from __future__ import annotations

import numpy as np
from scipy.special import ndtr

from ..sun.clearsky import SUNNY_DNI

LOW, MIDDLE, HIGH = 0.87, 0.83, 0.10  # how often a full deck of that height hides the sun


def sun_share(lcc, mcc, hcc) -> np.ndarray:
    """Share of the time (0–1) the sun finds a way through the low, middle and high cloud fractions (0–1). High cloud alone rarely hides it."""
    lcc, mcc, hcc = (np.clip(np.asarray(a, float), 0, 1) for a in (lcc, mcc, hcc))
    return (1 - LOW * lcc) * (1 - MIDDLE * mcc) * (1 - HIGH * hcc)


def sun_probability(dni_cs, share, elevation, spread: float = 0.15) -> np.ndarray:
    """uint8 P(clear-sky beam over 120 W/m²) × share · 100; 255 where the sun is down."""
    dni = np.asarray(dni_cs, float)
    with np.errstate(divide="ignore", invalid="ignore"):
        zscore = np.where(dni > 0, (dni - SUNNY_DNI) / (np.maximum(dni, 1e-6) * spread), -np.inf)
    prob = np.rint(ndtr(zscore) * np.asarray(share, float) * 100).astype(np.uint8)
    return np.where(np.asarray(elevation) > 0, prob, np.uint8(255)).astype(np.uint8)
