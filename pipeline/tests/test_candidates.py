from pathlib import Path

import numpy as np

from clearspot.candidates import coast
from clearspot.candidates.osm_extract import Candidate, buildings, extract, roads
from clearspot.candidates.rank import select

MINI = Path(__file__).parent / "data" / "mini.osm"


def by_name(cands):
    return {c.name["default"]: c for c in cands if c.name.get("default")}


def test_extract_parks_viewpoints_beaches_by_tile():
    out = extract(MINI, ["t39_32", "t36_27"])
    ank = by_name(out["t39_32"])
    assert {"Göksu Parkı", "Küçük Park", "Dikmen Seyir"} <= set(ank)
    assert ank["Göksu Parkı"].kind == "park" and ank["Göksu Parkı"].id == "osm-w101"
    assert ank["Göksu Parkı"].name["en"] == "Goksu Park" and ank["Göksu Parkı"].name["ru"] == "Парк Гёксу"
    assert ank["Göksu Parkı"].area_m2 > 200_000
    assert {c.kind for c in out["t36_27"]} == {"beach"}


def test_select_drops_tiny_unnamed_and_caps():
    out = extract(MINI, ["t39_32"])["t39_32"]
    kept = select(out, cap=400)
    assert all(c.name.get("default") for c in kept)
    assert select(out, cap=1)[0].name["default"] == "Göksu Parkı"


def test_buildings_height_from_levels():
    bs = buildings(MINI, [(39.87, 32.83)], radius_m=250)
    assert len(bs) == 1 and bs[0].height_m == 16.0


def land_west_of(lon_edge):
    return lambda lat, lon: np.asarray(lon) < lon_edge


def test_orientation_points_to_sea():
    normal = coast.orientation(36.67, 27.50, land_west_of(27.4995))
    assert abs(((normal - 90 + 180) % 360) - 180) <= 20


def test_exposure_open_to_east_only():
    exp = coast.exposure(36.67, 27.50, land_west_of(27.4995))
    assert exp[2] >= 90 and exp[6] == 0  # wave from east open, from west blocked by land


def test_access_car_walk_boat():
    rd = roads(MINI, [(36.6702, 27.5005), (36.6202, 27.8004)], radius_m=1600)
    assert coast.access(36.6702, 27.5005, rd) == ("car", None)
    assert coast.access(36.6202, 27.8004, rd)[0] == "boat"


def test_select_drops_gulfs_keeps_small_coves():
    from clearspot.candidates.osm_extract import Candidate
    gulf = Candidate("osm-r1", "cove", {"default": "Gökova Körfezi"}, 36.9, 28.0, 900_000_000.0, {"natural": "bay"})
    cove = Candidate("osm-w2", "cove", {"default": "Kisebükü"}, 36.9, 27.9, 400_000.0, {"natural": "bay"})
    assert [c.name["default"] for c in select([gulf, cove])] == ["Kisebükü"]


def test_inland_places_walk_up_to_four_km_then_drop():
    from shapely.geometry import LineString
    from clearspot.candidates.osm_extract import Road
    rd = [Road(LineString([(32.80, 39.80), (32.80, 40.00)]), True)]
    mode, minutes = coast.land_access(39.90, 32.83, rd)  # ≈ 2.6 km east of the road
    assert mode == "walk" and 40 <= minutes <= 50
    assert coast.land_access(39.90, 32.90, rd) is None   # ≈ 8.5 km: no honest walk estimate


def test_far_inland_places_are_kept_as_walk_only():
    from shapely.geometry import LineString
    from clearspot.candidates.osm_extract import Road
    rd = [Road(LineString([(32.80, 39.80), (32.80, 40.00)]), True)]
    assert coast.inland_access(39.90, 32.90, rd) == ("walk", None)   # ≈ 8.5 km: no road time, the app times it on foot
    assert coast.inland_access(39.90, 32.83, rd)[0] == "walk"


def test_shade_cover_counts_trees_and_buildings_within_40_m():
    from shapely.geometry import Point, box
    from clearspot.candidates.osm_extract import Building
    from clearspot.candidates.shade import shade_cover
    lat, lon = 39.9, 32.85
    dlat, dlon = 40 / 110_540, 40 / (111_320 * 0.7672)
    half_wood = [box(lon - 2 * dlon, lat, lon + 2 * dlon, lat + 2 * dlat)]  # covers the northern half
    assert 40 <= shade_cover(lat, lon, half_wood, []) <= 60
    assert shade_cover(lat, lon, [], []) == 0
    tower = [Building(box(lon - 2 * dlon, lat - 2 * dlat, lon + 2 * dlon, lat), 30.0)]
    assert shade_cover(lat, lon, half_wood, tower) >= 90
    one_tree = [Point(lon, lat).buffer(4 / 111_000)]
    assert 0 < shade_cover(lat, lon, one_tree, []) < 5


def test_only_places_mapped_with_outdoor_seating_become_terraces():
    got = {c.name["default"]: c.kind for c in extract(MINI, ["t39_32"])["t39_32"] if c.kind in ("cafe", "restaurant", "bar")}
    assert got == {"Güneşli Kahve": "cafe", "Bahçeli Pub": "bar"}


def test_terraces_have_their_own_quota():
    from clearspot.candidates.osm_extract import Candidate
    parks = [Candidate(f"osm-w{i}", "park", {"default": f"Park {i}"}, 39.9, 32.8, 50_000.0, {}) for i in range(5)]
    cafes = [Candidate(f"osm-n{i}", "cafe", {"default": f"Kahve {i}"}, 39.9, 32.8, 0.0, {}) for i in range(5)]
    kept = select(parks + cafes, cap=3, terrace_cap=2)
    assert [c.kind for c in kept].count("park") == 3 and [c.kind for c in kept].count("cafe") == 2


def test_terrace_moves_from_the_building_to_its_street_side():
    from clearspot.candidates.terrace import street_side
    blds = buildings(MINI, [(39.9, 32.86)], radius_m=250)
    rds = roads(MINI, [(39.9, 32.86)], radius_m=300)
    lat, lon = street_side(39.90009, 32.86012, blds, rds)
    south_of_wall = (39.90000 - lat) * 110_540
    assert 2 <= south_of_wall <= 4 and abs(lon - 32.86012) < 1e-5
    # already in the open: stays where it is
    assert street_side(39.89990, 32.86012, blds, rds) == (39.89990, 32.86012)


def test_gardens_nobody_can_enter_are_left_out():
    def garden(i, **tags):
        return Candidate(f"osm-w{i}", "garden", {"default": f"G{i}"}, 39.9, 32.8, 9000.0, {"leisure": "garden", **tags})
    embassy, no, home, public = garden(1, office="diplomatic", diplomatic="embassy"), garden(2, access="no"), garden(3, **{"garden:type": "residential"}), garden(4, access="yes")
    office = Candidate("osm-w5", "park", {"default": "Harita Dairesi Başkanlığı"}, 39.9, 32.8, 9000.0, {"leisure": "park"})
    assert [c.id for c in select([embassy, no, home, public, office])] == ["osm-w4"]
