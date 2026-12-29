"""Sea at a cove: wave class (WMO-based), swell/wind-sea split, clarity score, foam."""
from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path

CLASSES = ((0.1, "glassy"), (0.3, "calm"), (0.5, "light"), (1.25, "wavy"))  # a boundary value belongs to the higher class
PRIOR = {"sand": 70, "pebble": 85, "rock": 90, "unknown": 75}
RESUSPEND_M = {"sand": 0.25, "pebble": 0.6, "rock": 0.9, "unknown": 0.4}
STIR = {True: (10.0, 0.5), False: (60.0, 1.0)}  # measured before? → points lost to rough water, share of the rain term (tools/check_sea.py)


def wave_class(h: float) -> str:
    for thr, name in CLASSES:
        if h < thr:
            return name
    return "rough"


G = 9.81
MAX_FETCH_M = 50_000.0  # coast.exposure's 100 %
SHELTER_M = 5_000.0     # land farther away than this is already in ECMWF's wave model
SHELTER_FINE_M = 1_000.0  # and in the finer models


# Slope and metres that bring each model to what buoys measure (tools/check_sea.py). Satellites are no judge of low waves: they show 30–40 cm on a calm sea.
LEVEL = {"ecmwf": (0.92, 0.08), "med": (0.89, 0.05), "blk": (0.89, -0.01)}


def offshore_wave(hs_model: float, model: str = "ecmwf") -> float:
    """A model's wave height off the coast (`ecmwf`, or Copernicus' finer `med` and `blk`), levelled on buoys."""
    slope, lift = LEVEL[model]
    return max(0.0, lift + slope * hs_model) if hs_model > 0 else 0.0


def cove_wave(hs_off: float, dir_from_deg: float, exposure8: list[int], shelter_m: float = SHELTER_M) -> float:
    """Offshore Hs let in by the cove: land close by shelters it, and waves also come in from up to 90° beside their main direction."""
    beside = [max(0.0, math.cos(math.radians(dir_from_deg - 45 * k))) ** 2 for k in range(8)]
    let_in = [min(1.0, e / 100.0 * MAX_FETCH_M / shelter_m) for e in exposure8]
    return hs_off * sum(b * o for b, o in zip(beside, let_in)) / sum(beside)


@lru_cache(maxsize=1)
def cove_tables() -> dict[str, dict]:
    """What SWAN worked out for each cove, once (tools/swan_coves.py): the `share` of the model's wave off the coast that reaches the swimmers and the metres
    of water (`fetch`) wind has there, both for 16 directions from north clockwise. Coves without a table fall back to the shelter rule."""
    path = Path(__file__).with_name("coves.json")
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def from_table(row: list[float], dir_from_deg: float) -> float:
    """The value for a direction, between the two nearest of the 16."""
    at = (dir_from_deg % 360) / 22.5
    k = int(at) % 16
    return row[k] + (row[(k + 1) % 16] - row[k]) * (at - int(at))


def wave_in_cove(hs_off: float, dir_from_deg: float, wind_ms: float, wind_from_deg: float, exposure8: list[int], shelter_m: float, table: dict | None = None) -> float:
    """Wave height where people swim, from the model's wave off the coast and the wind over the cove."""
    if not table:
        return max(cove_wave(hs_off, dir_from_deg, exposure8, shelter_m), local_wind_sea(wind_ms, wind_from_deg, exposure8))
    inside = hs_off * from_table(table["share"], dir_from_deg)
    if shelter_m > SHELTER_FINE_M:  # a coarse model misses the shelter of land outside SWAN's box
        inside = min(inside, cove_wave(hs_off, dir_from_deg, exposure8, shelter_m))
    raised = wind_sea_over(wind_ms, from_table(table["fetch"], wind_from_deg))  # the wind raises waves again behind the land: both add up as energy
    return min(hs_off, math.hypot(inside, raised)) if hs_off > 0 else raised  # but never higher than on the open sea


def wind_sea_over(wind_ms: float, fetch_m: float) -> float:
    """Fetch-limited wind sea (JONSWAP Hs = 0.0016·U·√(F/g)), capped at a fully developed sea (0.21·U²/g)."""
    return min(0.0016 * wind_ms * math.sqrt(fetch_m / G), 0.21 * wind_ms ** 2 / G) if wind_ms > 0 else 0.0


def local_wind_sea(wind_ms: float, wind_from_deg: float, exposure8: list[int], max_fetch_m: float = MAX_FETCH_M) -> float:
    """The wind sea inside a bay, with the open water straight upwind as its fetch.

    Offshore wave models see a closed bay as land; this keeps local chop from a few kilometres of open water.
    """
    fetch = exposure8[int(round((wind_from_deg % 360) / 45)) % 8] / 100.0 * max_fetch_m
    return wind_sea_over(wind_ms, fetch)


def split_swell(hs: float, mwp: float, pp1d: float, wind10: float) -> tuple[float, float]:
    """(swell, wind sea): wind sea capped by the fully developed sea of the local wind (0.0248·U²)."""
    wind_sea = min(hs, 0.0248 * wind10 ** 2)
    return math.sqrt(max(hs ** 2 - wind_sea ** 2, 0.0)), wind_sea


def _log_scale(v: float, knots: tuple[tuple[float, float], ...]) -> float:
    xs, ys = zip(*knots)
    v = min(max(v, xs[0]), xs[-1])
    k = next(i for i in range(1, len(xs)) if v <= xs[i])
    return ys[k - 1] + (ys[k] - ys[k - 1]) * math.log(v / xs[k - 1]) / math.log(xs[k] / xs[k - 1])


def from_turbidity(fnu: float) -> float:
    """0–100 from turbidity (FNU): 0.2 is a glass-clear bay, 2 a slightly milky one, 20 a river mouth after rain."""
    return _log_scale(fnu, ((0.15, 97), (0.5, 86), (1, 74), (2, 58), (4, 40), (8, 22), (20, 5), (60, 0)))


def from_kd490(k: float) -> float:
    """0–100 from the attenuation of blue-green light (1/m): 0.03 lets you see some 30 m down, 0.3 about 5 m."""
    return _log_scale(k, ((0.03, 97), (0.05, 90), (0.1, 78), (0.2, 60), (0.3, 50), (0.5, 35), (1, 15), (3, 0)))


def clarity(measured: float | None, hs: float, substrate: str, rain72_mm: float, river_km: float, chl: float | None = None) -> int:
    """0–100. A satellite measurement replaces the substrate prior; the waves and rain of the coming days still stir it up."""
    thr = RESUSPEND_M.get(substrate, RESUSPEND_M["unknown"])
    stir, wash = STIR[measured is not None]
    resuspension = max(0.0, min(stir, stir * (hs - thr) / thr))
    runoff = wash * min(30.0, rain72_mm * 0.6 * max(0.0, 1 - river_km / 5.0))
    algae = min(20.0, (chl or 0.0) * 8) if measured is None else 0.0  # already in the measured light
    base = PRIOR.get(substrate, 75) if measured is None else measured
    return int(round(max(0.0, min(100.0, base - resuspension - runoff - algae))))


def foam(hs: float, onshore_wind_ms: float, chl: float | None = None) -> int:
    breaking = max(0.0, min(1.0, (hs - 0.5) / 1.0))
    wind = max(0.0, min(1.0, onshore_wind_ms / 10.0))
    organic = min(1.5, 1 + (chl or 0.0) * 0.2)
    return int(round(max(0.0, min(100.0, 100 * breaking * (0.4 + 0.6 * wind) * organic))))
