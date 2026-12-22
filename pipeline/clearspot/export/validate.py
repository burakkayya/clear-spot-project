"""JSON-schema validation against contracts/json (fails loudly on contract drift)."""
from __future__ import annotations

import json
from functools import lru_cache

import jsonschema

from ..config import CONTRACTS_DIR


@lru_cache(maxsize=None)
def _validator(kind: str) -> jsonschema.Draft202012Validator:
    schema = json.loads((CONTRACTS_DIR / "json" / f"{kind}.schema.json").read_text(encoding="utf-8"))
    return jsonschema.Draft202012Validator(schema)


def validate(kind: str, obj: dict) -> dict:
    _validator(kind).validate(obj)
    return obj
