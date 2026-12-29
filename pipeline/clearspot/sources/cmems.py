"""Copernicus Marine (free account), gated on CMEMS_USER/PASS: how clear the sea is, measured from space, and its finer wave forecast.

Three daily products, each covering the seas around Turkey in two parts (`med`: Aegean, Mediterranean and Marmara up to 36.5°E;
`blk`: Black Sea and Marmara). Names, units and coverage were read from the live catalogue on 28 December 2026.

Waves: two hourly models, ten days ahead, renewed twice a day. ECMWF's open wave forecast has one point every 25 km, these every 4.2 and 2.5 km.
"""
from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from datetime import datetime

import numpy as np
import pandas as pd

from ..config import Settings
from ..scoring.sea import from_kd490, from_turbidity
from . import LayerDisabled

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Product:
    name: str
    var: str
    offshore_m: float  # where to look: far enough from the beach that the pixel holds only water
    radius_m: float
    min_pixels: int
    late_days: float   # how many days fresher a coarser product must be to win
    days: int


PRODUCTS = (
    Product("cmems_obs_oc_{sea}_bgc_tur-spm-chl_nrt_l3-hr-mosaic_P1D-m", "TUR", 400, 400, 8, 0, 14),       # 100 m
    Product("cmems_obs-oc_{sea}_bgc-transp_nrt_l3-olci-300m_P1D", "KD490", 1000, 900, 4, 3, 10),            # 300 m
    Product("cmems_obs-oc_{sea}_bgc-transp_nrt_l4-gapfree-multi-1km_P1D-m", "KD490", 2500, 2500, 2, 6, 4),  # 1 km, no gaps
)
SEAS = {"med": (30.0, 46.0, 24.0, 36.5), "blk": (40.0, 48.0, 26.5, 42.0)}
WAVES = {"med": ("cmems_mod_med_wav_anfc_4.2km_PT1H-i", (35.3, 41.0, 26.0, 36.25)), "blk": ("cmems_mod_blk_wav_anfc_2.5km_PT1H-i", (40.3, 43.0, 27.3, 42.0))}  # `blk` holds Marmara
WAVE_REACH = 0.06  # degrees: farther than this from a sea point the model does not know the bay
LOOKS = 5  # the middle one of the last few days says more about tomorrow than the newest alone: haze and foam spoil single pictures
SCORE = {"TUR": from_turbidity, "KD490": from_kd490}


@dataclass(frozen=True)
class Measured:
    score: float
    at: pd.Timestamp
    late: float
    source: str

    def rank(self, now: pd.Timestamp) -> float:
        return (now - self.at) / pd.Timedelta(days=1) + self.late


def available(settings: Settings) -> bool:
    return settings.has_cmems


def offshore(lat: float, lon: float, normal_deg: float, metres: float) -> tuple[float, float]:
    a = np.radians(normal_deg)
    return lat + metres * np.cos(a) / 110_540, lon + metres * np.sin(a) / (111_320 * np.cos(np.radians(lat)))


def around(values: np.ndarray, lats: np.ndarray, lons: np.ndarray, lat: float, lon: float, radius_m: float, min_pixels: int) -> float | None:
    """Median of the measured pixels within `radius_m`; None when there are too few."""
    dy = (lats - lat) * 110_540
    dx = (lons - lon) * 111_320 * np.cos(np.radians(lat))
    v = values[np.hypot(dy[:, None], dx[None, :]) <= radius_m]
    v = v[np.isfinite(v)]
    return float(np.median(v)) if v.size >= min_pixels else None


