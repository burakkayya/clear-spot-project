"""Simple long-running scheduler (one process, no external cron)."""
from __future__ import annotations

import logging
import shutil
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

log = logging.getLogger(__name__)
LIVE_EVERY_S = 600
MONTHLY_JOBS = ("static", "travel", "climate", "terrain")
KEEP_RUNS_H = 48  # ECMWF GRIB cache: ~1.5 GB per day of runs
KEEP_ARCHIVE_DAYS = 120  # forecast archive for verification/backtests
monthly_thread: threading.Thread | None = None


def prune(now: datetime, raw_ecmwf: Path, archive: Path, keep_runs_h: int = KEEP_RUNS_H,
          keep_archive_days: int = KEEP_ARCHIVE_DAYS) -> None:
    """Delete cached ECMWF runs and archive days older than the keep windows."""
    now = now.astimezone(timezone.utc).replace(tzinfo=None)
    for d in Path(raw_ecmwf).glob("*-*"):
        try:
            run = datetime.strptime(d.name.rsplit("-", 1)[1], "%Y%m%d%H")
        except (ValueError, IndexError):
            continue
        if d.is_dir() and now - run > timedelta(hours=keep_runs_h):
            shutil.rmtree(d, ignore_errors=True)
    for d in Path(archive).glob("date=*"):
        try:
            day = datetime.strptime(d.name[5:], "%Y-%m-%d")
        except ValueError:
            continue
        if d.is_dir() and now - day > timedelta(days=keep_archive_days):
            shutil.rmtree(d, ignore_errors=True)


def prune_caches(now: datetime) -> None:
    from .config import RAW_DIR
    from .runs import ARCHIVE_DIR
    try:
        prune(now, RAW_DIR / "ecmwf", ARCHIVE_DIR)
    except Exception:
        log.exception("prune failed")


def _monthly(now: datetime, tiles: list[str]) -> None:
    from . import jobs
    for job in MONTHLY_JOBS:
        _safe(getattr(jobs, job), now, tiles)


def loop(tiles: list[str], once: bool = False) -> None:
    from . import jobs
    from .runs import run_live, run_model

    last_model_run: datetime | None = None
    last_daily: str | None = None
    last_monthly: str | None = None
    while True:
        now = datetime.now(timezone.utc)
        for name, fn in (("live", lambda: run_live(now, tiles)),):
            try:
                fn()
            except Exception:
                log.exception("%s failed", name)
        try:
            from .sources.ecmwf import latest_run
            newest = latest_run(now, stream="enfo", require_step=348)
            if newest != last_model_run:
                run_model(now, tiles, run=newest)
                for job in ("sea",):
                    _safe(getattr(jobs, job), now, tiles)
                last_model_run = newest
        except Exception:
            log.exception("model failed")
        day = now.strftime("%Y-%m-%d")
        if now.hour >= 3 and last_daily != day:
            _safe(jobs.verify, now, tiles)
            prune_caches(now)
            last_daily = day
        month = now.strftime("%Y-%m")
        global monthly_thread
        if last_monthly != month and not (monthly_thread and monthly_thread.is_alive()):
            # hours of work for all of Turkey: run beside the 10-minute live loop, never in front of it
            monthly_thread = threading.Thread(target=_monthly, args=(now, tiles), name="monthly", daemon=True)
            monthly_thread.start()
            last_monthly = month
        if once:
            return
        time.sleep(max(30, LIVE_EVERY_S - (datetime.now(timezone.utc) - now).total_seconds()))


def _safe(fn, now, tiles) -> None:
    class A:  # minimal args namespace for job functions
        pass
    a = A()
    a.tiles = ",".join(tiles)
    try:
        fn(a, now)
    except SystemExit as exc:
        log.info("%s", exc)
    except Exception:
        log.exception("job failed")
