"""SQLite storage for anonymous 👍/👎 feedback (no IP, 1 km cell only) and the daily totals of app openings."""
from __future__ import annotations

import sqlite3
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

SCHEMA = """create table if not exists feedback (
  id integer primary key autoincrement,
  received_at text not null,
  cell text not null,
  spot_id text,
  verdict text not null check (verdict in ('up','down')),
  date text not null,
  lang text not null
)"""
OPENS = """create table if not exists opens (
  day text not null, age integer not null, platform text not null, n integer not null,
  primary key (day, age, platform)
)"""


class FeedbackStore:
    def __init__(self, path: Path | str):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.path) as db:
            db.execute(SCHEMA)
            db.execute(OPENS)

    def add(self, cell: str, spot_id: str | None, verdict: str, date: str, lang: str) -> None:
        with sqlite3.connect(self.path) as db:
            db.execute("insert into feedback (received_at, cell, spot_id, verdict, date, lang) values (?,?,?,?,?,?)",
                       (datetime.now(timezone.utc).isoformat(timespec="seconds"), cell, spot_id, verdict, date, lang))

    def opened(self, day: str, age: int, platform: str) -> None:
        """Only a total grows: no row, time or address per opening."""
        with sqlite3.connect(self.path) as db:
            db.execute("insert into opens values (?,?,?,1) on conflict do update set n = n + 1", (day, age, platform))

    def usage(self, days: int = 30) -> list[dict]:
        """Newest day first: people that day, how many were new, and the share of a day's newcomers back 1, 7 and 30 days later."""
        with sqlite3.connect(self.path) as db:
            rows = db.execute("select day, age, sum(n) from opens group by day, age").fetchall()
        at: dict[tuple[str, int], int] = {(d, a): n for d, a, n in rows}
        out = []
        for day in sorted({d for d, _, _ in rows}, reverse=True)[:days]:
            new = at.get((day, 0), 0)
            back = {k: at.get(((date.fromisoformat(day) + timedelta(days=k)).isoformat(), k)) for k in (1, 7, 30)}
            out.append({"day": day, "people": sum(n for (d, _), n in at.items() if d == day), "new": new,
                        **{f"back{k}": round(100 * n / new) if new and n is not None else None for k, n in back.items()}})
        return out
