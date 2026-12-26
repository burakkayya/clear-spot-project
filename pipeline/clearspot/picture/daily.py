"""Where is the sun in Ankara today? Picks up to three places from the app's own files and hands them to the painter."""
from __future__ import annotations

import base64
import json
import math
import os
from dataclasses import asdict, dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from ..sun.geometry import solar_position
from ..tiles import tile_id
from .paint import paint

CITY = "Ankara"
CENTRE = (39.9208, 32.8541)  # Kızılay
IN_TOWN_KM, FAR_KM = 25.0, 120.0
TRT = timezone(timedelta(hours=3))
KINDS = ("park", "garden", "viewpoint", "picnic", "peak")  # public places only: no café gets free advertising
STEP_MIN = 15
MIN_STEPS, MAX_STEPS = 4, 10  # one hour to two and a half
SUNNY, WET = 50, 3  # percent, 0.1 mm/h
PARTS = ((7.0, 11.5), (11.5, 14.5), (14.5, 21.5))  # morning, noon, afternoon (hours)
REST_DAYS = 4  # a place shown stays out for a few days, so the page is not the same every morning
MONTHS = ("Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık")
DAYS = ("Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar")


@dataclass
class Pick:
    id: str
    name: str
    start: str  # "09:30"
    end: str
    km: int


def _km(lat: float, lon: float) -> float:
    return math.hypot((lat - CENTRE[0]) * 110.54, (lon - CENTRE[1]) * 111.32 * math.cos(math.radians(CENTRE[0])))


def _hours(model: dict) -> dict:
    h, g = model["hours"], model["grid"]
    shape = (h["n"], g["nLat"], g["nLon"])
    return {"start": datetime.fromisoformat(h["start"].replace("Z", "+00:00")), "n": h["n"], "grid": g,
            **{k: np.frombuffer(base64.b64decode(h[k]), np.uint8).reshape(shape) for k in ("sunProb", "rain")}}


def _runs(ok: np.ndarray, p: np.ndarray) -> tuple[int, int, float]:
    """The longest sunny stretch as (first step, length, mean chance); of equal ones the likelier."""
    best, a = (0, 0, 0.0), None
    for k in range(len(ok) + 1):
        if k < len(ok) and ok[k]:
            a = k if a is None else a
            continue
        if a is not None:
            cand = (a, k - a, float(p[a:k].mean()))
            best = max(best, cand, key=lambda r: (min(r[1], MAX_STEPS), r[2]))
            a = None
    return best


