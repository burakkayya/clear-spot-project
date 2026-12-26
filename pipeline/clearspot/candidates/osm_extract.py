"""Extract candidate places, buildings and roads from an OSM file (pbf or xml)."""
from __future__ import annotations

import math
import shutil
import subprocess
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

import osmium
from shapely import wkb
from shapely.geometry import LineString, Point
from shapely.affinity import scale

from ..tiles import tile_id

LANGS = ("en", "tr", "ru", "de", "ar", "fr", "es", "it", "zh")
DRIVABLE = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential",
            "service", "living_street", "motorway_link", "trunk_link", "primary_link", "secondary_link",
            "tertiary_link", "track"}
BUILDING_DEFAULT_H = {"house": 6.0, "detached": 6.0, "apartments": 15.0, "residential": 12.0, "commercial": 12.0,
                      "retail": 6.0, "industrial": 9.0, "garage": 3.0, "shed": 3.0, "hut": 3.0, "mosque": 15.0}
# places to sit outside: only those mapped with outdoor seating (a café without it is no sunny spot)
TERRACES = {"cafe": "cafe", "ice_cream": "cafe", "restaurant": "restaurant", "bar": "bar", "pub": "bar", "biergarten": "bar"}
TERRACE_SHOPS = ("bakery", "pastry", "coffee")
NO_SEATING = {"", "no", "none"}
_wkb = osmium.geom.WKBFactory()


@dataclass
class Candidate:
    id: str
    kind: str
    name: dict[str, str]
    lat: float
    lon: float
    area_m2: float = 0.0
    tags: dict[str, str] = field(default_factory=dict)


@dataclass
class Building:
    poly: object  # shapely Polygon/MultiPolygon (lon, lat)
    height_m: float


@dataclass
class Road:
    line: LineString  # (lon, lat)
    drivable: bool


def _area_m2(geom) -> float:
    lat0 = math.radians(geom.centroid.y)
    return scale(geom, xfact=111_320 * math.cos(lat0), yfact=110_540, origin=(0, 0)).area


def _names(tags) -> dict[str, str]:
    names = {"default": tags.get("name", "")}
    for lang in LANGS:
        v = tags.get(f"name:{lang}")
        if v:
            names[lang] = v
    return {k: v for k, v in names.items() if v}


def _kind(tags) -> str | None:
    leisure, tourism, natural = tags.get("leisure"), tags.get("tourism"), tags.get("natural")
    if leisure in ("park", "garden"):
        return leisure
    if tourism == "viewpoint":
        return "viewpoint"
    if tourism == "picnic_site":
        return "picnic"
    if natural == "peak" and tags.get("ele"):
        return "peak"
    if natural == "beach" or leisure == "beach_resort":
        return "beach"
    if natural == "bay":
        return "cove"
    if tags.get("outdoor_seating", "") not in NO_SEATING:
        return TERRACES.get(tags.get("amenity", "")) or ("cafe" if tags.get("shop") in TERRACE_SHOPS else None)
    return None


LAYER_FILTERS = {
    "candidates": ["nwr/leisure=park,garden,beach_resort", "nwr/tourism=viewpoint,picnic_site", "n/natural=peak",
                   "nwr/natural=beach,bay"],
    "cafes": ["nwr/amenity=cafe,restaurant,bar,pub,ice_cream,biergarten", "nwr/shop=bakery,pastry,coffee"],
    "buildings": ["wr/building"],
    "roads": ["w/highway"],
    "rivers": ["w/waterway=river,stream"],
    "trees": ["n/natural=tree", "w/natural=tree_row", "wr/natural=wood,scrub", "wr/landuse=forest,orchard"],
}


def prefilter(pbf: Path | str, out_dir: Path | str) -> dict[str, Path]:
    """Split a big extract into small per-layer files with osmium-tool (C++, fast)."""
    pbf, out_dir = Path(pbf), Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    out = {}
    for layer, filters in LAYER_FILTERS.items():
        target = out_dir / f"{layer}.osm.pbf"
        if not target.exists() or target.stat().st_mtime < pbf.stat().st_mtime:
            subprocess.run(["osmium", "tags-filter", str(pbf), *filters, "-o", str(target), "--overwrite"], check=True,
                           capture_output=True)
        out[layer] = target
    return out


def clip(pbf: Path | str, bbox: tuple[float, float, float, float], out: Path | str) -> Path:
    """Cut a (lon_min, lat_min, lon_max, lat_max) box out of an OSM file."""
    out = Path(out)
    w, s_, e, n = bbox
    subprocess.run(["osmium", "extract", "-b", f"{w},{s_},{e},{n}", str(pbf), "-o", str(out), "--overwrite"], check=True,
                   capture_output=True)
    return out


