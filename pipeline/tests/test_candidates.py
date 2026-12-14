from pathlib import Path

import numpy as np

from clearspot.candidates import coast
from clearspot.candidates.osm_extract import buildings, extract, roads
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
