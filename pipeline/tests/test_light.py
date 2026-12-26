"""City light: satellite radiance → brightness of the night sky overhead."""
import json

import numpy as np
import pytest

from clearspot.export.encode import decode
from clearspot.export.light import build_light_tile
from clearspot.scoring.skyglow import SkyGlow, artificial_ratio, to_mag


def test_sky_without_lights_is_naturally_dark_and_light_fades_with_distance():
    grid = np.zeros((401, 401), "float32")
    assert to_mag(artificial_ratio(grid)).min() == pytest.approx(22.0)
    grid[195:206, 195:206] = 60.0  # an 11 km town
    mag = to_mag(artificial_ratio(grid))
    centre, near, far = mag[200, 200], mag[200, 220], mag[200, 280]
    assert centre < 18.6 and 21.5 < near < 21.95 < far <= 22.0  # Walker's law: about +14 % overhead, 20 km from such a town


def test_tile_puts_the_glow_where_the_city_is():
    from rasterio.transform import from_origin

    step = 1 / 240
    rad = np.zeros((round(9 / step), round(11 / step)), "float32")
    top, left = 44.0, 27.0
    r, c = int((top - 39.93) / step), int((32.85 - left) / step)
    rad[r - 15:r + 15, c - 15:c + 15] = 60.0
    glow = SkyGlow(rad, from_origin(left, top, step, step), "EPSG:4326", (32.0, 39.0, 33.0, 40.0))
    tile = build_light_tile("t39_32", glow, "test")
    mag = 16 + decode(tile["skyMag"], np.uint8).reshape(50, 50) / 40
    i, j = np.unravel_index(mag.argmin(), mag.shape)
    assert abs(39 + (i + 0.5) * 0.02 - 39.93) < 0.05 and abs(32 + (j + 0.5) * 0.02 - 32.85) < 0.05  # south-to-north rows
    assert mag.min() < 18.7 and mag[2, 2] > 21.5


@pytest.mark.network
def test_model_matches_the_published_share_of_turkey_under_each_brightness():
    """Falchi et al. 2016, table 2: 25.7 % of Türkiye's area above 87 µcd/m² of artificial light, 2.2 % above 688."""
    from clearspot.config import OUT_DIR
    from clearspot.scoring.skyglow import SINCE_ATLAS
    from clearspot.tiles import tile_bounds, turkey_tiles
    import gzip

    inner = [t for t in turkey_tiles() if 37 <= tile_bounds(t)[1] <= 39 and 29 <= tile_bounds(t)[0] <= 41]
    vals = [decode(json.loads(gzip.decompress((OUT_DIR / f"v1/light/{t}.json.gz").read_bytes()))["skyMag"], np.uint8) for t in inner]
    ratio = 10 ** ((22 - (16 + np.concatenate(vals) / 40)) / 2.5) - 1
    ratio /= SINCE_ATLAS  # back to the atlas year
    assert 0.12 < (ratio * 174 > 87).mean() < 0.35 and 0.008 < (ratio * 174 > 688).mean() < 0.04
