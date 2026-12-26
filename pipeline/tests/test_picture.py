import json
from datetime import date, datetime, timezone

import numpy as np

from clearspot.export.encode import b64
from clearspot.picture.daily import make, pick
from clearspot.publish import LocalPublisher

NOW = datetime(2026, 12, 14, 3, 30, tzinfo=timezone.utc)  # 06:30 in Ankara
SKY = [0.0] * 72


def spot(i, lat=39.92, lon=32.86, **o):
    return {"id": f"osm-w{i}", "kind": "park", "name": {"default": f"Park {i}", "tr": f"Işık Parkı {i}"}, "lat": lat, "lon": lon,
            "quality": 80, "horizon": SKY, "access": "car", **o}


def world(tmp_path, spots, sun):
    """One 1° tile whose chance of sun is `sun(hour in Ankara)`."""
    pub = LocalPublisher(tmp_path / "out")
    prob = np.zeros((48, 10, 10), np.uint8)
    for h in range(48):
        prob[h] = sun((h + 3) % 24)
    pub.put_json("v1/index.json", {"tiles": {"t39_32": {"static": "x", "model": "x"}}})
    pub.put_json_gz("v1/static/t39_32/spots.json.gz", {"spots": spots})
    pub.put_json_gz("v1/model/t39_32.json.gz", {"grid": {"nLat": 10, "nLon": 10, "dLat": 0.1, "dLon": 0.1},
        "hours": {"start": "2026-12-14T00:00:00Z", "n": 48, "sunProb": b64(prob), "rain": b64(np.zeros_like(prob))}})
    return pub


def test_one_place_for_each_part_of_the_day(tmp_path):
    pub = world(tmp_path, [spot(k, quality=70 + k) for k in range(5)], lambda h: 90)
    picks, (rise, down) = pick(pub, date(2026, 12, 14), NOW)
    assert len(picks) == 3 and len({p.id for p in picks}) == 3
    assert picks[0].start < picks[1].start < picks[2].start and picks[2].end <= down.strftime("%H:%M")
    assert picks[0].name.startswith("Işık Parkı")


def test_a_wall_to_the_south_hides_the_noon_sun(tmp_path):
    wall = [60.0 if 30 <= b <= 42 else 0.0 for b in range(72)]  # azimuth 150°–215°
    picks, _ = pick(world(tmp_path, [spot(1, horizon=wall, quality=99), spot(2, quality=50)], lambda h: 90 if 11 <= h < 15 else 0), date(2026, 12, 14), NOW)
    assert "osm-w2" in [p.id for p in picks if p.start < "13:00"]


def test_cafes_and_places_off_the_road_are_not_shown(tmp_path):
    assert pick(world(tmp_path, [spot(1, kind="cafe"), spot(2, access="boat")], lambda h: 90), date(2026, 12, 14), NOW)[0] == []


def test_the_picture_its_caption_and_a_change_of_places_next_day(tmp_path):
    pub, out = world(tmp_path, [spot(k, quality=60 + 4 * k) for k in range(8)], lambda h: 90), tmp_path / "pics"
    from PIL import Image
    first = make(pub, out, NOW)
    assert Image.open(first).size == (1080, 1350)
    text = first.with_suffix(".txt").read_text(encoding="utf-8")
    assert text.startswith("Bugün Ankara’da güneş nerede?") and "14 Aralık Pazartesi" in text
    second = make(pub, out, datetime(2026, 12, 15, 3, 30, tzinfo=timezone.utc))
    ids = [{p["id"] for p in json.loads(f.with_suffix(".json").read_text(encoding="utf-8"))} for f in (first, second)]
    assert not ids[0] & ids[1]


def test_cloudy_town_points_to_the_nearest_sun_and_a_grey_day_makes_none(tmp_path):
    pub = world(tmp_path, [spot(1, lat=39.2, lon=32.3)], lambda h: 90)
    path = make(pub, tmp_path / "a", NOW)
    assert "Ankara bugün bulutlu, güneş 9" in path.with_suffix(".txt").read_text(encoding="utf-8")
    assert make(world(tmp_path, [spot(1)], lambda h: 20), tmp_path / "b", NOW) is None
    assert not (tmp_path / "b").exists()
