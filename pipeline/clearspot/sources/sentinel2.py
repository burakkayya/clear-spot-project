"""Sentinel-2 L2A from the Copernicus Data Space: turbidity at 20 m, for coves too narrow for the 100 m sea products. Gated on CDSE_*.

Only three small bands of the newest clear scene are fetched, never the whole 1 GB product. Red light coming back from the water
gives turbidity (Nechad et al. 2009, 665 nm); the short-wave infrared band, black over water, takes off glint and haze. L2A makes
water a little too dark (below zero over clear sea), so each scene is levelled on the official 100 m turbidity of the same day.
Checked on 14 Dec 2026 (Fethiye) and 18 Dec 2026 (Sinop): 5–7 of 100 points away from the official map, half of the time less.
"""
from __future__ import annotations

import json
import logging
import os
import tempfile
import time
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import requests

from ..config import RAW_DIR, Settings
from ..scoring.sea import from_turbidity
from . import LayerDisabled
from .cmems import Measured, offshore

log = logging.getLogger(__name__)
CATALOGUE = "https://catalogue.dataspace.copernicus.eu/odata/v1/Products"
DOWNLOAD = "https://download.dataspace.copernicus.eu/odata/v1/Products({id})"
TOKEN = "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token"
A, C = 228.1, 0.1641  # Nechad et al. 2009 as recalibrated by Dogliotti et al. 2015, 645–665 nm
OFFSHORE_M, RADIUS_M, MIN_PIXELS, MAX_CLOUD, DAYS = 150.0, 120.0, 15, 60.0, 12
MIN_REFERENCE = 50
WATER = 6  # scene classification


def available(settings: Settings) -> bool:
    return settings.has_cdse


def water_red(red: np.ndarray, swir: np.ndarray, scl: np.ndarray, offset: float = -1000.0) -> np.ndarray:
    """Red reflectance of the water itself, up to one constant per scene; NaN off the water."""
    r, s = ((b.astype(np.float32) + offset) / 10000 for b in (red, swir))
    return np.where((scl == WATER) & (red > 0) & (swir > 0), r - s, np.nan)


def to_turbidity(rho: float) -> float:
    rho = min(max(rho, 0.0), 0.12)
    return A * rho / (1 - rho / C)


def to_reflectance(fnu):
    return fnu / (A + fnu / C)


