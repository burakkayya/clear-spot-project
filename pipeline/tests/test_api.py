import sqlite3
from datetime import date

from fastapi.testclient import TestClient

from clearspot.api.app import create_app
from clearspot.api.store import FeedbackStore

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


def test_rate_limit_per_client_behind_a_trusted_proxy(tmp_path, monkeypatch):
    monkeypatch.setenv("CLEARSPOT_TRUSTED_PROXIES", "testclient")
    c, _ = client(tmp_path)
    a = [c.post("/v1/feedback", json=GOOD, headers={"X-Forwarded-For": "10.0.0.1"}).status_code for _ in range(30)]
    b = c.post("/v1/feedback", json=GOOD, headers={"X-Forwarded-For": "10.0.0.2"}).status_code
    assert a == [204] * 30 and b == 204


def test_forwarded_header_is_ignored_from_untrusted_peers(tmp_path):
    c, _ = client(tmp_path)
    codes = [c.post("/v1/feedback", json=GOOD, headers={"X-Forwarded-For": f"10.0.0.{k}"}).status_code for k in range(31)]
    assert codes[30] == 429


def test_rate_limit_memory_forgets_quiet_clients(tmp_path, monkeypatch):
    monkeypatch.setenv("CLEARSPOT_TRUSTED_PROXIES", "testclient")
    t = [1000.0]
    app = create_app(db_path=tmp_path / "fb.sqlite", clock=lambda: t[0])
    c = TestClient(app)
    for k in range(5):
        c.post("/v1/feedback", json=GOOD, headers={"X-Forwarded-For": f"10.0.0.{k}"})
    t[0] += 61
    c.post("/v1/feedback", json=GOOD, headers={"X-Forwarded-For": "10.0.0.9"})
    assert len(app.state.rate_keys) == 1


def test_opening_only_adds_to_a_total(tmp_path):
    db = tmp_path / "fb.sqlite"
    c = TestClient(create_app(db_path=db, today=lambda: date(2026, 12, 14)))
    one = {"day": "2026-12-14", "age": 0, "platform": "android"}
    assert [c.post("/v1/count", json=b).status_code for b in (one, one, {**one, "age": 7})] == [204] * 3
    assert sqlite3.connect(db).execute("select * from opens order by age").fetchall() == [("2026-12-14", 0, "android", 2), ("2026-12-14", 7, "android", 1)]
    for bad in ({**one, "day": "2026-12-01"}, {**one, "age": -1}, {**one, "platform": "tv"}, {**one, "id": "x"}, {**one, "lat": 39.9}):
        assert c.post("/v1/count", json=bad).status_code == 422


def test_usage_tells_who_came_back(tmp_path):
    s = FeedbackStore(tmp_path / "fb.sqlite")
    for day, age, n in (("2026-12-01", 0, 4), ("2026-12-02", 1, 2), ("2026-12-08", 7, 1), ("2026-12-08", 0, 3)):
        for _ in range(n):
            s.opened(day, age, "ios")
    rows = {r["day"]: r for r in s.usage()}
    assert rows["2026-12-01"] == {"day": "2026-12-01", "people": 4, "new": 4, "back1": 50, "back7": 25, "back30": None}
    assert rows["2026-12-08"]["people"] == 4
