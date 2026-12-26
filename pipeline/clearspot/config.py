"""Static configuration: coverage, grids, paths and credential-driven settings."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

# lon_min, lat_min, lon_max, lat_max
TURKEY_BBOX: tuple[float, float, float, float] = (25.60, 35.75, 44.90, 42.15)

# Coarse Turkey outline (lon, lat), clockwise from the Thrace coast. Used only to
# decide which 1° tiles to process; buffered by TILE_OUTLINE_BUFFER degrees.
TURKEY_OUTLINE: tuple[tuple[float, float], ...] = (
    (26.05, 40.73), (26.35, 41.25), (26.60, 41.60), (26.90, 42.00), (27.50, 41.95), (28.00, 41.95),
    (28.90, 41.30), (29.90, 41.15), (31.30, 41.10), (32.30, 41.70), (33.50, 42.00), (34.70, 41.95),
    (35.20, 42.00), (36.00, 41.70), (37.00, 41.20), (38.30, 40.95), (39.50, 41.05), (40.40, 41.00),
    (41.50, 41.50), (42.50, 41.50), (43.40, 41.15), (43.60, 40.60), (44.00, 40.00), (44.60, 39.75),
    (44.80, 39.60), (44.40, 38.90), (44.30, 38.30), (44.80, 37.80), (44.60, 37.20), (43.00, 37.30),
    (42.30, 37.10), (41.20, 37.10), (40.20, 36.90), (39.00, 36.70), (38.20, 36.90), (37.00, 36.65),
    (36.70, 36.90), (36.50, 36.20), (36.10, 35.80), (35.80, 36.30), (36.20, 36.60), (35.50, 36.60),
    (34.60, 36.80), (34.00, 36.30), (33.00, 36.10), (32.30, 36.20), (31.50, 36.70), (30.60, 36.85),
    (30.40, 36.20), (29.70, 36.15), (29.10, 36.55), (28.20, 36.70), (27.40, 36.65), (27.30, 37.00),
    (27.20, 37.60), (26.30, 38.30), (26.70, 38.90), (26.10, 39.50), (26.20, 40.10), (25.95, 40.17), (26.25, 40.40),
)
TILE_OUTLINE_BUFFER = 0.3

PILOT_TILES: tuple[str, ...] = ("t39_32", "t40_32", "t36_27", "t36_28", "t36_29", "t37_27", "t37_28")

GRID_STEP = 0.02     # score grid (live tiles)
MODEL_STEP = 0.1     # model grid (model tiles, hourly fields)
TRAVEL_STEP = 0.05   # travel-time origin grid
NOWCAST_STEPS = 21   # 0..5 h every 15 min
STEP_MINUTES = 15

OUT_DIR = Path(os.environ.get("CLEARSPOT_OUT", "/data/out"))
RAW_DIR = Path(os.environ.get("CLEARSPOT_RAW", "/data/raw"))
PICTURES_DIR = Path(os.environ.get("CLEARSPOT_PICTURES", "/data/pictures"))  # one a day, posted by a person
CONTRACTS_DIR = Path(os.environ.get("CLEARSPOT_CONTRACTS", "/contracts"))


def _has(*names: str) -> bool:
    return all(os.environ.get(n, "").strip() for n in names)


@dataclass(frozen=True)
class Settings:
    has_eumetsat: bool
    has_cmems: bool
    has_cdse: bool
    has_cmsaf: bool
    has_r2: bool

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            has_eumetsat=_has("EUMETSAT_KEY", "EUMETSAT_SECRET"),
            has_cmems=_has("CMEMS_USER", "CMEMS_PASS"),
            has_cdse=_has("CDSE_USER", "CDSE_PASS"),
            has_cmsaf=_has("CMSAF_USER", "CMSAF_PASS"),
            has_r2=_has("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"),
        )