def extract(path: Path | str, tiles: list[str]) -> dict[str, list[Candidate]]:
    wanted = set(tiles)
    out: dict[str, list[Candidate]] = {t: [] for t in tiles}
    fp = osmium.FileProcessor(str(path)).with_locations("sparse_mem_array").with_areas()
    for obj in fp:
        tags = obj.tags
        kind = _kind(tags)
        if kind is None:
            continue
        if obj.is_node():
            lat, lon, area, oid = obj.location.lat, obj.location.lon, 0.0, f"osm-n{obj.id}"
        elif obj.is_area():
            try:
                geom = wkb.loads(_wkb.create_multipolygon(obj), hex=True)
            except Exception:
                continue
            c = geom.representative_point()
            if tile_id(c.y, c.x) not in wanted:
                continue
            lat, lon, area = c.y, c.x, _area_m2(geom)
            oid = f"osm-{'w' if obj.from_way() else 'r'}{obj.orig_id()}"
        else:
            continue
        tid = tile_id(lat, lon)
        if tid in wanted:
            out[tid].append(Candidate(oid, kind, _names(tags), lat, lon, area, dict(tags)))
    return out


class _Near:
    """Coarse grid index answering 'is this point within r of any target'."""

    def __init__(self, points: list[tuple[float, float]], radius_m: float):
        self.cell = max(radius_m / 111_000, 0.002)
        self.r2 = (radius_m / 111_000) ** 2 * 1.2
        self.grid = defaultdict(list)
        for lat, lon in points:
            self.grid[(int(lat // self.cell), int(lon // self.cell))].append((lat, lon))

    def near(self, lat: float, lon: float) -> bool:
        ci, cj = int(lat // self.cell), int(lon // self.cell)
        coslat = math.cos(math.radians(lat))
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for plat, plon in self.grid.get((ci + di, cj + dj), ()):
                    if (plat - lat) ** 2 + ((plon - lon) * coslat) ** 2 <= self.r2:
                        return True
        return False


def _height(tags) -> float:
    for key in ("height", "building:height"):
        v = tags.get(key)
        if v:
            try:
                return float(v.replace("m", "").strip())
            except ValueError:
                pass
    lv = tags.get("building:levels")
    if lv:
        try:
            return float(lv) * 3.2
        except ValueError:
            pass
    return BUILDING_DEFAULT_H.get(tags.get("building", ""), 8.0)


def buildings(path: Path | str, points: list[tuple[float, float]], radius_m: float = 250) -> list[Building]:
    idx = _Near(points, radius_m)
    out = []
    for obj in osmium.FileProcessor(str(path)).with_locations("sparse_mem_array").with_areas().with_filter(osmium.filter.KeyFilter("building")):
        if not obj.is_area():
            continue
        try:
            geom = wkb.loads(_wkb.create_multipolygon(obj), hex=True)
        except Exception:
            continue
        c = geom.centroid
        if idx.near(c.y, c.x):
            out.append(Building(geom, _height(obj.tags)))
    return out


def roads(path: Path | str, points: list[tuple[float, float]], radius_m: float = 1600, key: str = "highway") -> list[Road]:
    """Lines tagged `key` near any point; `drivable` only meaningful for highways."""
    idx = _Near(points, radius_m)
    out = []
    for obj in osmium.FileProcessor(str(path)).with_locations("sparse_mem_array").with_filter(osmium.filter.KeyFilter(key)):
        if not obj.is_way():
            continue
        coords = [(n.lon, n.lat) for n in obj.nodes if n.location.valid()]
        if len(coords) < 2 or not any(idx.near(lat, lon) for lon, lat in coords[:: max(1, len(coords) // 8)] + coords[-1:]):
            continue
        out.append(Road(LineString(coords), obj.tags.get("highway") in DRIVABLE))
    return out


TREE_CROWN_M = 4.0
TREE_ROW_M = 3.0


def trees(path: Path | str, points: list[tuple[float, float]], radius_m: float = 60) -> list:
    """Shade-giving geometries (lon/lat) near any point: single trees as 4 m crowns, tree rows as 3 m strips, woods/forests."""
    idx = _Near(points, radius_m)
    out = []
    fp = osmium.FileProcessor(str(path)).with_locations("sparse_mem_array").with_areas()
    for obj in fp:
        tags = obj.tags
        try:
            if obj.is_node() and tags.get("natural") == "tree":
                if idx.near(obj.location.lat, obj.location.lon):
                    out.append(Point(obj.location.lon, obj.location.lat).buffer(TREE_CROWN_M / 111_000, 8))
            elif obj.is_way() and tags.get("natural") == "tree_row":
                line = LineString([(n.lon, n.lat) for n in obj.nodes])
                c = line.centroid
                if idx.near(c.y, c.x):
                    out.append(line.buffer(TREE_ROW_M / 111_000, 4))
            elif obj.is_area():
                geom = wkb.loads(_wkb.create_multipolygon(obj), hex=True)
                c = geom.representative_point()
                if idx.near(c.y, c.x) or any(idx.near(y, x) for x, y in list(geom.envelope.exterior.coords)[:4]):
                    out.append(geom)
        except Exception:
            continue
    return out
