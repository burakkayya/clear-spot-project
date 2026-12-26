"""Generate synthetic but realistically shaped contract fixtures (stdlib only).

Run: python contracts/make_fixtures.py
All place data here is SYNTHETIC test data (coordinates are approximate real places).
"""
from __future__ import annotations

import base64
import json
import math
import struct
from pathlib import Path

OUT = Path(__file__).parent / "fixtures"
ISSUED = "2026-12-14T09:00:00Z"
VALID = "2026-12-14T09:00:00Z"


def b64(values, fmt: str) -> str:
    return base64.b64encode(struct.pack("<" + fmt * len(values), *values)).decode()


def live_ankara() -> dict:
    n, steps = 50, 21
    sun, rate, ptype = [], [], []
    for s in range(steps):
        band_center = 5 + 2 * s  # cloud band moving east 2 columns per 15 min
        for i in range(n):
            for j in range(n):
                d = abs(j - band_center)
                p = 8 if d <= 3 else (40 if d <= 5 else 92)
                if i == 0 and j == 0:
                    p = 255  # one no-data cell
                sun.append(p)
                r = 25 if d <= 2 else 0
                rate.append(r)
                ptype.append(1 if r else 0)
    fog = []
    for i in range(n):
        for j in range(n):
            # city basin (north-east quarter of the tile) under inversion fog, top 1050 m
            fog.append(1050 if (i >= 30 and j >= 30) else 0)
    h = 10
    t2m, wind, wdir = [], [], []
    for hour in range(6):
        for i in range(h):
            for j in range(h):
                t2m.append(2 + hour)  # warming through the morning
                wind.append(int(3.5 * 4))
                wdir.append(int(45 / 2))  # wind FROM north-east
    return {
        "schema": 1,
        "tile": "t39_32",
        "issuedAt": ISSUED,
        "validFrom": VALID,
        "stepMinutes": 15,
        "steps": steps,
        "grid": {"lat0": 39.0, "lon0": 32.0, "dLat": 0.02, "dLon": 0.02, "nLat": n, "nLon": n},
        "fields": {
            "sunProb": b64(sun, "B"),
            "precipRate": b64(rate, "B"),
            "precipType": b64(ptype, "B"),
            "fogTopM": b64(fog, "H"),
        },
        "hourly": {
            "hours": 6, "gridStep": 0.1, "nLat": h, "nLon": h,
            "t2m": b64(t2m, "b"), "wind10": b64(wind, "B"), "windDir": b64(wdir, "B"),
        },
        "sources": ["ecmwf-ifs"],
    }


def live_east_neighbor() -> dict:
    """t39_33: same structure, uniform 90% sun, used for seam tests."""
    base = live_ankara()
    n, steps = 50, 21
    base["tile"] = "t39_33"
    base["grid"]["lon0"] = 33.0
    base["fields"]["sunProb"] = b64([90] * (steps * n * n), "B")
    base["fields"]["precipRate"] = b64([0] * (steps * n * n), "B")
    base["fields"]["precipType"] = b64([0] * (steps * n * n), "B")
    base["fields"]["fogTopM"] = b64([0] * (n * n), "H")
    return base


def model_ankara() -> dict:
    n = 10
    blocks = []
    for d in range(2):
        for part in range(3):
            blocks += [70 - 10 * d + 5 * part] * (n * n)
    daily_sun, pp, tmax, tmin, spread = [], [], [], [], []
    for d in range(15):
        daily_sun += [max(10, 75 - 3 * d)] * (n * n)
        pp += [min(90, 10 + 4 * d)] * (n * n)
        tmax += [8] * (n * n)
        tmin += [-3] * (n * n)
        spread += [min(100, 10 + 6 * d)] * (n * n)
    # the next 48 hours from 09 UTC: cloudy until 10 UTC, then sunny; tomorrow sunny only 07–10 UTC
    hs, ht, hw, hd, hr = [], [], [], [], []
    for k in range(48):
        day, utc = divmod(9 + k, 24)
        sun = 255 if utc < 5 or utc > 14 else (90 if (day == 0 and utc >= 10) or (day == 1 and 7 <= utc < 10) else 15)
        hs += [sun] * (n * n)
        ht += [8 if 9 <= utc <= 13 else 3] * (n * n)
        hw += [10] * (n * n)
        hd += [22] * (n * n)
        hr += [0] * (n * n)
    dates = [f"2026-12-{15 + d:02d}" if 15 + d <= 31 else f"2027-01-{15 + d - 31:02d}" for d in range(15)]
    return {
        "schema": 1, "tile": "t39_32", "run": "2026-12-14T00:00:00Z", "issuedAt": "2026-12-14T07:40:00Z",
        "grid": {"lat0": 39.0, "lon0": 32.0, "dLat": 0.1, "dLon": 0.1, "nLat": n, "nLon": n},
        "blocks": {"dates": dates[:2], "parts": ["morning", "noon", "afternoon"], "sunProb": b64(blocks, "B")},
        "daily": {
            "dates": dates, "sunProb": b64(daily_sun, "B"), "precipProb": b64(pp, "B"),
            "tmax": b64(tmax, "b"), "tmin": b64(tmin, "b"), "ensembleSpread": b64(spread, "B"),
        },
        "hours": {"start": ISSUED, "n": 48, "sunProb": b64(hs, "B"), "t2m": b64(ht, "b"), "wind10": b64(hw, "B"),
                  "windDir": b64(hd, "B"), "rain": b64(hr, "B")},
    }


