"""Simple long-running scheduler (one process, no external cron)."""
from __future__ import annotations

import logging
import time
from datetime import datetime, timezone

log = logging.getLogger(__name__)
LIVE_EVERY_S = 600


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
            last_daily = day
        month = now.strftime("%Y-%m")
        if last_monthly != month:
            for job in ("static", "travel", "climate"):
                _safe(getattr(jobs, job), now, tiles)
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
