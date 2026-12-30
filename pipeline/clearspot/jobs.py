"""Entry points for the slower jobs; each module is filled by its task."""
from __future__ import annotations

from datetime import datetime


def _todo(name: str):
    def run(args, now: datetime) -> None:
        raise SystemExit(f"'{name}' is not available yet")
    return run



def heights(args, now: datetime) -> None:
    """Monthly, before the map tiles are built: heights for buildings OpenStreetMap has none for, measured from their shadows."""
    import logging
    import tempfile
    from pathlib import Path

    from .buildings.heights import measure, save, write
    from .candidates.osm_extract import clip, prefilter
    from .cli import resolve_tiles
    from .config import RAW_DIR
    from .tiles import tile_bounds

    osm = RAW_DIR / "osm" / "turkey-latest.osm.pbf"
    layer = prefilter(osm, RAW_DIR / "osm" / "layers")["buildings"]
    found: dict[str, float] = {}
    for tid in resolve_tiles(args.tiles):
        with tempfile.TemporaryDirectory() as tmp:
            found |= measure(clip(layer, tile_bounds(tid), Path(tmp) / "b.osm.pbf"), now)
        save(RAW_DIR / "osm" / "heights.json", found)
        logging.getLogger("clearspot.heights").info("%s: %d heights so far", tid, len(found))
    write(found, layer, [osm, layer])  # the layer last, so it stays newer than the file it came from


def static(args, now: datetime) -> None:
    """Monthly: candidates, horizon, shelter, access and sea attributes per tile."""
    import logging

    from .candidates.osm_extract import extract, prefilter
    from .cli import resolve_tiles
    from .config import RAW_DIR, Settings
    from .export.encode import iso
    from .export.index import update_index
    from .export.static import build_spots_tile
    from .publish import get_publisher
    from .terrain.dem import Sampler, ensure_tiles

    log = logging.getLogger("clearspot.static")
    tiles = resolve_tiles(args.tiles)
    files = prefilter(RAW_DIR / "osm" / "turkey-latest.osm.pbf", RAW_DIR / "osm" / "layers")
    cands = extract(files["candidates"], tiles)
    terraces = extract(files["cafes"], tiles)
    pub = get_publisher(Settings.from_env())
    done = {}
    for tid in tiles:
        sampler = Sampler(ensure_tiles([tid], neighbors=True))
        tile = build_spots_tile(tid, cands[tid] + terraces[tid], sampler, osm_files=files, now=now)
        pub.put_json_gz(f"v1/static/{tid}/spots.json.gz", tile)
        done[tid] = {"static": iso(now)}
        log.info("%s: %d spots", tid, len(tile["spots"]))
        update_index(pub, {tid: done[tid]}, {}, now=now)


def terrain(args, now: datetime) -> None:
    """Monthly: terrain-RGB PMTiles (z8–12) used by the 3D scene."""
    import logging

    from .cli import resolve_tiles
    from .config import OUT_DIR
    from .terrain.dem import Sampler, ensure_tiles
    from .terrain.rgb_tiles import build

    tiles = resolve_tiles(args.tiles)
    sampler = Sampler(ensure_tiles(tiles, neighbors=False))
    n = build(tiles, sampler, OUT_DIR / "tiles" / "terrain.pmtiles")
    logging.getLogger("clearspot.terrain").info("terrain: %d tiles for %d areas", n, len(tiles))


def light(args, now: datetime) -> None:
    """Monthly (the source is yearly): night-sky brightness per tile, from satellite night lights."""
    from .cli import resolve_tiles
    from .config import Settings
    from .export.encode import iso
    from .export.index import update_index
    from .export.light import build_light_tile
    from .publish import get_publisher
    from .scoring.skyglow import SkyGlow
    from .sources import viirs
    from .tiles import tile_bounds

    tiles = resolve_tiles(args.tiles)
    boxes = [tile_bounds(t) for t in tiles]
    w, s, e, n = min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)
    rad, transform, crs = viirs.radiance(viirs.ensure(), (w - 5, s - 4, e + 5, n + 4))  # lights abroad count too
    glow = SkyGlow(rad, transform, crs, (w, s, e, n))
    pub = get_publisher(Settings.from_env())
    for tid in tiles:
        pub.put_json_gz(f"v1/light/{tid}.json.gz", build_light_tile(tid, glow, f"viirs-{viirs.YEAR}"))
    update_index(pub, {tid: {"light": iso(now)} for tid in tiles}, {}, now=now)


def sea(args, now: datetime) -> None:
    from .cli import resolve_tiles
    from .config import Settings
    from .runs import run_sea
    from .sources import cmems

    print(run_sea(now, resolve_tiles(args.tiles), fine=cmems.Waves if Settings.from_env().has_cmems else None))


