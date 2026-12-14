"""Copernicus Marine (free account) — wave and turbidity/transparency products. Gated on CMEMS_USER/PASS."""
from __future__ import annotations

from ..config import Settings
from . import LayerDisabled

TURBIDITY_DATASET = "cmems_obs-oc_med_bgc-transp_nrt_l3-hr-mult-100m_P1D"  # Mediterranean high-res transparency (NRT)


def available(settings: Settings) -> bool:
    return settings.has_cmems


def fetch_clarity(tile: str, settings: Settings | None = None):
    """Latest daily KD490/turbidity for a tile, converted to a 0–100 clarity map (needs credentials)."""
    settings = settings or Settings.from_env()
    if not available(settings):
        raise LayerDisabled("Copernicus Marine credentials missing (CMEMS_USER/CMEMS_PASS)")
    import copernicusmarine  # noqa: F401  (used once credentials exist; see docs/KALAN-ISLER.md)
    raise LayerDisabled("CMEMS clarity ingestion is wired but not validated against real files yet")
