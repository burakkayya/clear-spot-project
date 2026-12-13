"""Probability that direct sunlight exceeds the WMO threshold, from cloud cover."""
from __future__ import annotations

import numpy as np
from scipy.special import ndtr

from ..sun.clearsky import SUNNY_DNI


def transmittance(tcc, lcc, mcc, hcc) -> np.ndarray:
    """Direct-beam transmittance 0–1 from layer cloud fractions (0–1).

    (1-0.9·lcc)(1-0.7·mcc)(1-0.4·hcc): low cloud blocks the beam, thin high cloud (cirrus)
    lets most of it through. `tcc` is accepted for interface stability; total cover is not a
    good proxy for the direct beam and is not used.
    """
    lcc, mcc, hcc = (np.clip(np.asarray(a, float), 0, 1) for a in (lcc, mcc, hcc))
    return (1 - 0.9 * lcc) * (1 - 0.7 * mcc) * (1 - 0.4 * hcc)


def sun_probability(dni_cs, tau, elevation, spread: float = 0.15) -> np.ndarray:
    """uint8 P(dni_csÂ·Ï„Â·N(1, spread) > 120 W/mÂ²)Â·100; 255 where the sun is down."""
    dni = np.asarray(dni_cs, float) * np.asarray(tau, float)
    with np.errstate(divide="ignore", invalid="ignore"):
        zscore = np.where(dni > 0, (dni - SUNNY_DNI) / (np.maximum(dni, 1e-6) * spread), -np.inf)
    prob = np.rint(ndtr(zscore) * 100).astype(np.uint8)
    return np.where(np.asarray(elevation) > 0, prob, np.uint8(255)).astype(np.uint8)
