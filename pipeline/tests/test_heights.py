import os

import numpy as np
import osmium
import pytest
import shapely
import shapely.affinity
from shapely import STRtree, box

from clearspot.buildings import heights, shadows
from clearspot.candidates.osm_extract import buildings

BASE = (500_000.0, 4_400_000.0)


def city(towers, elevations=((25, 165), (30, 160), (36, 157)), size=120):
    """Pictures of a bright plain with towers (polygon, height): shade is 0.35 of the usual light."""
    left, top = BASE[0] - 600, BASE[1] + 600
    x, y = np.meshgrid(left + 10 * (np.arange(size) + 0.5), top - 10 * (np.arange(size) + 0.5))
    looks = []
    for el, az in elevations:
        q = np.ones((size, size))
        for poly, h in towers:
            d = h / np.tan(np.radians(el))
            shade = shapely.union_all([shapely.affinity.translate(poly, -np.sin(np.radians(az)) * d * t, -np.cos(np.radians(az)) * d * t) for t in np.linspace(0, 1, 60)])
            q[shapely.contains_xy(shade, x, y)] = 0.35
        looks.append(shadows.Look(q, el, az))
    return shadows.Looks(looks, left, top, "EPSG:32636")


def at(dx, dy, w=30, d=25):
    return box(BASE[0] + dx, BASE[1] + dy, BASE[0] + dx + w, BASE[1] + dy + d)


@pytest.mark.parametrize("h", [30, 60, 90])
def test_a_towers_shadow_tells_its_height(h):
    polys = np.array([at(0, 0)], dtype=object)
    f = dict(zip(shadows.FEATURES, shadows.features(0, polys, city([(polys[0], h)]), STRtree(polys))))
    assert f["height_0.45"] == pytest.approx(h, abs=8)


def test_a_building_without_a_shadow_is_low():
    polys = np.array([at(0, 0), at(-300, 200)], dtype=object)
    f = dict(zip(shadows.FEATURES, shadows.features(0, polys, city([(polys[1], 60)]), STRtree(polys))))
    assert f["height_0.45"] == 0


def test_picks_the_newest_pictures_of_one_satellite_tile():
    def shot(day, sun, tile="A"):
        return {"properties": {"grid:code": tile, "datetime": f"2026-{day}T09:00:00Z", "view:sun_elevation": sun}}
    low, high = shadows.pick([shot("12-18", 25), shot("06-20", 70), shot("01-20", 27), shot("04-01", 50), shot("12-19", 25, "B")])
    assert [f["properties"]["datetime"][5:10] for f in low] == ["01-20", "12-18"]
    assert len(high) == 1


def test_the_model_ships_and_reads_a_tower_as_taller_than_a_house():
    polys = np.array([at(0, 0)], dtype=object)
    x = [shadows.features(0, polys, city([(polys[0], h)]), STRtree(polys)) + [1.0] + [0.0] * (len(heights.KINDS) - 1) for h in (9, 60)]
    low, tall = heights.floors(np.array(x))
    assert low < 8 < 11 < tall


def osm(path):
    nodes = "".join(f'<node id="{i}" version="1" lat="{la}" lon="{lo}"/>' for i, (la, lo) in enumerate(
        [(39.9, 32.8), (39.9, 32.8004), (39.9003, 32.8004), (39.9003, 32.8)], 1))
    ring = "".join(f'<nd ref="{i}"/>' for i in (1, 2, 3, 4, 1))
    path.write_text(f'<osm version="0.6">{nodes}<way id="7" version="2">{ring}<tag k="building" v="apartments"/></way>'
                    f'<way id="8" version="1">{ring}<tag k="building" v="yes"/><tag k="building:levels" v="4"/></way></osm>')
    return path


def test_heights_go_into_the_osm_file_and_mapped_floors_stay(tmp_path):
    src = osm(tmp_path / "b.osm")
    os.utime(src, (1000, 1000))
    items = {f.key: f for f in heights.footprints(src)}
    assert not items["w7"].known and items["w8"].known and items["w8"].floors == 4
    heights.write({"w7": 61.5}, src, [src])
    assert src.stat().st_mtime == 1000  # or every layer would be cut again
    tags = {o.id: dict(o.tags) for o in osmium.FileProcessor(str(src), osmium.osm.WAY)}
    assert tags[7] == {"building": "apartments", "height": "61.5", "height:source": "shadow"}
    assert tags[8] == {"building": "yes", "building:levels": "4"}
    assert sorted(b.height_m for b in buildings(src, [(39.9001, 32.8002)])) == [pytest.approx(12.8), 61.5]


def test_measures_only_where_there_are_enough_buildings(tmp_path, monkeypatch):
    monkeypatch.setattr(shadows, "fetch", lambda *a: pytest.fail("no pictures needed for a lone building"))
    assert heights.measure(osm(tmp_path / "b.osm"), None) == {}


def test_a_second_run_measures_again_and_takes_back_what_it_no_longer_believes(tmp_path):
    src = osm(tmp_path / "b.osm")
    heights.write({"w7": 61.5}, src, [src])
    assert not {f.key: f for f in heights.footprints(src)}["w7"].known
    heights.write({}, src, [src])
    assert {o.id: dict(o.tags) for o in osmium.FileProcessor(str(src), osmium.osm.WAY)}[7] == {"building": "apartments"}


def test_no_tower_without_shade_behind_it_and_no_ten_floor_school():
    x = np.zeros((3, len(shadows.FEATURES) + len(heights.KINDS)))
    x[1:, shadows.FEATURES.index("height_0.45")] = 40
    x[2, len(shadows.FEATURES) + heights.KINDS.index("school")] = 1
    said = heights.sensible(x, np.array([10.0, 10.0, 10.0]))
    assert np.isnan(said[0]) and said[1] == 10 and said[2] == heights.SCHOOL_FLOORS
    assert heights.sensible(x[:1], np.array([4.0]))[0] == 4
