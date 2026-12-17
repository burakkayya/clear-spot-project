"""Own optical flow: FFT phase correlation (tile-scale cloud motion) + semi-Lagrangian extrapolation.

Cloud fields over a 1° tile move mostly with the synoptic flow, so a single motion vector per step pair,
estimated with sub-pixel phase correlation and averaged over the recent frames, is a robust first model.
The ensemble perturbs speed (±10 %) and direction (±3°). A learned nowcast (U-Net) can replace it once the
FCI archive has a winter of data.
"""
from __future__ import annotations

import numpy as np
from scipy import ndimage


def phase_correlation(prev: np.ndarray, cur: np.ndarray) -> tuple[float, float]:
    """(dy, dx) such that cur ≈ prev shifted by (dy, dx)."""
    a, b = np.fft.fft2(prev - prev.mean()), np.fft.fft2(cur - cur.mean())
    r = a.conj() * b
    r /= np.maximum(np.abs(r), 1e-12)
    c = np.abs(np.fft.ifft2(r))
    i, j = np.unravel_index(np.argmax(c), c.shape)
    # sub-pixel refinement with a parabola through the peak's neighbours
    def refine(arr, k, n):
        l, m, r_ = arr[(k - 1) % n], arr[k], arr[(k + 1) % n]
        den = l - 2 * m + r_
        return k + (0.5 * (l - r_) / den if den != 0 else 0.0)
    dy = refine(c[:, j], i, c.shape[0]); dx = refine(c[i, :], j, c.shape[1])
    if dy > c.shape[0] / 2: dy -= c.shape[0]
    if dx > c.shape[1] / 2: dx -= c.shape[1]
    return float(dy), float(dx)


def motion(past: np.ndarray) -> tuple[float, float]:
    pairs = [phase_correlation(past[k], past[k + 1]) for k in range(len(past) - 1)]
    return float(np.mean([p[0] for p in pairs])), float(np.mean([p[1] for p in pairs]))


def forecast(past: np.ndarray, steps: int = 20, members: int = 20, seed: int = 0) -> np.ndarray:
    """past: (t ≥ 2, y, x) fields 0–1. Returns (members, steps, y, x)."""
    past = np.nan_to_num(np.asarray(past, float))
    dy, dx = motion(past)
    rng = np.random.default_rng(seed)
    out = np.empty((members, steps) + past.shape[1:])
    for m in range(members):
        f = 1.0 if members == 1 else 1.0 + rng.normal(0.0, 0.1)
        a = 0.0 if members == 1 else np.radians(rng.normal(0.0, 3.0))
        vy, vx = f * (np.cos(a) * dy - np.sin(a) * dx), f * (np.sin(a) * dy + np.cos(a) * dx)
        for k in range(steps):
            out[m, k] = ndimage.shift(past[-1], (vy * (k + 1), vx * (k + 1)), order=1, mode="constant", cval=0.0)
    return np.clip(out, 0.0, 1.0)
