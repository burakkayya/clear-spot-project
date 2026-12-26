import math

import numpy as np
import pytest
import rasterio
from rasterio.transform import from_origin
from shapely.geometry import box

from clearspot.candidates.osm_extract import Building
from clearspot.terrain import dem, horizon, shelter

# cone summit 2 km from (39.0, 32.0) along bearing 92.5° (centre of horizon bin 18)
CLAT = 39.0 + 2000 * math.cos(math.radians(92.5)) / 110_540
CLON = 32.0 + 2000 * math.sin(math.radians(92.5)) / (111_320 * math.cos(math.radians(39.0)))


@pytest.fixture
def cone_tif(tmp_path):
    res = 0.0005
    lats = 39.1 - (np.arange(400) + 0.5) * res
    lons = 31.9 + (np.arange(400) + 0.5) * res
    la, lo = np.meshgrid(lats, lons, indexing="ij")
    dist = np.hypot((la - CLAT) * 110_540, (lo - CLON) * 111_320 * math.cos(math.radians(39.0)))
    h = np.clip(500 - dist * 0.5, 0, None).astype("float32")
    path = tmp_path / "cone.tif"
    with rasterio.open(path, "w", driver="GTiff", height=400, width=400, count=1, dtype="float32", crs="EPSG:4326",
                       transform=from_origin(31.9, 39.1, res, res)) as f:
        f.write(h, 1)
    return path


def test_sampler_reads_heights(cone_tif):
    s = dem.Sampler([cone_tif])
    assert abs(float(s.height(np.array([CLAT]), np.array([CLON]))[0]) - 500) < 15
    assert float(s.height(np.array([45.0]), np.array([10.0]))[0]) == 0.0  # outside → sea level


def test_horizon_sees_the_hill(cone_tif):
    h = horizon.profile(dem.Sampler([cone_tif]), 39.0, 32.0, radius_m=8000)
    assert len(h) == 72
    assert abs(h[18] - 14.0) <= 1.0
    assert h[54] < 2.0


def test_shelter_from_building_to_the_north(cone_tif):
    s = dem.Sampler([cone_tif])
    lat, lon = 39.05, 31.95  # flat corner of the synthetic DEM
    d = 40 / 110_540
    b = Building(box(lon - 0.0002, lat + d, lon + 0.0002, lat + d + 0.0001), 20.0)
    out = shelter.sectors(s, [b], lat, lon)
    assert len(out) == 12 and out[0] >= 40 and out[6] == 0


def test_dem_url():
    assert dem.tile_url(39, 32).endswith("Copernicus_DSM_COG_10_N39_00_E032_00_DEM/Copernicus_DSM_COG_10_N39_00_E032_00_DEM.tif")


@pytest.mark.network
def test_real_dem_ankara_castle():
    s = dem.Sampler(dem.ensure_tiles(["t39_32"]))
    assert abs(float(s.height(np.array([39.9410]), np.array([32.8644]))[0]) - 980) < 40


def test_a_tall_building_to_the_south_raises_the_horizon_there():
    from shapely.geometry import box

    from clearspot.candidates.osm_extract import Building
    from clearspot.terrain.horizon import with_buildings
    lat, lon = 39.9, 32.86
    kx, ky = 111_320 * 0.7672, 110_540
    south = Building(box(lon - 20 / kx, lat - 40 / ky, lon + 20 / kx, lat - 20 / ky), 21.2)  # 20 m away, 20 m above the eyes
    hz = with_buildings([1.0] * 72, lat, lon, [south])
    assert 43 <= hz[36] <= 46  # due south: 45 degrees
    assert hz[0] == 1.0 and hz[18] == 1.0  # north and east stay open
    assert with_buildings([1.0] * 72, lat, lon, []) == [1.0] * 72


def test_the_building_a_place_stands_in_does_not_wall_it_up():
    from shapely.geometry import box

    from clearspot.candidates.osm_extract import Building
    from clearspot.terrain.horizon import with_buildings
    own = Building(box(32.8599, 39.8999, 32.8601, 39.9001), 10.0)
    assert with_buildings([2.0] * 72, 39.9, 32.86, [own]) == [2.0] * 72
