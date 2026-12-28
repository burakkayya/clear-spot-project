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
MONTHLY_JOBS = ("light", "static", "travel", "climate", "terrain")
KEEP_RUNS_H = 48  # ECMWF GRIB cache: ~1.5 GB per day of runs
KEEP_ARCHIVE_DAYS = 365  # forecast archive: a full year so winter and summer can be compared
monthly_thread: threading.Thread | None = None
clarity_thread: threading.Thread | None = None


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


def loop(tiles: list[str], once: bool = False, state: dict | None = None) -> None:
    from . import jobs
    from . import runs

    st = state if state is not None else {}
    while True:
        now = datetime.now(timezone.utc)
        for name, fn in (("live", lambda: runs.run_live(now, tiles)),):
            try:
                fn()
            except Exception:
                log.exception("%s failed", name)
        try:
            from .sources.ecmwf import latest_run
            newest = latest_run(now, stream="enfo", require_step=348)
            if newest != st.get("model"):
                runs.run_model(now, tiles, run=newest)
                st["model"] = newest
            if newest != st.get("sea") and _safe(jobs.sea, now, tiles):
                st["sea"] = newest  # a throttled or failed sea run is retried on the next 10-minute loop
        except Exception:
            log.exception("model failed")
        day = now.strftime("%Y-%m-%d")
        if now.hour >= 3 and st.get("daily") != day:
            _safe(jobs.picture, now, tiles)
            _safe(jobs.verify, now, tiles)
            prune_caches(now)
            st["daily"] = day
        global clarity_thread
        if st.get("clarity") != day and not (clarity_thread and clarity_thread.is_alive()):
            clarity_thread = threading.Thread(target=_safe, args=(jobs.clarity, now, tiles), name="clarity", daemon=True)
            clarity_thread.start()
            st["clarity"] = day
        month = now.strftime("%Y-%m")
        global monthly_thread
        if st.get("monthly") != month and not (monthly_thread and monthly_thread.is_alive()):
            # hours of work for all of Turkey: run beside the 10-minute live loop, never in front of it
            monthly_thread = threading.Thread(target=_monthly, args=(now, tiles), name="monthly", daemon=True)
            monthly_thread.start()
            st["monthly"] = month
        if once:
            return
        time.sleep(max(30, LIVE_EVERY_S - (datetime.now(timezone.utc) - now).total_seconds()))


def _safe(fn, now, tiles) -> bool:
    """Run a job; True when it finished (or declined to run), False when it raised."""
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
        return False
    return True
