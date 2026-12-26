import json
import re

import numpy as np
import responses

from clearspot.export.validate import validate
from clearspot.routing import osrm
from clearspot.routing.travel import build_travel

BASE = "http://osrm.test"


def table_callback(request):
    # coordinates: sources first then destinations; answer durations = 60 s × (i + j + 1), one null
    m = re.search(r"/table/v1/driving/([^?]+)\?(.*)", request.url)
    coords = m.group(1).split(";")
    q = dict(kv.split("=") for kv in m.group(2).split("&"))
    src = [int(x) for x in q["sources"].split(";")]
    dst = [int(x) for x in q["destinations"].split(";")]
    dur = [[60.0 * (i + j + 1) for j in range(len(dst))] for i in range(len(src))]
    dur[0][0] = None
    return 200, {}, json.dumps({"code": "Ok", "durations": dur})


@responses.activate
def test_table_chunks_and_assembles():
    responses.add_callback(responses.GET, re.compile(BASE + r"/table/.*"), callback=table_callback)
    src = [(39.0 + i * 0.01, 32.0) for i in range(150)]
    dst = [(39.5, 32.5 + j * 0.01) for j in range(120)]
    mat = osrm.table(src, dst, base=BASE, chunk=100)
    assert mat.shape == (150, 120)
    assert len(responses.calls) == 4  # 2 source chunks × 2 destination chunks
    assert np.isnan(mat[0, 0]) and mat[0, 1] == 2.0 and mat[149, 119] == (49 + 19 + 1)


@responses.activate
def test_the_tiles_own_places_come_before_better_rated_neighbours(monkeypatch):
    from clearspot.routing import travel
    monkeypatch.setattr(travel, "MAX_DESTS", 2)
    responses.add_callback(responses.GET, re.compile(BASE + r"/table/.*"), callback=table_callback)
    spots = [{"id": "osm-n9", "lat": 40.5, "lon": 32.8, "quality": 99, "access": "car"},
             {"id": "osm-n1", "lat": 39.9, "lon": 32.8, "quality": 60, "access": "car"},
             {"id": "osm-n2", "lat": 39.8, "lon": 32.7, "quality": 70, "access": "car"}]
    header, _ = build_travel("t39_32", spots, base=BASE)
    assert header["dests"] == ["osm-n2", "osm-n1"]


@responses.activate
def test_build_travel_header_and_bytes():
    responses.add_callback(responses.GET, re.compile(BASE + r"/table/.*"), callback=table_callback)
    spots = [{"id": "osm-w1", "lat": 39.9, "lon": 32.8, "quality": 90, "access": "car"},
             {"id": "osm-n2", "lat": 39.8, "lon": 32.7, "quality": 50, "access": "walk", "accessWalkMin": 20}]
    header, body = build_travel("t39_32", spots, base=BASE)
    validate("travel", header)
    assert header["dests"] == ["osm-w1", "osm-n2"]
    assert len(body) == 400 * 2
    assert body[0] == 255  # null → unreachable
    assert body[1] == 2 + 20  # 120 s + 20 min walk
