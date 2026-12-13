import sqlite3

from fastapi.testclient import TestClient

from clearspot.api.app import create_app

GOOD = {"cell": "c3993_3285", "spotId": "osm-w1001", "verdict": "up", "date": "2026-12-13", "lang": "tr"}


def client(tmp_path):
    return TestClient(create_app(db_path=tmp_path / "fb.sqlite")), tmp_path / "fb.sqlite"


def test_feedback_stored_without_ip(tmp_path):
    c, db = client(tmp_path)
    assert c.post("/v1/feedback", json=GOOD).status_code == 204
    cols = [r[1] for r in sqlite3.connect(db).execute("pragma table_info(feedback)")]
    assert "ip" not in cols
    assert sqlite3.connect(db).execute("select cell, verdict from feedback").fetchall() == [("c3993_3285", "up")]


def test_feedback_rejects_fine_location(tmp_path):
    c, _ = client(tmp_path)
    assert c.post("/v1/feedback", json={**GOOD, "cell": "c399312_328511"}).status_code == 422
    assert c.post("/v1/feedback", json={**GOOD, "lat": 39.9}).status_code == 422


def test_rate_limit(tmp_path):
    c, _ = client(tmp_path)
    codes = [c.post("/v1/feedback", json=GOOD).status_code for _ in range(31)]
    assert codes[:30] == [204] * 30 and codes[30] == 429


def test_health(tmp_path):
    c, _ = client(tmp_path)
    assert c.get("/health").json() == {"ok": True}
