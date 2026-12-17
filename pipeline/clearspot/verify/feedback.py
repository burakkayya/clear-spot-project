"""Aggregate anonymous 👍/👎 answers per 1° tile (a second, human truth source)."""
from __future__ import annotations

import math
import sqlite3
from datetime import date, timedelta
from pathlib import Path


def cell_tile(cell: str) -> str:
    lat, lon = cell[1:].split("_")
    return f"t{math.floor(int(lat) / 100)}_{math.floor(int(lon) / 100)}"


def aggregate(db_path: Path | str, days: int = 7, today: date | None = None) -> dict[str, dict[str, int]]:
    since = ((today or date.today()) - timedelta(days=days)).isoformat()
    out: dict[str, dict[str, int]] = {}
    with sqlite3.connect(db_path) as db:
        for cell, verdict, n in db.execute("select cell, verdict, count(*) from feedback where date >= ? group by cell, verdict", (since,)):
            t = out.setdefault(cell_tile(cell), {"up": 0, "down": 0})
            t[verdict] += n
    return out
