"""How tall a building is, from the length of its shadow in free Sentinel-2 pictures (10 m, a new one every few days).

Most buildings in OpenStreetMap carry no height, so towers would stand in the 3D scene as low boxes. In autumn and winter the sun
over Türkiye is 25–40° high when the satellite passes: a 60 m tower throws a 70–130 m shadow. For every pixel down-sun of a
building we know how tall the building must be to darken it; comparing that with how dark the pixel is gives the height.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import requests
import shapely
from shapely import STRtree

from ..config import RAW_DIR

SEARCH = "https://earth-search.aws.element84.com/v1/search"  # open catalogue of the Copernicus pictures, no account
LOW_SUN, HIGH_SUN = 40.0, 62.0  # degrees: long shadows, and hardly any
LOW_N, HIGH_N = 6, 4
UNUSABLE = (0, 1, 8, 9, 10, 11)  # scene classes: no data, broken, clouds, snow
KEEP_DAYS = 25  # cut-outs on disk: a broken run goes on where it stopped, the next month starts afresh
PIXEL = 10.0
TALLEST = 200.0
EDGES = np.array([0, 6, 12, 18, 25, 33, 42, 52, 65, 80, 100, 125, 160, 200.0])  # needed height, m
CUTS = (0.35, 0.45, 0.55)  # how much darker than usual counts as shade
FEATURES = [*(f"dark_{int(a)}" for a in EDGES[:-1]), *(f"{k}_{c}" for c in CUTS for k in ("height", "sure")),
            "area", "short", "long", "compact", "around", "built", "pixels"]


@dataclass
class Look:
    """One low-sun picture: brightness of each pixel against the same pixel under a high sun."""
    ratio: np.ndarray
    elevation: float
    azimuth: float


@dataclass
class Looks:
    looks: list[Look]
    left: float
    top: float
    crs: str


def _search(box, now: datetime, max_cloud: float = 12) -> list[dict]:
    body = {"collections": ["sentinel-2-c1-l2a"], "bbox": list(box), "limit": 250, "query": {"eo:cloud_cover": {"lt": max_cloud}},
            "datetime": f"{now - timedelta(days=600):%Y-%m-%dT00:00:00Z}/{now:%Y-%m-%dT00:00:00Z}"}
    r = requests.post(SEARCH, json=body, timeout=60)
    r.raise_for_status()
    return r.json()["features"]


def pick(features: list[dict]) -> tuple[list[dict], list[dict]]:
    """The newest pictures with a low sun and with a high sun, of one satellite tile."""
    tiles = {}
    for f in features:
        tiles.setdefault(f["properties"]["grid:code"], []).append(f)
    if not tiles:
        return [], []
    mine = sorted(max(tiles.values(), key=len), key=lambda f: f["properties"]["datetime"])
    el = [f["properties"]["view:sun_elevation"] for f in mine]
    return [f for f, e in zip(mine, el) if e < LOW_SUN][-LOW_N:], [f for f, e in zip(mine, el) if e > HIGH_SUN][-HIGH_N:]


def fetch(box: tuple[float, float, float, float], now: datetime) -> Looks | None:
    """Cut-outs of (lon_min, lat_min, lon_max, lat_max) from the open archive, kept on disk for a while."""
    kept = RAW_DIR / "shadows" / ("_".join(f"{v:.3f}" for v in box) + ".npz")
    if kept.exists() and now.timestamp() - kept.stat().st_mtime < KEEP_DAYS * 86400:
        return _load(kept)
    got = _fetch(box, now)
    if got:
        kept.parent.mkdir(parents=True, exist_ok=True)
        q = np.stack([x.ratio for x in got.looks])
        part = kept.with_name("part-" + kept.name)
        np.savez_compressed(part, ratio=np.where(np.isfinite(q), np.clip(q * 100, 0, 250), 255).astype("u1"), sun=[(x.elevation, x.azimuth) for x in got.looks],
                            corner=(got.left, got.top), crs=got.crs)
        part.replace(kept)
    return got


def _load(path: Path) -> Looks:
    with np.load(path) as f:
        q = f["ratio"].astype("f4")
        q[q == 255] = np.nan
        return Looks([Look(a / 100, float(e), float(z)) for a, (e, z) in zip(q, f["sun"])], *map(float, f["corner"]), str(f["crs"]))


def _fetch(box: tuple[float, float, float, float], now: datetime) -> Looks | None:
    import rasterio
    from rasterio.warp import transform_bounds
    from rasterio.windows import from_bounds

    w, s, e, n = box
    inside = [f for f in _search(box, now) if f["bbox"][0] <= w and f["bbox"][1] <= s and f["bbox"][2] >= e and f["bbox"][3] >= n]
    low, high = pick(inside)
    if len(low) < 3 or len(high) < 2:
        return None

    def read(job):
        f, band = job
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY=6, GDAL_HTTP_RETRY_DELAY=2, GDAL_HTTP_TIMEOUT=90), \
                rasterio.open(f["assets"][band]["href"]) as d:
            x0, y0, x1, y1 = (round(v / 20) * 20 for v in transform_bounds("EPSG:4326", d.crs, *box))  # both grids share these lines
            shape = (int((y1 - y0) / PIXEL), int((x1 - x0) / PIXEL))
            a = d.read(1, window=from_bounds(x0, y0, x1, y1, d.transform), out_shape=shape, boundless=True, fill_value=0)
            off = (f["assets"][band].get("raster:bands") or [{}])[0].get("offset") or 0.0
            return a if band == "scl" else np.clip(a * 1e-4 + off, 1e-3, None).astype("f4"), x0, y1, str(d.crs)

    jobs = [(f, b) for f in low + high for b in ("red", "nir", "scl")]
    with ThreadPoolExecutor(8) as pool:
        got = list(pool.map(read, jobs))
    shots = []
    for k in range(0, len(got), 3):
        red, nir, scl = (g[0] for g in got[k:k + 3])
        bad = np.isin(scl, UNUSABLE)
        shots.append((np.where(bad, np.nan, red), np.where(bad, np.nan, nir)))
    with np.errstate(all="ignore"):
        usual = [np.nanmedian(np.stack([x[b] for x in shots[len(low):]]), 0) for b in (0, 1)]
        looks = []
        for f, (red, nir) in zip(low, shots):
            q = np.sqrt(red / usual[0] * nir / usual[1])
            if np.isfinite(q).mean() > 0.5:
                looks.append(Look(q / np.nanmedian(q), f["properties"]["view:sun_elevation"], f["properties"]["view:sun_azimuth"]))
    return Looks(looks, got[0][1], got[0][2], got[0][3]) if len(looks) >= 3 else None


def reach(poly, looks: Looks, roofs: STRtree | None = None) -> tuple[np.ndarray, np.ndarray]:
    """For every pixel the building's shadow could fall on: the height it would take, and how dark the pixel is (1 = black)."""
    if poly.geom_type == "MultiPolygon":
        poly = max(poly.geoms, key=lambda p: p.area)
    c = np.asarray(poly.exterior.coords)
    need, dark = [], []
    for look in looks.looks:
        az, tan = np.radians(look.azimuth), np.tan(np.radians(look.elevation))
        sx, sy, far = np.sin(az), np.cos(az), TALLEST / tan  # (sx, sy) points at the sun
        rows, cols = look.ratio.shape
        x0, y0, x1, y1 = poly.bounds
        x0, x1 = min(x0, x0 - sx * far), max(x1, x1 - sx * far)
        y0, y1 = min(y0, y0 - sy * far), max(y1, y1 - sy * far)
        j0, j1 = max(0, int((x0 - looks.left) / PIXEL)), min(cols, int((x1 - looks.left) / PIXEL) + 1)
        i0, i1 = max(0, int((looks.top - y1) / PIXEL)), min(rows, int((looks.top - y0) / PIXEL) + 1)
        if j1 <= j0 or i1 <= i0:
            continue
        j, i = (a.ravel() for a in np.meshgrid(np.arange(j0, j1), np.arange(i0, i1)))
        x, y = looks.left + PIXEL * (j + 0.5), looks.top - PIXEL * (i + 0.5)
        across, along = x * sy - y * sx, x * sx + y * sy
        ca, cl = c[:, 0] * sy - c[:, 1] * sx, c[:, 0] * sx + c[:, 1] * sy
        pad = min(3.0, (ca.max() - ca.min()) * 0.2)  # pixels at the shadow's sides are half in the sun
        ok = (across > ca.min() + pad) & (across < ca.max() - pad) & np.isfinite(look.ratio[i, j])
        if not ok.any():
            continue
        x, y, across, along, q = x[ok], y[ok], across[ok][:, None], along[ok][:, None], look.ratio[i[ok], j[ok]]
        a, b, la, lb = ca[:-1], ca[1:], cl[:-1], cl[1:]
        cross = ((a <= across) & (b > across)) | ((b <= across) & (a > across))
        wall = np.where(cross, la + (across - a) / np.where(a == b, 1e-9, b - a) * (lb - la), -np.inf)
        ahead = wall >= along
        gap = np.where(ahead, wall, np.inf).min(1) - along[:, 0]  # to the wall the sun would have to pass over
        ok = np.isfinite(gap) & (gap > 4) & (ahead.sum(1) % 2 == 0)  # not the building's own roof
        if roofs is not None and ok.any():
            on = np.zeros(len(x), bool)
            on[roofs.query(shapely.points(x, y), predicate="within")[0]] = True
            ok &= ~on
        need.append(gap[ok] * tan)
        dark.append(np.clip(1 - q[ok], -1, 1))
    return (np.concatenate(need), np.concatenate(dark)) if need else (np.zeros(0), np.zeros(0))


