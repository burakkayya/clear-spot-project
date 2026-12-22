"""OSRM /table client (self-hosted, Turkey car profile, MLD)."""
from __future__ import annotations

import os

import numpy as np
import requests

DEFAULT_BASE = os.environ.get("OSRM_URL", "http://osrm:5000")


def table(sources: list[tuple[float, float]], dests: list[tuple[float, float]], base: str = DEFAULT_BASE, chunk: int = 100,
          session: requests.Session | None = None) -> np.ndarray:
    """Minutes from every source to every destination (NaN = unreachable), in chunks of chunk × chunk."""
    s = session or requests.Session()
    out = np.full((len(sources), len(dests)), np.nan)
    for i0 in range(0, len(sources), chunk):
        src = sources[i0:i0 + chunk]
        for j0 in range(0, len(dests), chunk):
            dst = dests[j0:j0 + chunk]
            coords = ";".join(f"{lon:.5f},{lat:.5f}" for lat, lon in src + dst)
            q = (f"sources={';'.join(str(k) for k in range(len(src)))}"
                 f"&destinations={';'.join(str(len(src) + k) for k in range(len(dst)))}&annotations=duration")
            r = s.get(f"{base}/table/v1/driving/{coords}?{q}", timeout=300)
            r.raise_for_status()
            data = r.json()
            if data.get("code") != "Ok":
                raise RuntimeError(f"OSRM: {data.get('code')} {data.get('message')}")
            d = np.array([[np.nan if v is None else v for v in row] for row in data["durations"]], float)
            out[i0:i0 + len(src), j0:j0 + len(dst)] = d / 60.0
    return out
