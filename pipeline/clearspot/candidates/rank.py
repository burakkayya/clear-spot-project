"""Quality score and per-tile selection of candidates."""
from __future__ import annotations

import math

from .osm_extract import Candidate

MIN_UNNAMED_PARK_M2 = 5000
MAX_COVE_M2 = 3_000_000  # larger "bays" are gulfs, not swimming coves


def quality(c: Candidate) -> int:
    score = 20.0
    if c.name.get("default"):
        score += 40
    if c.area_m2 > 0:
        score += min(30.0, 6 * math.log10(max(c.area_m2, 1.0)) - 12)
    if c.tags.get("wikidata"):
        score += 15
    if c.kind in ("viewpoint", "beach", "cove"):
        score += 10
    return int(max(0, min(100, round(score))))


def select(cands: list[Candidate], cap: int = 400) -> list[Candidate]:
    kept = [c for c in cands if c.name.get("default") or (c.kind in ("park", "garden") and c.area_m2 >= MIN_UNNAMED_PARK_M2)]
    kept = [c for c in kept if c.name.get("default")]  # unnamed places cannot be shown to people
    kept = [c for c in kept if not (c.kind == "cove" and c.area_m2 > MAX_COVE_M2)]
    return sorted(kept, key=lambda c: (-quality(c), c.id))[:cap]
