"""SQLite storage for anonymous 👍/👎 feedback (no IP, 1 km cell only)."""
from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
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


class FeedbackStore:
    def __init__(self, path: Path | str):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.path) as db:
            db.execute(SCHEMA)

    def add(self, cell: str, spot_id: str | None, verdict: str, date: str, lang: str) -> None:
        with sqlite3.connect(self.path) as db:
            db.execute("insert into feedback (received_at, cell, spot_id, verdict, date, lang) values (?,?,?,?,?,?)",
                       (datetime.now(timezone.utc).isoformat(timespec="seconds"), cell, spot_id, verdict, date, lang))