def flat_horizon(deg: float = 1.0) -> list:
    return [deg] * 72


def spots_ankara() -> dict:
    hz_park = flat_horizon(2.0)
    hz_view = flat_horizon(0.5)
    # Göksu park: hill to the south blocks low winter sun (bins 30-38 = 150°-190°)
    for k in range(30, 38):
        hz_park[k] = 18.0
    return {
        "schema": 1, "tile": "t39_32", "builtAt": "2026-12-01T00:00:00Z",
        "spots": [
            {"id": "osm-w1001", "kind": "park", "name": {"default": "Göksu Parkı", "en": "Goksu Park"},
             "lat": 39.963, "lon": 32.635, "ele": 900, "quality": 82, "horizon": hz_park,
             "shelter": [20, 30, 40, 30, 10, 0, 0, 0, 10, 20, 20, 20], "access": "car"},
            {"id": "osm-n1002", "kind": "viewpoint", "name": {"default": "Dikmen Seyir Tepesi"},
             "lat": 39.870, "lon": 32.830, "ele": 1200, "quality": 70, "horizon": hz_view,
             "shelter": [0] * 12, "access": "car"},
            {"id": "osm-n1003", "kind": "peak", "name": {"default": "Hüseyingazi Tepesi", "en": "Huseyingazi Hill"},
             "lat": 39.965, "lon": 32.970, "ele": 1340, "quality": 75, "horizon": flat_horizon(0.0),
             "shelter": [5] * 12, "access": "walk", "accessWalkMin": 20},
        ],
    }


def spots_datca() -> dict:
    return {
        "schema": 1, "tile": "t36_27", "builtAt": "2026-12-01T00:00:00Z",
        "spots": [
            {"id": "osm-w2001", "kind": "cove", "name": {"default": "Palamutbükü"},
             "lat": 36.672, "lon": 27.502, "ele": 0, "quality": 88, "horizon": flat_horizon(3.0),
             "shelter": [30] * 12, "access": "car",
             "sea": {"normalDeg": 180, "exposure": [5, 5, 20, 60, 90, 60, 20, 5], "substrate": "pebble",
                     "riverMouthKm": 6.0, "depthM": 8.0}},
            {"id": "osm-w2002", "kind": "beach", "name": {"default": "Hayıtbükü"},
             "lat": 36.680, "lon": 27.570, "ele": 0, "quality": 80, "horizon": flat_horizon(4.0),
             "shelter": [20] * 12, "access": "car",
             "sea": {"normalDeg": 200, "exposure": [10, 10, 30, 80, 100, 80, 30, 10], "substrate": "sand",
                     "riverMouthKm": 1.5, "depthM": 5.0}},
            {"id": "osm-w2003", "kind": "cove", "name": {"default": "Ova Bükü (tekne)"},
             "lat": 36.665, "lon": 27.640, "ele": 0, "quality": 84, "horizon": flat_horizon(6.0),
             "shelter": [40] * 12, "access": "boat", "accessWalkMin": 0,
             "sea": {"normalDeg": 170, "exposure": [0, 5, 10, 40, 70, 40, 10, 0], "substrate": "rock",
                     "riverMouthKm": 9.0, "depthM": 12.0}},
        ],
    }


