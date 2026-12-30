"""Heights for the buildings OpenStreetMap has none for: measured from shadows (shadows.py), turned into floors by a small model.

The model (heights.npz) learned from Ankara buildings whose floors are mapped; tools/fit_heights.py teaches it and says how good it is.
The result goes into the OSM file itself as `height`, so the map tiles, the 3D scene, shade and wind shelter all see the same city.
"""
from __future__ import annotations

import json
import logging
import shutil
import subprocess
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from datetime import datetime
from functools import lru_cache
from pathlib import Path

import numpy as np
import osmium
import shapely
from shapely import STRtree, wkb

from . import shadows

log = logging.getLogger("clearspot.heights")
FILE = Path(__file__).with_name("heights.npz")
FLOOR_M, ROOF_M = 3.0, 1.5
KINDS = ("apartments", "yes", "residential", "house", "commercial", "school")
MEASURED_KINDS = {*KINDS, "office", "hotel", "dormitory", "retail", "hospital", "university", "public", "government", "detached", "terrace"}
MIN_AREA_M2 = 100.0  # smaller than a pixel: a shed or a kiosk
CHUNK = 0.1          # degrees read at once
MIN_BUILDINGS = 40   # per chunk worth the pictures
MARGIN = 0.004       # shadows and neighbours just outside a chunk
TILES = ("t39_32", "t40_32")  # where it was taught and scored. On Muğla's two-floor houses it is worse than no measuring at all
UNSEEN_FLOORS = 6    # taller than this without any shade behind it: a guess, not a measurement
SCHOOL_FLOORS = 5
MARK = "height:source"


@dataclass
class Footprint:
    key: str          # w123 / r123
    kind: str
    poly: object      # lon, lat
    floors: float | None
    known: bool       # has a height or floors in OSM


def _number(v: str | None) -> float | None:
    try:
        return float(v.replace("m", "").strip()) if v else None
    except ValueError:
        return None


def footprints(path: Path | str) -> list[Footprint]:
    make, out = osmium.geom.WKBFactory(), []
    for o in osmium.FileProcessor(str(path)).with_locations("sparse_mem_array").with_areas().with_filter(osmium.filter.KeyFilter("building")):
        if not o.is_area():
            continue
        try:
            geom = wkb.loads(make.create_multipolygon(o), hex=True)
        except Exception:
            continue
        floors = _number(o.tags.get("building:levels"))
        ours = o.tags.get(MARK) == "shadow"  # from an earlier run: measure again
        known = floors is not None or not ours and ( _number(o.tags.get("height")) is not None or _number(o.tags.get("building:height")) is not None)
        out.append(Footprint(f"{'w' if o.from_way() else 'r'}{o.orig_id()}", o.tags.get("building"), geom, floors, known))
    return out


def chunks(items: list[Footprint]) -> dict[tuple[float, float, float, float], list[int]]:
    """Squares with enough buildings to measure: box (with margin) → indices of the buildings inside it."""
    cells = defaultdict(list)
    c = shapely.centroid(np.array([f.poly for f in items], dtype=object))
    for k, (x, y) in enumerate(zip(shapely.get_x(c), shapely.get_y(c))):
        cells[(int(np.floor(x / CHUNK + 1e-9)), int(np.floor(y / CHUNK + 1e-9)))].append(k)
    return {(i * CHUNK - MARGIN, j * CHUNK - MARGIN, (i + 1) * CHUNK + MARGIN, (j + 1) * CHUNK + MARGIN): ks for (i, j), ks in sorted(cells.items())}


def measurable(f: Footprint, area: float) -> bool:
    return f.kind in MEASURED_KINDS and area >= MIN_AREA_M2


def table(items: list[Footprint], ks: list[int], looks: shadows.Looks, wanted) -> tuple[list[int], np.ndarray]:
    """Model inputs for the buildings of a chunk that `wanted(footprint)` picks."""
    from rasterio.warp import transform

    def metres(c):
        return np.c_[tuple(transform("EPSG:4326", looks.crs, c[:, 0], c[:, 1]))]

    polys = shapely.transform(np.array([items[k].poly for k in ks], dtype=object), metres)
    tree = STRtree(polys)
    rows = [n for n, k in enumerate(ks) if measurable(items[k], polys[n].area) and wanted(items[k])]
    x = [shadows.features(n, polys, looks, tree) + [float(items[ks[n]].kind == kind) for kind in KINDS] for n in rows]
    return [ks[n] for n in rows], np.array(x, dtype=float).reshape(len(rows), len(shadows.FEATURES) + len(KINDS))


