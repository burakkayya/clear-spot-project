"""MTG FCI Level-2 clouds over Turkey (EUMETSAT Data Store, CC BY 4.0). Gated on EUMETSAT_KEY/SECRET.

A frame is one 10-minute scan put on a regular 0.02° grid: how opaque each cloud is, how high it is, and whether it is made
of ice. Only the rows over Turkey are fetched (HTTP ranges), a few MB instead of 70. Codes and names were read from real
files of 28 December 2026; anything unexpected raises instead of turning into quiet nonsense.
"""
from __future__ import annotations

import io
import logging
import os
from collections import OrderedDict
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from ..config import RAW_DIR, Settings
from . import LayerDisabled

log = logging.getLogger(__name__)
CLM, CTTH = "EO:EUM:DAT:0678", "EO:EUM:DAT:0681"  # cloud mask; cloud top height and effective cloudiness
STEP = 0.02
LAT = np.round(np.arange(43.5, 34.5, -STEP) - STEP / 2, 4)  # north to south, wider than Turkey: clouds arrive from outside
LON = np.round(np.arange(24.0, 46.5, STEP) + STEP / 2, 4)
KEEP_FRAMES = 40
CLEAR, PARTIAL, FILLED, SNOW = 1, 2, 3, 8  # 4–7: dust and ash, 0 and 9: unknown
ICE_K = 253.0
_ENUM = {"Cloud free (no cloud, snow or ice)": CLEAR, "Cloud contaminated (partial or semitransparent cloud)": PARTIAL,
         "Cloud filled (opaque cloud filled)": FILLED, "Snow or ice contaminated": SNOW}


@dataclass
class Frame:
    """`opacity` 0–1 (NaN = not seen), `top` m above sea level (0 where clear), `ice` bool; all on LAT × LON, as seen from the satellite."""
    time: pd.Timestamp
    opacity: np.ndarray
    top: np.ndarray
    ice: np.ndarray


class _Remote(io.RawIOBase):
    """One file inside a product, read through HTTP ranges, so HDF5 fetches only the blocks it needs."""
    BLOCK = 1 << 20  # every request takes about two seconds, however small

    def __init__(self, product, entry: str, block: int = BLOCK, tries: int = 3):
        self.product, self.entry, self.block, self.tries, self.pos, self.fetched = product, entry, block, tries, 0, 0
        self.blocks: OrderedDict[int, bytes] = OrderedDict()
        self.size = 1 << 62
        with product.open(entry=entry, chunk=(0, 8)) as r:
            self.size = int(r.headers["content-range"].rsplit("/", 1)[1])

    def _block(self, k: int) -> bytes:
        if k not in self.blocks:
            a, b = k * self.block, min((k + 1) * self.block, self.size)
            for left in range(self.tries - 1, -1, -1):
                try:
                    with self.product.open(entry=self.entry, chunk=(a, b)) as r:
                        data = r.read()
                    if len(data) != b - a:
                        raise OSError(f"short read {len(data)} of {b - a}")
                    break
                except Exception:
                    if not left:
                        raise
            self.fetched += len(data)
            self.blocks[k] = data
        return self.blocks[k]

    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.pos

    def seek(self, off, whence=0):
        self.pos = {0: 0, 1: self.pos, 2: self.size}[whence] + off
        return self.pos

    def readinto(self, buf):
        n = max(0, min(len(buf), self.size - self.pos))
        got = 0
        while got < n:
            k, off = divmod(self.pos + got, self.block)
            part = self._block(k)[off:off + n - got]
            buf[got:got + len(part)] = part
            got += len(part)
        self.pos += got
        return got


@lru_cache(maxsize=2)
def _pixels(x0: float, dx: float, y0: float, dy: float, height: float) -> tuple[np.ndarray, np.ndarray]:
    """Row and column of the satellite pixel that covers each cell of LAT × LON."""
    from pyproj import Proj
    p = Proj(proj="geos", h=height, a=6378137.0, b=6356752.314245, lon_0=0, sweep="y")
    lon, lat = np.meshgrid(LON, LAT)
    x, y = p(lon, lat)
    x = -x  # these files count x towards the west (seen from which side is lit in the morning)
    return np.rint((y / height - y0) / dy).astype(int), np.rint((x / height - x0) / dx).astype(int)


def _axis(ds, name: str) -> tuple[float, float]:
    v = ds[name]
    s, o = (float(np.ravel(v.attrs[k])[0]) for k in ("scale_factor", "add_offset"))
    return float(v[0]) * s + o, (float(v[1]) - float(v[0])) * s


