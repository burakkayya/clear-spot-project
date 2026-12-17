"""Hit rate, Brier score and false-alarm rate per forecast horizon; publishes v1/verify/metrics.json."""
from __future__ import annotations

from datetime import datetime

import numpy as np

from ..export.encode import iso
from ..export.validate import validate

FALSE_ALARM_GATE = 0.15
HORIZONS = {"0-1": (0, 60), "1-3": (60, 180), "3-5": (180, 301)}


def score(prob: np.ndarray, observed: np.ndarray) -> dict:
    p = np.asarray(prob, float)
    o = np.asarray(observed, bool)
    pred = p >= 0.5
    n = int(p.size)
    hits = int((pred == o).sum())
    fa_den = int(pred.sum())
    return {"hitRate": round(hits / n, 4) if n else 0.0, "brier": round(float(np.mean((p - o) ** 2)), 4) if n else 0.0,
            "falseAlarm": round(int((pred & ~o).sum()) / fa_den, 4) if fa_den else 0.0, "n": n}


def gate(by_horizon: dict) -> bool | None:
    parts = [by_horizon[h] for h in ("0-1", "1-3") if h in by_horizon and by_horizon[h]["n"]]
    if not parts:
        return None
    n = sum(p["n"] for p in parts)
    fa = sum(p["falseAlarm"] * p["n"] for p in parts) / n
    return fa <= FALSE_ALARM_GATE


def write_metrics(publisher, by_horizon: dict, by_tile: dict, now: datetime) -> dict:
    m = {"schema": 1, "status": "ok" if by_horizon else "pending", "updatedAt": iso(now), "horizons": by_horizon,
         "tiles": by_tile, "gate": {"falseAlarm03Max": FALSE_ALARM_GATE, "pass": gate(by_horizon)}}
    validate("metrics", m)
    publisher.put_json("v1/verify/metrics.json", m)
    return m
