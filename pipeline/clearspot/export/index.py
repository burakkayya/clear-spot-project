"""v1/index.json: per-tile freshness, layer status and attribution."""
from __future__ import annotations

from datetime import datetime, timezone

from .encode import iso
from .validate import validate

KEY = "v1/index.json"
LAYERS = ("ecmwf", "fci", "hsaf", "cmems", "s2", "sarah", "era5")
ATTRIBUTION = [
    "Contains modified EUMETSAT Meteosat data 2027",
    "ECMWF open data, CC BY 4.0",
    "Generated using E.U. Copernicus Marine Service Information",
    "Copernicus DEM © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA",
    "SARAH-3 sunlight: EUMETSAT CM SAF, doi:10.5676/EUM_SAF_CM/SARAH/V003",
    "Contains modified Copernicus Sentinel data",
    "EMODnet Bathymetry Consortium",
    "Contains modified Copernicus Climate Change Service information (ERA5)",
    "Night lights: Earth Observation Group VNL V2 (Elvidge et al. 2021), OpenGeoHub, CC BY 4.0",
    "© OpenStreetMap contributors",
]


def update_index(publisher, tile_updates: dict[str, dict], layers: dict[str, str], now: datetime | None = None) -> dict:
    idx = publisher.get_json(KEY) or {"schema": 1, "tiles": {}, "layers": {k: "disabled" for k in LAYERS}}
    for tid, upd in tile_updates.items():
        idx["tiles"].setdefault(tid, {}).update(upd)
    idx["layers"].update({k: v for k, v in layers.items() if k in LAYERS})
    idx["generatedAt"] = iso(now or datetime.now(timezone.utc))
    idx["attribution"] = ATTRIBUTION
    validate("index", idx)
    publisher.put_json(KEY, idx)
    return idx
