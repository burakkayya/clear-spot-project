"""Base64 encoding of little-endian typed arrays and ISO time formatting."""
from __future__ import annotations

import base64
from datetime import datetime, timezone

import numpy as np


def b64(arr: np.ndarray, dtype=None) -> str:
    a = np.asarray(arr, dtype=dtype) if dtype is not None else np.asarray(arr)
    return base64.b64encode(np.ascontiguousarray(a, dtype=a.dtype.newbyteorder("<")).tobytes()).decode("ascii")


def decode(text: str, dtype) -> np.ndarray:
    return np.frombuffer(base64.b64decode(text), dtype=np.dtype(dtype).newbyteorder("<")).astype(dtype)


def iso(t: datetime) -> str:
    if t.tzinfo is None:
        t = t.replace(tzinfo=timezone.utc)
    return t.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def check(name: str, arr: np.ndarray, shape: tuple, dtype) -> np.ndarray:
    a = np.asarray(arr)
    if a.shape != shape:
        raise ValueError(f"{name}: shape {a.shape} != {shape}")
    return a.astype(dtype, copy=False)
