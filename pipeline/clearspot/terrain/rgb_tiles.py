"""Terrain-RGB raster tiles (Mapbox encoding) in a PMTiles archive, from the DEM sampler."""
from __future__ import annotations

import io
from pathlib import Path

import mercantile
import numpy as np
from PIL import Image
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer

from ..tiles import tile_bounds


def encode(h_m: np.ndarray) -> np.ndarray:
    """h = -10000 + (R·65536 + G·256 + B)·0.1 → uint8 RGB."""
    v = np.clip(np.rint((np.asarray(h_m, "float64") + 10000) * 10), 0, 16_777_215).astype(np.uint32)
    return np.stack([(v >> 16) & 255, (v >> 8) & 255, v & 255], axis=-1).astype(np.uint8)


def decode(rgb: np.ndarray) -> np.ndarray:
    rgb = np.asarray(rgb, np.uint32)
    return -10000 + (rgb[..., 0] * 65536 + rgb[..., 1] * 256 + rgb[..., 2]) * 0.1


def tiles_for(tids: list[str], zmin: int, zmax: int) -> list[mercantile.Tile]:
    seen: set[tuple[int, int, int]] = set()
    for tid in tids:
        w, s, e, n = tile_bounds(tid)
        for t in mercantile.tiles(w, s, e, n, range(zmin, zmax + 1)):
            seen.add((t.z, t.x, t.y))
    return [mercantile.Tile(x, y, z) for z, x, y in sorted(seen)]


def _render(t: mercantile.Tile, sampler, size: int) -> bytes:
    b = mercantile.xy_bounds(t)
    xs = b.left + (np.arange(size) + 0.5) / size * (b.right - b.left)
    ys = b.top - (np.arange(size) + 0.5) / size * (b.top - b.bottom)
    mx, my = np.meshgrid(xs, ys)
    lon = mx / 6378137.0 * 180 / np.pi
    lat = np.degrees(2 * np.arctan(np.exp(my / 6378137.0)) - np.pi / 2)
    h = sampler.height(lat.ravel(), lon.ravel()).reshape(size, size)
    buf = io.BytesIO()
    Image.fromarray(encode(h), "RGB").save(buf, "WEBP", lossless=True, quality=100, method=4)
    return buf.getvalue()


def build(tids: list[str], sampler, out: Path | str, zmin: int = 8, zmax: int = 12, size: int = 256) -> int:
    tiles = sorted(tiles_for(tids, zmin, zmax), key=lambda t: zxy_to_tileid(t.z, t.x, t.y))
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    w_, s_, e_, n_ = (min(tile_bounds(t)[0] for t in tids), min(tile_bounds(t)[1] for t in tids),
                      max(tile_bounds(t)[2] for t in tids), max(tile_bounds(t)[3] for t in tids))
    with open(out, "wb") as f:
        w = Writer(f)
        for t in tiles:
            w.write_tile(zxy_to_tileid(t.z, t.x, t.y), _render(t, sampler, size))
        w.finalize(
            {"tile_type": TileType.WEBP, "tile_compression": Compression.NONE, "min_zoom": zmin, "max_zoom": zmax,
             "min_lon_e7": int(w_ * 1e7), "min_lat_e7": int(s_ * 1e7), "max_lon_e7": int(e_ * 1e7), "max_lat_e7": int(n_ * 1e7),
             "center_zoom": zmin, "center_lon_e7": int((w_ + e_) / 2 * 1e7), "center_lat_e7": int((s_ + n_) / 2 * 1e7)},
            {"name": "ClearSpot terrain", "attribution": "Copernicus DEM © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA",
             "encoding": "mapbox"},
        )
    return len(tiles)
