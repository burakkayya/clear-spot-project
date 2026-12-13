"""Entry points for the slower jobs; each module is filled by its task."""
from __future__ import annotations

from datetime import datetime


def _todo(name: str):
    def run(args, now: datetime) -> None:
        raise SystemExit(f"'{name}' is not available yet")
    return run


sea = _todo("sea")
static = _todo("static")
travel = _todo("travel")
climate = _todo("climate")
verify = _todo("verify")
backtest = _todo("backtest")