def sea_datca() -> dict:
    hours = []
    for k in range(25):
        hh = 3 * k
        day, hour = 14 + (hh // 24), hh % 24
        hours.append(f"2026-12-{day:02d}T{hour:02d}:00:00Z")

    def series(hs, cls, clarity, foam):
        return {"hs": [hs] * 25, "cls": [cls] * 25, "swellH": [round(hs * 0.6, 2)] * 25,
                "windSeaH": [round(hs * 0.8, 2)] * 25, "periodS": [5.0] * 25, "dirDeg": [200] * 25,
                "clarity": [clarity] * 25, "foam": [foam] * 25}

    return {
        "schema": 1, "tile": "t36_27", "issuedAt": ISSUED, "hours": hours,
        "spots": {
            "osm-w2001": series(0.05, "glassy", 90, 0),
            "osm-w2002": series(1.6, "rough", 35, 70),
            "osm-w2003": series(0.2, "calm", 88, 5),
        },
    }


def travel_ankara() -> tuple[dict, bytes]:
    spots = spots_ankara()["spots"]
    n = 20
    body = bytearray()
    for i in range(n):
        for j in range(n):
            lat = 39.0 + (i + 0.5) * 0.05
            lon = 32.0 + (j + 0.5) * 0.05
            for s in spots:
                km = math.hypot((s["lat"] - lat) * 111.0, (s["lon"] - lon) * 85.0)
                minutes = round(km * 1.4 / 45 * 60) + s.get("accessWalkMin", 0)
                body.append(min(255, minutes))
    header = {"schema": 1, "tile": "t39_32", "origins": {"lat0": 39.0, "lon0": 32.0, "d": 0.05, "nLat": n, "nLon": n},
              "dests": [s["id"] for s in spots], "unit": "min", "unreachable": 255}
    return header, bytes(body)


def index() -> dict:
    return {
        "schema": 1, "generatedAt": ISSUED,
        "layers": {"ecmwf": "ok", "fci": "disabled", "hsaf": "disabled", "cmems": "disabled",
                   "s2": "disabled", "sarah": "disabled", "era5": "ok"},
        "tiles": {
            "t39_32": {"live": ISSUED, "model": "2026-12-14T07:40:00Z", "static": "2026-12-01T00:00:00Z",
                       "travel": "2026-12-01T00:00:00Z", "light": "2026-12-01T00:00:00Z"},
            "t39_33": {"live": ISSUED},
            "t36_27": {"sea": ISSUED, "static": "2026-12-01T00:00:00Z", "climate": "2026-12-01T00:00:00Z"},
        },
        "attribution": [
            "Contains modified EUMETSAT Meteosat data 2027",
            "ECMWF open data, CC BY 4.0",
            "Generated using E.U. Copernicus Marine Service Information",
            "Copernicus DEM © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA",
            "Contains modified Copernicus Sentinel data",
            "EMODnet Bathymetry Consortium",
            "Contains modified Copernicus Climate Change Service information (ERA5)",
            "Night lights: Earth Observation Group VNL V2 (Elvidge et al. 2021), OpenGeoHub, CC BY 4.0",
            "© OpenStreetMap contributors",
        ],
    }


def light_ankara() -> dict:
    """City glow over Ankara fading to a dark sky in the west (byte = (mag/arcsec² - 16) x 40)."""
    n = 50
    mag = []
    for i in range(n):
        for j in range(n):
            km = math.hypot((39.0 + (i + 0.5) * 0.02 - 39.93) * 111.0, (32.0 + (j + 0.5) * 0.02 - 32.85) * 85.0)
            mag.append(round((22.0 - 2.5 * math.log10(1 + 40 / (1 + (km / 6) ** 2)) - 16.0) * 40))
    return {"schema": 1, "tile": "t39_32", "source": "viirs-2024",
            "grid": {"lat0": 39.0, "lon0": 32.0, "dLat": 0.02, "dLon": 0.02, "nLat": n, "nLon": n}, "skyMag": b64(mag, "B")}


def metrics() -> dict:
    return {"schema": 1, "status": "pending", "updatedAt": ISSUED, "horizons": {}, "tiles": {},
            "gate": {"falseAlarm03Max": 0.15, "pass": None}}


def climate_datca() -> dict:
    sunny = [0.45, 0.5, 0.58, 0.66, 0.75, 0.86, 0.92, 0.9, 0.82, 0.68, 0.52, 0.44]
    calm = [0.3, 0.32, 0.4, 0.5, 0.6, 0.68, 0.62, 0.6, 0.62, 0.5, 0.38, 0.3]
    return {"schema": 1, "tile": "t36_27", "source": "era5",
            "months": [{"sunnyHoursFrac": s, "waveCalmFrac": c} for s, c in zip(sunny, calm)],
            "spots": {"osm-w2001": {"flex": [0.6] * 5 + [0.9, 0.93, 0.92, 0.9] + [0.6] * 3}}}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    files = {
        "index.json": index(),
        "live.t39_32.json": live_ankara(),
        "live.t39_33.json": live_east_neighbor(),
        "model.t39_32.json": model_ankara(),
        "spots.t39_32.json": spots_ankara(),
        "spots.t36_27.json": spots_datca(),
        "sea.t36_27.json": sea_datca(),
        "metrics.json": metrics(),
        "light.t39_32.json": light_ankara(),
        "climate.t36_27.json": climate_datca(),
    }
    header, body = travel_ankara()
    files["travel.t39_32.json"] = header
    for name, obj in files.items():
        (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    (OUT / "travel.t39_32.bin").write_bytes(body)
    print(f"wrote {len(files) + 1} fixtures to {OUT}")


if __name__ == "__main__":
    main()
