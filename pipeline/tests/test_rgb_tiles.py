import numpy as np
import pytest
from pmtiles.reader import MmapSource, Reader

from clearspot.terrain import rgb_tiles


def test_terrain_rgb_roundtrip():
    h = np.linspace(-400, 5200, 1000).astype("float32")
    assert np.abs(rgb_tiles.decode(rgb_tiles.encode(h)) - h).max() <= 0.1


def test_tiles_for_one_degree_tile_at_z12():
    import mercantile
    ts = rgb_tiles.tiles_for(["t39_32"], 12, 12)
    assert len(ts) == len(list(mercantile.tiles(32, 39, 33, 40, 12)))


def test_build_writes_readable_pmtiles(tmp_path):
    class Flat:
        def height(self, lat, lon):
            return np.full(np.broadcast(np.asarray(lat), np.asarray(lon)).shape, 850.0, "float32")
    out = tmp_path / "terrain.pmtiles"
    n = rgb_tiles.build(["t39_32"], Flat(), out, zmin=8, zmax=9, size=64)
    with open(out, "rb") as f:
        r = Reader(MmapSource(f))
        assert r.header()["max_zoom"] == 9 and n > 0
        import mercantile
        t = mercantile.tile(32.5, 39.5, 9)
        tile = r.get(9, t.x, t.y)
        assert tile is not None and tile[:4] == b"RIFF"  # WebP