def pick(pub, day: date, now: datetime, resting: set[str] = frozenset()) -> tuple[list[Pick], tuple[datetime, datetime]]:
    """Up to three places in town, one per part of the day; else the nearest sunny place; and that day's sunrise and sunset."""
    midnight = datetime(day.year, day.month, day.day, tzinfo=TRT)
    times = pd.date_range(midnight, periods=24 * 60 // STEP_MIN, freq=f"{STEP_MIN}min")
    el, az = solar_position(times + pd.Timedelta(minutes=STEP_MIN / 2), *CENTRE)
    up = np.nonzero(el > 0)[0]
    light = (times[up[0]].to_pydatetime(), times[up[-1]].to_pydatetime() + timedelta(minutes=STEP_MIN))
    clock = np.array([t.hour + t.minute / 60 for t in times])
    usable = (el > 0) & (clock >= PARTS[0][0]) & (times >= now)
    bins = (az // 5).astype(int) % 72

    found = []
    for tid, entry in (pub.get_json("v1/index.json") or {}).get("tiles", {}).items():
        lat0, lon0 = (int(v) for v in tid[1:].split("_"))
        if "static" not in entry or "model" not in entry or _km(min(max(CENTRE[0], lat0), lat0 + 1), min(max(CENTRE[1], lon0), lon0 + 1)) > FAR_KM:
            continue
        model, static = pub.get_json(f"v1/model/{tid}.json.gz"), pub.get_json(f"v1/static/{tid}/spots.json.gz")
        if not model or not static or "hours" not in model:
            continue
        h = _hours(model)
        step = np.array([(t - h["start"]).total_seconds() // 3600 for t in times]).astype(int)
        known = (step >= 0) & (step < h["n"])
        for s in static["spots"]:
            km = _km(s["lat"], s["lon"])
            if s["kind"] not in KINDS or s["access"] != "car" or km > FAR_KM or tile_id(s["lat"], s["lon"]) != tid:
                continue
            i, j = int((s["lat"] - lat0) / h["grid"]["dLat"]), int((s["lon"] - lon0) / h["grid"]["dLon"])
            p = np.where(known, h["sunProb"][step.clip(0, h["n"] - 1), i, j], 255).astype(float)
            rain = h["rain"][step.clip(0, h["n"] - 1), i, j]
            ok = usable & (p <= 100) & (p >= SUNNY) & (rain < WET) & (el > np.asarray(s["horizon"])[bins])
            if ok.any():
                found.append((s, km, p, ok))

    def to_pick(s, km, a, n) -> Pick:
        return Pick(s["id"], s["name"].get("tr") or s["name"]["default"], times[a].strftime("%H:%M"),
                    (times[a] + timedelta(minutes=STEP_MIN * n)).strftime("%H:%M"), round(km))

    picks: list[Pick] = []
    for lo, hi in PARTS:
        part, best = (clock >= lo) & (clock < hi), None
        for s, km, p, ok in found:
            if km > IN_TOWN_KM or s["id"] in {x.id for x in picks}:
                continue
            a, n, mean = _runs(ok & part, p)
            if n < MIN_STEPS:
                continue
            score = min(n, MAX_STEPS) / 4 * mean / 100 + s["quality"] / 25 - (3 if s["id"] in resting else 0)
            if best is None or score > best[0]:
                best = (score, to_pick(s, km, a, min(n, MAX_STEPS)))
        if best:
            picks.append(best[1])
    if not picks:
        for s, km, p, ok in sorted(found, key=lambda f: f[1]):
            a, n, _ = _runs(ok, p)
            if n >= MIN_STEPS:
                return [to_pick(s, km, a, min(n, MAX_STEPS))], light
    return picks, light


def words(picks: list[Pick]) -> tuple[str, str]:
    """The headline in two parts, quiet and loud."""
    if picks[0].km <= IN_TOWN_KM:
        return f"Bugün {CITY}’da", "güneş nerede?"
    return f"{CITY} bugün bulutlu,", f"güneş {picks[0].km} km ötede"


def caption(picks: list[Pick], day: date) -> str:
    a, b = words(picks)
    lines = [f"{a} {b} ☀️", "", *(f"{p.start}–{p.end}  {p.name}" for p in picks), "", f"{day.day} {MONTHS[day.month - 1]} {DAYS[day.weekday()]}, ClearSpot tahmini"]
    return "\n".join(lines) + "\n"


def _shown(folder: Path, day: date) -> set[str]:
    out: set[str] = set()
    for back in range(1, REST_DAYS + 1):
        f = folder / f"ankara-{day - timedelta(days=back)}.json"
        if f.exists():
            out |= {p["id"] for p in json.loads(f.read_text(encoding="utf-8"))}
    return out


def make(pub, folder: Path | str, now: datetime) -> Path | None:
    """Writes ankara-<day>.jpg, .txt (caption) and .json (what was shown). None on a day without sun within reach."""
    folder, day = Path(folder), now.astimezone(TRT).date()
    picks, light = pick(pub, day, now, _shown(folder, day))
    if not picks:
        return None
    folder.mkdir(parents=True, exist_ok=True)
    out, tmp = folder / f"ankara-{day}.jpg", folder / ".tmp.jpg"
    paint(words(picks), f"{day.day} {MONTHS[day.month - 1]} {DAYS[day.weekday()]}", picks, light, CENTRE).save(tmp, "JPEG", quality=92)
    os.replace(tmp, out)
    out.with_suffix(".txt").write_text(caption(picks, day), encoding="utf-8")
    out.with_suffix(".json").write_text(json.dumps([asdict(p) for p in picks], ensure_ascii=False), encoding="utf-8")
    return out