def clarity(args, now: datetime) -> None:
    """Daily: how clear the sea is in front of each spot, measured from space (Copernicus Marine, Sentinel-2)."""
    from .cli import resolve_tiles
    from .config import Settings
    from .publish import get_publisher
    from .runs import SeaClarity

    settings = Settings.from_env()
    if not settings.has_cmems:
        raise SystemExit("clarity skipped: no Copernicus Marine account")
    pub = get_publisher(settings)
    spots = {tid: (pub.get_json(f"v1/static/{tid}/spots.json.gz") or {}).get("spots", []) for tid in resolve_tiles(args.tiles)}
    print(SeaClarity(settings).refresh(spots, now))


def travel(args, now: datetime) -> None:
    """Monthly: OSRM travel tables per tile (needs the osrm service)."""
    import logging

    from .cli import resolve_tiles
    from .config import Settings
    from .export.encode import iso
    from .export.index import update_index
    from .export.validate import validate
    from .publish import get_publisher
    from .routing.travel import build_travel
    from .tiles import tile_id

    log = logging.getLogger("clearspot.travel")
    pub = get_publisher(Settings.from_env())
    for tid in resolve_tiles(args.tiles):
        lat, lon = (int(x) for x in tid[1:].split("_"))
        spots = []
        for dl in (-1, 0, 1):
            for dn in (-1, 0, 1):
                st = pub.get_json(f"v1/static/t{lat + dl}_{lon + dn}/spots.json.gz")
                if st:
                    spots += st["spots"]
        if not spots:
            log.info("%s: no spots nearby, skipped", tid)
            continue
        header, body = build_travel(tid, spots)
        pub.put_json(f"v1/travel/{tid}.json", validate("travel", header))
        pub.put_bytes_gz(f"v1/travel/{tid}.bin.gz", body)
        update_index(pub, {tid: {"travel": iso(now)}}, {}, now=now)
        log.info("%s: %d origins × %d spots", tid, 400, len(header["dests"]))


def _verify_day(day, pub, now) -> dict:
    from .config import Settings
    from .runs import ARCHIVE_DIR
    from .sources import LayerDisabled
    from .verify import archive, sarah, seen
    from .verify.compare import compare
    from .verify.metrics import write_metrics

    import os
    from pathlib import Path

    from .config import OUT_DIR
    from .verify import weekly
    from .verify.feedback import aggregate

    fb_db = Path(os.environ.get("CLEARSPOT_FEEDBACK_DB", "/data/feedback.sqlite"))
    try:
        fb = aggregate(fb_db, today=day) if fb_db.exists() else {}
    except Exception as exc:  # feedback is a bonus; never block the metrics
        print(f"feedback unavailable: {exc}")
        fb = {}
    try:
        if sarah.files(day):  # measured sunlight, when someone ordered it for a closer look
            by_h, by_t = compare(archive.load(ARCHIVE_DIR, day), sarah.load_dni(day, Settings.from_env()))
        else:
            by_h, by_t = compare(archive.load(ARCHIVE_DIR, day), seen.load(day), sunny=0.5, min_lead=seen.MIN_LEAD)
    except LayerDisabled as exc:
        print(f"verification pending: {exc}")
        return write_metrics(pub, {}, weekly.with_feedback({}, fb), now=now)
    hist_path = OUT_DIR.parent / "verify" / "daily.json"
    hist, week = weekly.roll_week(weekly.load_history(hist_path), day, by_t)
    weekly.save_history(hist_path, hist)
    return write_metrics(pub, by_h, weekly.with_feedback(week, fb), now=now)


def verify(args, now: datetime) -> None:
    """Nightly: compare past forecasts with what the satellite saw (or with measured CM SAF sunlight, if it was ordered)."""
    from datetime import timedelta

    from .config import OUT_DIR, Settings
    from .publish import get_publisher
    from .verify import sarah, seen, weekly

    done = weekly.load_history(OUT_DIR.parent / "verify" / "daily.json")
    late = [(now - timedelta(days=k)).date() for k in range(7, 0, -1)]
    days = [d for d in late if d.isoformat() not in done and (sarah.files(d) or seen.files(d))] or late[-1:]
    for day in days:
        print(day, _verify_day(day, get_publisher(Settings.from_env()), now)["status"])


def backtest(args, now: datetime) -> None:
    """Replays the verification over a date range of archived forecasts."""
    from datetime import date, timedelta

    from .config import Settings
    from .publish import get_publisher

    pub = get_publisher(Settings.from_env())
    d, end = date.fromisoformat(args.date_from), date.fromisoformat(args.date_to)
    while d <= end:
        print(d, _verify_day(d, pub, now)["status"])
        d += timedelta(days=1)


