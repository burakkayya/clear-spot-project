"""Rolling 7-day tile scores (the app's accuracy badge) and anonymous feedback counts beside them."""
from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path

WINDOW_DAYS = 7


def roll_week(history: dict, day: date, day_tiles: dict) -> tuple[dict, dict]:
    """Add one verified day ({tile: {"week": {hitRate, n}}} for that day) and pool the last 7 days per tile."""
    hist = {d: v for d, v in history.items() if date.fromisoformat(d) > day - timedelta(days=WINDOW_DAYS)}
    hist[day.isoformat()] = {t: {"hits": round(v["week"]["hitRate"] * v["week"]["n"]), "n": v["week"]["n"]}
                             for t, v in day_tiles.items() if v.get("week", {}).get("n")}
    pooled: dict[str, list[int]] = {}
    for tiles in hist.values():
        for t, v in tiles.items():
            acc = pooled.setdefault(t, [0, 0])
            acc[0] += v["hits"]; acc[1] += v["n"]
    week = {t: {"week": {"hitRate": round(h / n, 4), "n": n}} for t, (h, n) in pooled.items() if n}
    return hist, week


def with_feedback(tiles: dict, fb: dict[str, dict[str, int]]) -> dict:
    out = {t: dict(v) for t, v in tiles.items()}
    for t, counts in fb.items():
        out.setdefault(t, {})["feedback"] = {"up": int(counts.get("up", 0)), "down": int(counts.get("down", 0))}
    return out


def load_history(path: Path) -> dict:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_history(path: Path, hist: dict) -> None:
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps(hist), encoding="utf-8")
