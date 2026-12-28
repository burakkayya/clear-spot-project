import os
import threading
import time
from datetime import datetime, timedelta, timezone

from clearspot import jobs, scheduler


def test_monthly_jobs_do_not_block_live_updates(monkeypatch):
    import clearspot.runs as runs
    gate = threading.Event()
    live_calls = []
    monkeypatch.setattr(runs, "run_live", lambda now, tiles: live_calls.append(now))
    monkeypatch.setattr(runs, "run_model", lambda *a, **k: None)
    monkeypatch.setattr("clearspot.sources.ecmwf.latest_run", lambda *a, **k: datetime(2026, 12, 14, tzinfo=timezone.utc))
    for name in ("sea", "verify", "picture", "clarity"):
        monkeypatch.setattr(jobs, name, lambda a, now: None)
    for name in scheduler.MONTHLY_JOBS:
        monkeypatch.setattr(jobs, name, lambda a, now: gate.wait(5))
    monkeypatch.setattr(scheduler, "prune_caches", lambda now: None)
    t0 = time.monotonic()
    scheduler.loop(["t39_32"], once=True)
    assert time.monotonic() - t0 < 2  # monthly static/travel/climate/terrain run beside the live loop
    assert live_calls
    assert scheduler.monthly_thread is not None and scheduler.monthly_thread.is_alive()
    gate.set(); scheduler.monthly_thread.join(5)


def test_prune_removes_old_ecmwf_runs_and_archive_days(tmp_path):
    from clearspot.scheduler import prune
    now = datetime(2026, 12, 14, 12, tzinfo=timezone.utc)
    raw = tmp_path / "ecmwf"; arch = tmp_path / "archive"
    for d in ("ifs-oper-2026121012", "ifs-oper-2026121400", "ifs-enfo-2026121312"):
        (raw / d).mkdir(parents=True); (raw / d / "000.index").write_text("x")
    for d in ("date=2026-07-01", "date=2026-12-13"):
        (arch / d).mkdir(parents=True); (arch / d / "t39_32-0900.parquet").write_text("x")
    prune(now, raw, arch, keep_runs_h=48, keep_archive_days=120)
    assert sorted(p.name for p in raw.iterdir()) == ["ifs-enfo-2026121312", "ifs-oper-2026121400"]
    assert sorted(p.name for p in arch.iterdir()) == ["date=2026-12-13"]


def test_forecast_archive_is_kept_for_a_year(tmp_path):
    from clearspot.scheduler import KEEP_ARCHIVE_DAYS, prune
    assert KEEP_ARCHIVE_DAYS == 365
    now = datetime(2026, 12, 14, 12, tzinfo=timezone.utc)
    arch = tmp_path / "archive"
    for d in ("date=2025-12-01", "date=2026-06-01"):
        (arch / d).mkdir(parents=True)
    prune(now, tmp_path / "ecmwf", arch)
    assert sorted(p.name for p in arch.iterdir()) == ["date=2026-06-01"]


def test_a_failed_sea_run_is_retried_on_the_next_loop(monkeypatch):
    import clearspot.runs as runs
    model_calls, sea_calls = [], []
    monkeypatch.setattr(runs, "run_live", lambda now, tiles: None)
    monkeypatch.setattr(runs, "run_model", lambda *a, **k: model_calls.append(1))
    monkeypatch.setattr("clearspot.sources.ecmwf.latest_run", lambda *a, **k: datetime(2026, 12, 14, tzinfo=timezone.utc))

    def sea(a, now):
        sea_calls.append(1)
        if len(sea_calls) == 1:
            raise RuntimeError("SlowDown")
    monkeypatch.setattr(jobs, "sea", sea)
    monkeypatch.setattr(jobs, "verify", lambda a, now: None)
    monkeypatch.setattr(jobs, "picture", lambda a, now: None)
    for name in scheduler.MONTHLY_JOBS:
        monkeypatch.setattr(jobs, name, lambda a, now: None)
    monkeypatch.setattr(scheduler, "prune_caches", lambda now: None)
    state: dict = {}
    scheduler.loop(["t39_32"], once=True, state=state)
    scheduler.loop(["t39_32"], once=True, state=state)
    scheduler.loop(["t39_32"], once=True, state=state)
    assert len(model_calls) == 1 and len(sea_calls) == 2