def climate(args, now: datetime) -> None:
    """Monthly: ERA5 sunny-hour and calm-sea fractions per tile + flexibility per cove (years via CLEARSPOT_CLIMATE_YEARS)."""
    import logging
    import os

    import numpy as np

    from .climate import era5, flex, stats
    from .cli import resolve_tiles
    from .config import Settings
    from .export.climate import build_climate_tile
    from .export.encode import iso
    from .export.index import update_index
    from .publish import get_publisher
    from .tiles import tile_bounds

    log = logging.getLogger("clearspot.climate")
    years = [int(y) for y in os.environ.get("CLEARSPOT_CLIMATE_YEARS", str(now.year - 2)).split(",")]
    tiles = resolve_tiles(args.tiles)
    pub = get_publisher(Settings.from_env())
    sunny = {m: [] for m in range(1, 13)}
    winds = {m: [] for m in range(1, 13)}  # list of (u, v) daily-mean arrays (day, lat, lon)
    grid = None
    for y in years:
        for m in range(1, 13):
            try:
                tcc = era5.month_daylight("tcc", y, m)
                u = era5.month_daylight("u10", y, m)
                v = era5.month_daylight("v10", y, m)
            except Exception as exc:
                log.warning("ERA5 %d-%02d unavailable: %s", y, m, exc)
                continue
            grid = (tcc["latitude"].values, tcc["longitude"].values)
            sunny[m].append(stats.sunny_frac(tcc.values))
            day = tcc["time"].dt.floor("D").values
            uu = u.groupby(u["time"].dt.floor("D")).mean().values
            vv = v.groupby(v["time"].dt.floor("D")).mean().values
            winds[m].append((uu, vv))
            log.info("ERA5 %d-%02d done", y, m)
    if grid is None:
        raise SystemExit("climate: no ERA5 data could be read")
    lats, lons = grid
    for tid in tiles:
        w, s_, e, n = tile_bounds(tid)
        mi = (lats >= s_) & (lats <= n)
        mj = (lons >= w) & (lons <= e)
        static = pub.get_json(f"v1/static/{tid}/spots.json.gz") or {"spots": []}
        coves = [sp for sp in static["spots"] if sp.get("sea")]
        xy = np.array([[(sp["lon"] - w) * 85.0, (sp["lat"] - s_) * 111.0] for sp in coves]) if coves else np.zeros((0, 2))
        months, spot_flex = [], {sp["id"]: [] for sp in coves}
        for m in range(1, 13):
            if not sunny[m]:
                months.append({"sunnyHoursFrac": None}); [spot_flex[k].append(None) for k in spot_flex]; continue  # no data ≠ 0 % sun
            sf = float(np.mean([a[np.ix_(mi, mj)].mean() for a in sunny[m]]))
            speeds, oks = [], []
            for uu, vv in winds[m]:
                speeds.append(np.hypot(uu, vv)[:, mi][:, :, mj].mean(axis=(1, 2)))
                if coves:
                    per = []
                    for sp in coves:
                        i = int(np.argmin(np.abs(lats - sp["lat"]))); j = int(np.argmin(np.abs(lons - sp["lon"])))
                        sp_speed = np.hypot(uu[:, i, j], vv[:, i, j]); sp_dir = np.degrees(np.arctan2(-uu[:, i, j], -vv[:, i, j])) % 360
                        per.append(flex.cove_calm(sp_speed, sp_dir, sp["sea"]["exposure"]))
                    oks.append(np.stack(per, axis=1))
            month = {"sunnyHoursFrac": round(sf, 3), "waveCalmFrac": round(stats.calm_frac(np.concatenate(speeds)), 3)}
            months.append(month)
            if coves:
                fl = flex.flexibility(np.concatenate(oks, axis=0), xy)
                for k, sp in enumerate(coves):
                    spot_flex[sp["id"]].append(float(fl[k]))
        pub.put_json_gz(f"v1/climate/{tid}.json.gz", build_climate_tile(tid, "era5", months, spot_flex or None))
        update_index(pub, {tid: {"climate": iso(now)}}, {"era5": "ok"}, now=now)
        log.info("%s climate written (%d coves)", tid, len(coves))


def picture(args, now: datetime) -> None:
    """Every morning: "Bugün Ankara'da güneş nerede?" as a picture and a caption in a folder. A person posts it, or not."""
    import logging

    from .config import PICTURES_DIR, Settings
    from .picture.daily import make
    from .publish import get_publisher

    made = make(get_publisher(Settings.from_env()), PICTURES_DIR, now)
    logging.getLogger("clearspot.picture").info("%s", made or "no sun within reach today: no picture")


def usage(args, now: datetime) -> None:
    """How many people opened the app, and how many of a day's newcomers came back."""
    import os

    from .api.store import FeedbackStore

    pct = lambda v: "-" if v is None else f"%{v}"
    print(f"{'gün':<12}{'kişi':>6}{'yeni':>6}{'1 gün':>8}{'7 gün':>8}{'30 gün':>8}")
    for r in FeedbackStore(os.environ.get("CLEARSPOT_FEEDBACK_DB", "/data/feedback.sqlite")).usage():
        print(f"{r['day']:<12}{r['people']:>6}{r['new']:>6}{pct(r['back1']):>8}{pct(r['back7']):>8}{pct(r['back30']):>8}")