def _window(ds):
    height = float(np.ravel(ds["mtg_geos_projection"].attrs["perspective_point_height"])[0])
    r, c = _pixels(*_axis(ds, "x"), *_axis(ds, "y"), height)
    if r.min() < 0 or c.min() < 0 or r.max() >= ds["x"].shape[0] or c.max() >= ds["x"].shape[0]:
        raise ValueError("Turkey is outside this file's grid")
    box = slice(int(r.min()), int(r.max()) + 1), slice(int(c.min()), int(c.max()) + 1)
    return box, r - box[0].start, c - box[1].start


def _scaled(ds, name: str, box) -> np.ndarray:
    v = ds[name]
    raw = v[box]
    out = raw.astype(np.float32) * float(np.ravel(v.attrs["scale_factor"])[0])
    out[raw == np.ravel(v.attrs["_FillValue"])[0]] = np.nan
    return out


def read(mask_file, height_file, time) -> Frame:
    """Two open files (paths or file objects) of the same scan → one frame."""
    import h5py
    with h5py.File(mask_file, "r") as m:
        state = m["cloud_state"]
        names = h5py.check_enum_dtype(state.dtype) or {}
        if any(names.get(k) != v for k, v in _ENUM.items()):
            raise ValueError(f"unexpected cloud mask codes: {names}")
        box, r, c = _window(m)
        state = np.asarray(state[box]).astype(np.uint8)[r, c]
    with h5py.File(height_file, "r") as h:
        box, r, c = _window(h)
        cover, top, kelvin = (_scaled(h, n, box)[r, c] for n in ("effective_cloudiness", "cloud_top_height", "cloud_top_temperature"))
    cloudy = (state == PARTIAL) | (state == FILLED)
    guess = np.where(state == FILLED, 1.0, 0.5)
    opacity = np.where(cloudy, np.where(np.isfinite(cover), np.clip(cover, 0, 1), guess), np.nan)
    opacity[(state == CLEAR) | (state == SNOW)] = 0.0
    opacity[(state >= 4) & (state <= 7)] = 0.5
    top = np.where(cloudy & np.isfinite(top), top, 0.0)
    return Frame(pd.Timestamp(time), opacity.astype(np.float32), top.astype(np.float32), cloudy & (kelvin < ICE_K))


def _save(f: Frame, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp.npz")
    np.savez_compressed(tmp, opacity=np.where(np.isnan(f.opacity), 255, np.rint(f.opacity * 100)).astype(np.uint8),
                        top=np.rint(f.top / 10).astype(np.uint16), ice=f.ice)
    tmp.replace(path)


def _load(path: Path) -> Frame:
    with np.load(path) as z:
        o = z["opacity"].astype(np.float32)
        return Frame(pd.to_datetime(path.stem, format="%Y%m%dT%H%M"), np.where(o == 255, np.nan, o / 100), z["top"].astype(np.float32) * 10, z["ice"])


def _entry(product) -> str:
    return next(str(e) for e in product.entries if str(e).endswith(".nc"))


def frames(n: int = 4, before: pd.Timestamp | None = None, settings: Settings | None = None, folder: Path | None = None) -> list[Frame]:
    """The newest `n` scans (up to `before`, naive UTC), oldest first. Scans already on disk are not fetched again."""
    settings = settings or Settings.from_env()
    if not settings.has_eumetsat:
        raise LayerDisabled("EUMETSAT credentials missing (EUMETSAT_KEY/EUMETSAT_SECRET)")
    import eumdac

    folder = folder or RAW_DIR / "fci"
    store = eumdac.DataStore(eumdac.AccessToken((os.environ["EUMETSAT_KEY"], os.environ["EUMETSAT_SECRET"])))
    end = pd.Timestamp(before) if before is not None else pd.Timestamp.now("UTC").tz_localize(None)
    span = {"dtstart": (end - pd.Timedelta(minutes=10 * n + 60)).to_pydatetime(), "dtend": end.to_pydatetime()}
    seen = [{pd.Timestamp(p.sensing_end).round("10min"): p for p in store.get_collection(c).search(**span)} for c in (CLM, CTTH)]
    times = sorted(t for t in set(seen[0]) & set(seen[1]) if t <= end)[-n:]  # height comes a minute or two after the mask
    if not times:
        raise RuntimeError(f"no FCI scans before {end}")
    out = []
    for t in times:
        path = folder / f"{t:%Y%m%dT%H%M}.npz"
        if not path.exists():
            files = [io.BufferedReader(_Remote(p[t], _entry(p[t]), b), 1 << 16) for p, b in zip(seen, (1 << 23, _Remote.BLOCK))]
            _save(read(*files, t), path)
            log.info("fci %s: %.1f MB fetched", t, sum(f.raw.fetched for f in files) / 1e6)
        out.append(_load(path))
    if before is None:
        for old in sorted(folder.glob("*T*.npz"))[:-KEEP_FRAMES]:
            old.unlink(missing_ok=True)
    return out