class Marine:
    """Datasets stay open for one run; each tile reads one small box from each."""

    def __init__(self, settings: Settings | None = None, opener=None):
        settings = settings or Settings.from_env()
        if opener is None and not available(settings):
            raise LayerDisabled("Copernicus Marine credentials missing (CMEMS_USER/CMEMS_PASS)")
        self._opener, self._sets = opener or self._login, {}

    @staticmethod
    def _login(name: str):
        import copernicusmarine
        logging.getLogger("copernicusmarine").setLevel(logging.ERROR)
        return copernicusmarine.open_dataset(dataset_id=name, username=os.environ["CMEMS_USER"], password=os.environ["CMEMS_PASS"])

    def _open(self, name: str):
        if name not in self._sets:
            try:
                self._sets[name] = self._opener(name)
            except Exception as exc:  # one missing product must not cost the others
                log.warning("marine %s: %s", name, exc)
                self._sets[name] = None
        return self._sets[name]

    def measure(self, spots: dict[str, tuple[float, float, float]], now: datetime) -> dict[str, Measured]:
        """{id: (lat, lon, seaward direction)} → the best recent measurement in front of each spot."""
        t1 = pd.Timestamp(now).tz_localize(None) if pd.Timestamp(now).tz is None else pd.Timestamp(now).tz_convert("UTC").tz_localize(None)
        best: dict[str, Measured] = {}
        for p in PRODUCTS:
            at = {k: offshore(*v, p.offshore_m) for k, v in spots.items()}
            for sea, (s, n, w, e) in SEAS.items():
                inside = {k: q for k, q in at.items() if s < q[0] < n and w < q[1] < e}
                ds = self._open(p.name.format(sea=sea)) if inside else None
                if ds is None:
                    continue
                pad = p.radius_m / 80_000
                la, lo = zip(*inside.values())
                try:
                    box = ds[p.var].sortby("latitude").sel(latitude=slice(min(la) - pad, max(la) + pad), longitude=slice(min(lo) - pad, max(lo) + pad),
                                                          time=slice(t1 - pd.Timedelta(days=p.days), t1)).load()
                except Exception as exc:
                    log.warning("marine %s: %s", p.name.format(sea=sea), exc)
                    continue
                lats, lons = box["latitude"].values, box["longitude"].values
                looks: dict[str, list[tuple[pd.Timestamp, float]]] = {k: [] for k in inside}
                for day, field in zip(box["time"].values[::-1], box.values[::-1]):  # newest first
                    for k, q in inside.items():
                        if len(looks[k]) < LOOKS and (v := around(field, lats, lons, *q, p.radius_m, p.min_pixels)) is not None:
                            looks[k].append((pd.Timestamp(day), SCORE[p.var](v)))
                for k, seen in looks.items():
                    if not seen:
                        continue
                    score = float(np.median([v for _, v in seen])) if len(seen) > 2 else seen[0][1]
                    m = Measured(score, seen[0][0], p.late_days, p.name.format(sea=sea))
                    if k not in best or m.rank(t1) < best[k].rank(t1):
                        best[k] = m
        return best

    def turbidity_map(self, day: pd.Timestamp, bounds: tuple[float, float, float, float]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Every measured 100 m pixel (lat, lon, FNU) of one day inside (west, south, east, north)."""
        none = (np.array([]),) * 3
        sea = "blk" if bounds[3] > 41.6 and bounds[1] > 40.0 else "med"
        ds = self._open(PRODUCTS[0].name.format(sea=sea))
        if ds is None:
            return none
        box = ds["TUR"].sortby("latitude").sel(latitude=slice(bounds[1], bounds[3]), longitude=slice(bounds[0], bounds[2]),
                                               time=slice(day.floor("D"), day.floor("D") + pd.Timedelta(hours=23)))
        if not box.sizes["time"]:
            return none
        v = box.isel(time=0).load()
        i, j = np.nonzero(np.isfinite(v.values))
        return v["latitude"].values[i], v["longitude"].values[j], v.values[i, j]


def _wave_field(name: str, box: tuple[float, float, float, float]):
    import copernicusmarine
    logging.getLogger("copernicusmarine").setLevel(logging.ERROR)
    s, n, w, e = box
    return copernicusmarine.open_dataset(dataset_id=name, service="arco-geo-series", variables=["VHM0"], minimum_latitude=s, maximum_latitude=n, minimum_longitude=w,
                                         maximum_longitude=e, username=os.environ["CMEMS_USER"], password=os.environ["CMEMS_PASS"])["VHM0"]


class Waves:
    """Wave heights of the finer models at the given hours, both seas read once (~1 min)."""

    def __init__(self, times: pd.DatetimeIndex, opener=_wave_field):
        self._seas = []
        for sea, (name, box) in WAVES.items():
            try:
                f = opener(name, box).sel(time=times).load()
            except Exception as exc:  # ECMWF's coarser waves stand in
                log.warning("waves %s: %s", name, exc)
                continue
            i, j = np.nonzero(np.isfinite(f.values).all(axis=0))
            self._seas.append((sea, f["latitude"].values[i], f["longitude"].values[j], f.values[:, i, j]))

    def at(self, lat: float, lon: float) -> tuple[str, np.ndarray] | None:
        """(model, its heights) from the nearer of the two, None where neither knows the water. The highest of the three nearest points: beside
        land and islands the nearest alone lies too deep in the model's coarse wind shadow (tools/check_sea.py)."""
        best, found = WAVE_REACH, None
        for sea, la, lo, h in self._seas:
            if la.size:
                d = np.hypot(la - lat, (lo - lon) * np.cos(np.radians(lat)))
                if d.min() <= best:
                    best, found = d.min(), (sea, h[:, np.argsort(d)[:3]].max(axis=1))
        return found