class DataSpace:
    def __init__(self, settings: Settings | None = None):
        settings = settings or Settings.from_env()
        if not available(settings):
            raise LayerDisabled("Copernicus Data Space credentials missing (CDSE_USER/CDSE_PASS)")
        self._token, self._until = "", 0.0

    def _headers(self) -> dict[str, str]:
        if time.time() > self._until:
            user = os.environ["CDSE_USER"].strip()
            user = user if "@" in user else os.environ.get("EMAIL", user).strip()  # this service signs in with the e-mail
            r = requests.post(TOKEN, timeout=30, data={"client_id": "cdse-public", "grant_type": "password", "username": user, "password": os.environ["CDSE_PASS"]})
            r.raise_for_status()
            self._token, self._until = r.json()["access_token"], time.time() + 420
        return {"Authorization": f"Bearer {self._token}"}

    def _get(self, url: str, **kw) -> requests.Response:
        for wait in (2, 5, 0):
            try:
                r = requests.get(url, timeout=120, **kw)
                if r.status_code < 500 and r.status_code != 429:
                    r.raise_for_status()
                    return r
            except requests.ConnectionError:
                if not wait:
                    raise
            time.sleep(wait)
        raise requests.HTTPError(f"{r.status_code} {url.split('?')[0]}")

    def scenes(self, lat: float, lon: float, now: datetime, days: int = DAYS) -> list[dict]:
        """Recent scenes over a point, newest first: {id, name, time, cloud}."""
        flt = (f"Collection/Name eq 'SENTINEL-2' and contains(Name,'MSIL2A') and ContentDate/Start gt {now - timedelta(days=days):%Y-%m-%dT%H:%M:%SZ} "
               f"and ContentDate/Start lt {now:%Y-%m-%dT%H:%M:%SZ} and OData.CSC.Intersects(area=geography'SRID=4326;POINT({lon:.3f} {lat:.3f})')")
        rows = self._get(CATALOGUE, params={"$filter": flt, "$orderby": "ContentDate/Start desc", "$top": 30, "$expand": "Attributes"}).json()["value"]
        out = []
        for p in rows:
            cloud = next((a["Value"] for a in p["Attributes"] if a["Name"] == "cloudCover"), 100.0)
            out.append({"id": p["Id"], "name": p["Name"], "time": pd.Timestamp(p["ContentDate"]["Start"]).tz_convert("UTC").tz_localize(None), "cloud": float(cloud)})
        return [s for s in out if s["cloud"] <= MAX_CLOUD]

    def _nodes(self, scene: dict, *path: str) -> str:
        return DOWNLOAD.format(id=scene["id"]) + "".join(f"/Nodes({p})" for p in (scene["name"], *path))

    def bands(self, scene: dict, folder: Path, names=("SCL", "B04", "B11")) -> dict[str, Path]:
        granule = self._get(self._nodes(scene, "GRANULE") + "/Nodes", headers=self._headers()).json()["result"][0]["Id"]
        where = ("GRANULE", granule, "IMG_DATA", "R20m")
        files = {f["Name"].split("_")[-2]: f["Name"] for f in self._get(self._nodes(scene, *where) + "/Nodes", headers=self._headers()).json()["result"]}
        out = {}
        for n in names:
            out[n] = folder / f"{n}.jp2"
            out[n].write_bytes(self._get(self._nodes(scene, *where, files[n]) + "/$value", headers=self._headers()).content)
        return out

    def measure(self, spots: dict[str, tuple[float, float, float]], now: datetime, reference, max_scenes: int = 3,
                cache: Path | None = None) -> dict[str, Measured]:
        """The newest clear look at the water in front of each spot. `reference(day, bounds)` → (lat, lon, FNU) arrays of the official map."""
        cache = cache or RAW_DIR / "s2"
        cache.mkdir(parents=True, exist_ok=True)
        left, out, tried = dict(spots), {}, set()
        while left and len(tried) < max_scenes:
            first = next(iter(left))
            scene = next((s for s in self.scenes(*left[first][:2], now) if s["name"] not in tried), None)
            if scene is None:
                left.pop(first)
                continue
            tried.add(scene["name"])
            path = cache / f"{scene['name'].split('.')[0]}.json"  # the answer is small; the bands are thrown away
            known = json.loads(path.read_text()) if path.exists() else {}
            if not set(left) <= set(known):
                with tempfile.TemporaryDirectory() as tmp:
                    got = sample(self.bands(scene, Path(tmp)), left, lambda bounds: reference(scene["time"], bounds))
                known |= {k: got.get(k) for k in left}
                path.write_text(json.dumps(known))
            for k in [k for k in left if known.get(k) is not None]:
                out[k] = Measured(from_turbidity(known[k]), scene["time"], 0.0, "sentinel-2")
                left.pop(k)
        return out


def sample(files: dict[str, Path], spots: dict[str, tuple[float, float, float]], reference) -> dict[str, float]:
    """Turbidity (FNU) within RADIUS_M of a point OFFSHORE_M in front of each spot; spots under cloud or off the scene are left out."""
    import rasterio
    from pyproj import Transformer
    from rasterio.warp import transform_bounds

    with rasterio.open(files["SCL"]) as scl, rasterio.open(files["B04"]) as red, rasterio.open(files["B11"]) as swir:
        rho = water_red(red.read(1), swir.read(1), scl.read(1))
        to = Transformer.from_crs(4326, red.crs, always_xy=True)
        size = red.res[0]

        def look(lat: float, lon: float, radius: float, least: int) -> float:
            n = int(radius / size)
            r, c = red.index(*to.transform(lon, lat))
            if not (n <= r < red.height - n and n <= c < red.width - n):
                return np.nan
            yy, xx = np.mgrid[-n:n + 1, -n:n + 1]
            v = rho[r - n:r + n + 1, c - n:c + n + 1][np.hypot(yy, xx) * size <= radius]
            v = v[np.isfinite(v)]
            return float(np.median(v)) if v.size >= least else np.nan

        la, lo, fnu = reference(transform_bounds(red.crs, 4326, *red.bounds))
        pick = np.linspace(0, len(fnu) - 1, min(len(fnu), 500)).astype(int) if len(fnu) else np.array([], int)
        gap = np.array([look(la[i], lo[i], 60, 15) - to_reflectance(fnu[i]) for i in pick])
        gap = gap[np.isfinite(gap)]
        if gap.size < MIN_REFERENCE:
            return {}  # nothing to level it on: no number is better than a wrong one
        level = float(np.median(gap))
        seen = {k: look(*offshore(*spot, OFFSHORE_M), RADIUS_M, MIN_PIXELS) for k, spot in spots.items()}
    return {k: to_turbidity(v - level) for k, v in seen.items() if np.isfinite(v)}
