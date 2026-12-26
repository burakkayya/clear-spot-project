"""Quality score and per-tile selection of candidates."""
from __future__ import annotations

import math
import re

from .osm_extract import Candidate
from .terrace import TERRACE_KINDS

MIN_UNNAMED_PARK_M2 = 5000
MAX_COVE_M2 = 3_000_000  # larger "bays" are gulfs, not swimming coves


# "… Müdürlüğü" as the whole name is an office with a lawn; "… Müdürlüğü Parkı" is a park
OFFICE_YARD = re.compile(r"(Müdürlüğü|Başkanlığı|Bakanlığı|Komutanlığı|Büyükelçiliği|Konsolosluğu|Valiliği|Kaymakamlığı|İkametgahı|Lojmanları)$")
CLOSED_ACCESS = {"no", "private", "permit", "students", "residents", "members"}


def open_to_all(c: Candidate) -> bool:
    """An embassy or a housing block has a garden too, but nobody can be sent there."""
    t = c.tags
    return (t.get("access") not in CLOSED_ACCESS and t.get("office") != "diplomatic" and "diplomatic" not in t
            and t.get("garden:type") not in ("private", "residential")
            and not (c.kind in ("park", "garden") and OFFICE_YARD.search(c.name.get("default", ""))))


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


def select(cands: list[Candidate], cap: int = 400, terrace_cap: int = 300) -> list[Candidate]:
    """The best `cap` places plus, on their own quota, the terraces (they must not push parks out)."""
    kept = [c for c in cands if open_to_all(c)]
    kept = [c for c in kept if c.name.get("default") or (c.kind in ("park", "garden") and c.area_m2 >= MIN_UNNAMED_PARK_M2)]
    kept = [c for c in kept if c.name.get("default")]  # unnamed places cannot be shown to people
    kept = [c for c in kept if not (c.kind == "cove" and c.area_m2 > MAX_COVE_M2)]
    kept.sort(key=lambda c: (-quality(c), c.id))
    terraces = [c for c in kept if c.kind in TERRACE_KINDS]
    return [c for c in kept if c.kind not in TERRACE_KINDS][:cap] + terraces[:terrace_cap]