@lru_cache(1)
def _model() -> dict[str, np.ndarray]:
    with np.load(FILE) as f:
        return {k: f[k] for k in f.files}


def floors(x: np.ndarray, model: dict | None = None) -> np.ndarray:
    """Floors for rows of FEATURES + KINDS. Every tree is complete: node n has children 2n+1 (≤ limit or unknown) and 2n+2."""
    m = model or _model()
    row, total = np.arange(len(x)), np.full(len(x), float(m["base"]))
    depth = int(np.log2(m["value"].shape[1]))
    for feature, limit, value in zip(m["feature"], m["limit"], m["value"]):
        node = np.zeros(len(x), int)
        for _ in range(depth):
            node = 2 * node + 1 + (x[row, feature[node]] > limit[node])
        total += value[node - (2 ** depth - 1)]
    return np.exp(total)


def sensible(x: np.ndarray, said: np.ndarray) -> np.ndarray:
    """What the model said, NaN where the pictures do not bear it out."""
    seen = np.nanmax(np.nan_to_num(x[:, [shadows.FEATURES.index(f"height_{c}") for c in shadows.CUTS]]), axis=1) > 0
    school = x[:, len(shadows.FEATURES) + KINDS.index("school")] > 0
    out = np.where(school, np.minimum(said, SCHOOL_FLOORS), said)
    return np.where(~seen & (out > UNSEEN_FLOORS), np.nan, out)


def _chunk(job) -> dict[str, float] | None:
    box, items, now = job
    looks = shadows.fetch(box, now)
    if looks is None:
        return None
    found, x = table(items, list(range(len(items))), looks, lambda f: not f.known)
    said = sensible(x, floors(x)) if found else []
    return {items[k].key: round(float(v) * FLOOR_M + ROOF_M, 1) for k, v in zip(found, said) if np.isfinite(v)}


def measure(buildings: Path | str, now: datetime, workers: int = 3) -> dict[str, float]:
    """OSM key → height (m) for the buildings of an OSM file that have none."""
    items, out = footprints(buildings), {}
    jobs = [(box, [items[k] for k in ks], now) for box, ks in chunks(items).items()
            if sum(not items[k].known and items[k].kind in MEASURED_KINDS for k in ks) >= MIN_BUILDINGS]
    if not jobs:
        return out
    with ProcessPoolExecutor(workers) as pool:
        for (box, *_), got in zip(jobs, pool.map(_chunk, jobs)):
            if got is None:
                log.warning("%s: no clear low-sun pictures, heights stay unknown", box)
                continue
            out |= got
            log.info("%.1f, %.1f: %d heights", box[1] + MARGIN, box[0] + MARGIN, len(got))
    return out


def write(heights: dict[str, float], buildings: Path, targets: list[Path]) -> None:
    """Add `height` to the measured buildings of each target file (in place)."""
    change = Path(buildings).with_name("heights.osc")
    change.unlink(missing_ok=True)
    with osmium.SimpleWriter(str(change)) as w:
        for o in osmium.FileProcessor(str(buildings), osmium.osm.WAY | osmium.osm.RELATION):
            h = heights.get(f"{'w' if o.is_way() else 'r'}{o.id}")
            ours = o.tags.get(MARK) == "shadow"
            if h is None and not ours:
                continue
            tags = {k: v for k, v in dict(o.tags).items() if not (ours and k in ("height", MARK))}
            w.add(o.replace(tags=tags if h is None else {**tags, "height": str(h), MARK: "shadow"}))
    for t in targets:
        part = t.with_name("part-" + t.name)
        subprocess.run(["osmium", "apply-changes", str(t), str(change), "-o", str(part), "--overwrite"], check=True, capture_output=True)
        shutil.copystat(t, part)  # same age as before: the other layers cut from it are still good
        part.replace(t)


def save(path: Path, heights: dict[str, float]) -> None:
    path.write_text(json.dumps(heights, separators=(",", ":")))
