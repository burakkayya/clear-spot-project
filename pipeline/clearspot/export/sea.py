"""Sea tile: 72 h of 3-hourly cove conditions."""
from __future__ import annotations

from datetime import datetime

from .encode import iso
from .validate import validate


def build_sea_tile(tid: str, issued_at: datetime, hours: list[datetime], spots: dict[str, dict]) -> dict:
    return validate("sea", {"schema": 1, "tile": tid, "issuedAt": iso(issued_at), "hours": [iso(h) for h in hours], "spots": spots})