def features(k: int, polys: np.ndarray, looks: Looks, tree: STRtree) -> list[float]:
    """What FEATURES names, for building k (all in metres)."""
    p = polys[k]
    need, dark = reach(p, looks, tree)
    ok = need <= TALLEST
    need, dark = need[ok], dark[ok]
    out = []
    for a, b in zip(EDGES[:-1], EDGES[1:]):
        z = (need >= a) & (need < b)
        out.append(float(dark[z].mean()) if z.any() else np.nan)
    order = np.argsort(need)
    for cut in CUTS:
        if len(need) < 4:
            out += [np.nan, 0.0]
            continue
        total = np.cumsum(np.clip((dark[order] - cut) / 0.2, -1, 1))  # most shade inside, most sun outside
        j = int(np.argmax(total))
        out += [float(need[order][j]), float(total[j])] if total[j] > 0 else [0.0, float(total[j])]
    frame = shapely.minimum_rotated_rectangle(p)
    c = np.asarray(frame.exterior.coords) if frame.geom_type == "Polygon" else np.zeros((5, 2))
    sides = sorted([float(np.hypot(*(c[1] - c[0]))), float(np.hypot(*(c[2] - c[1])))])
    near = tree.query(p.buffer(100))
    return out + [p.area, *sides, p.area / max(p.length, 1), len(near), sum(polys[j].area for j in near) / 31_400, len(need)]
