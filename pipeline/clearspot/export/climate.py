from __future__ import annotations

from .validate import validate


def build_climate_tile(tid: str, source: str, months: list[dict], spot_flex: dict[str, list[float]] | None = None) -> dict:
    tile = {"schema": 1, "tile": tid, "source": source, "months": months}
    if spot_flex:
        tile["spots"] = {k: {"flex": [None if x is None else round(float(x), 3) for x in v]} for k, v in spot_flex.items()}
    return validate("climate", tile)
