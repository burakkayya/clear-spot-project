"""Sentinel-2 L1C via Copernicus Data Space + ACOLITE (glint-corrected turbidity). Gated on CDSE_USER/PASS."""
from __future__ import annotations

from ..config import Settings
from . import LayerDisabled


def available(settings: Settings) -> bool:
    return settings.has_cdse


def fetch_clarity(tile: str, settings: Settings | None = None):
    settings = settings or Settings.from_env()
    if not available(settings):
        raise LayerDisabled("Copernicus Data Space credentials missing (CDSE_USER/CDSE_PASS)")
    raise LayerDisabled("ACOLITE processing runs on the server once credentials exist (docs/KALAN-ISLER.md)")
