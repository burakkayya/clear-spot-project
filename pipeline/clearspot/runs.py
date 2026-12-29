"""Pipeline runs: live (every 10 min) and model (each ECMWF run) tiles for many 1° tiles."""
from __future__ import annotations

import json
import logging
import math
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Callable

import numpy as np
import pandas as pd
import xarray as xr

from .config import GRID_STEP, MODEL_STEP, NOWCAST_STEPS, RAW_DIR, STEP_MINUTES, Settings
from .export.encode import iso
from .export.index import update_index
from .export.live import build_live_tile
from .export.model import build_model_tile
from .export.validate import validate
from .publish import Publisher, get_publisher
from .scoring.inversion import fog_top_m
from .scoring.icing import icy
from .scoring.precip import rate_and_type
from .scoring.regrid import to_grid, to_times
from .scoring import sunmodel
from .scoring.sunprob import sun_probability, sun_share
from .sources import cmems, ecmwf
from .sun.clearsky import dni_clear_grid, linke_for
from .sun.geometry import solar_position_fast
from .tiles import grid_coords

log = logging.getLogger(__name__)

ARCHIVE_DIR = __import__('pathlib').Path(__import__('os').environ.get('CLEARSPOT_ARCHIVE', '/data/archive'))
OPER_SFC = ["tcc", "lcc", "mcc", "hcc", "2t", "10u", "10v", "tp", "ptype", *sunmodel.FIELDS]
PL_LEVELS = [1000, 925, 850, 700]
MODEL_HOURS = 48
OPER_STEPS = list(range(0, 145, 3)) + list(range(150, 241, 6))
LIVE_LAYERS: list[Callable] = []  # satellite nowcast hooks (active with EUMETSAT credentials)
if Settings.from_env().has_eumetsat:
    from .nowcast.layer import satellite_layer
    LIVE_LAYERS.append(satellite_layer)
Source = Callable[..., xr.Dataset]


def _naive(t) -> pd.Timestamp:
    ts = pd.Timestamp(t)
    return ts.tz_convert("UTC").tz_localize(None) if ts.tzinfo else ts


def steps_covering(run: datetime, start, end, available=OPER_STEPS) -> list[int]:
    h0 = (_naive(start) - _naive(run)).total_seconds() / 3600
    h1 = (_naive(end) - _naive(run)).total_seconds() / 3600
    inside = [s for s in available if h0 <= s <= h1]
    before = [s for s in available if s < h0][-1:]
    after = [s for s in available if s > h1][:1]
    return before + inside + after


def _orography(source: Source, run: datetime) -> xr.DataArray | None:
    try:
        z = source(run, [0], ["z"])["z"]
        return (z.isel(step=0) if "step" in z.dims else z) / 9.80665
    except Exception as exc:  # orography is optional (falls back to sea level)
        log.warning("orography unavailable: %s", exc)
        return None


def _elevation(orog: xr.DataArray | None, lat, lon) -> np.ndarray:
    if orog is None:
        return np.zeros((len(lat), len(lon)))
    return np.maximum(to_grid(orog, lat, lon).values, 0.0)


def _precip_rate(tp: xr.DataArray) -> xr.DataArray:
    """mm/h from accumulated tp (m), assigned to the end of each interval."""
    vt = pd.DatetimeIndex(tp["valid_time"].values)
    vals = np.asarray(tp.values, float)
    if len(vt) < 2:
        return tp * 0
    dt_h = (np.diff(vt.values) / np.timedelta64(1, "h")).astype(float)
    d = np.diff(vals, axis=0) * 1000.0 / dt_h.reshape((-1,) + (1,) * (vals.ndim - 1))
    d = np.concatenate([d[:1], d], axis=0)
    return tp.copy(data=np.clip(d, 0, None))


def _sunprob_grid(sfc: xr.Dataset, times: pd.DatetimeIndex, lat, lon, alt) -> tuple[np.ndarray, np.ndarray]:
    """Sun probability, and the same without low cloud (what a place above the fog/stratus top sees)."""
    la, lo = np.meshgrid(lat, lon, indexing="ij")
    cl = {k: to_grid(to_times(sfc[k], times, clamp=(0, 1)), lat, lon).values for k in ("lcc", "mcc", "hcc")}
    el, _ = solar_position_fast(times, la, lo)
    linke = linke_for(times[0], float(np.mean(lat)), float(np.mean(lon)))
    dni = dni_clear_grid(times, el, alt, linke)
    share = sun_share(cl["lcc"], cl["mcc"], cl["hcc"])
    if sunmodel.available(sfc):  # sure only when both are: airport observers found that better than either alone
        share = np.minimum(share, sunmodel.sun_chance(sfc, times, lat, lon))
    sun = sun_probability(dni, share, el)
    above = sun_probability(dni, sun_share(0.0, cl["mcc"], cl["hcc"]), el)
    return sun, above


def _road_ice(sfc: xr.Dataset, times: pd.DatetimeIndex, lat, lon) -> np.ndarray:
    """1 where 2 m temperature drops to ≤ 1 °C within the live window after ≥ 0.5 mm in the last 12 h (spec §6.4)."""
    vt = pd.DatetimeIndex(np.asarray(sfc["tp"]["valid_time"].values))
    start = max(_naive(times[0]) - pd.Timedelta(hours=12), vt.min())
    acc = to_grid(to_times(sfc["tp"], pd.DatetimeIndex([start, _naive(times[0])]), clamp=(0, None)), lat, lon).values
    wet_mm = np.clip(acc[1] - acc[0], 0, None) * 1000.0
    t_min = to_grid(to_times(sfc["2t"], times), lat, lon).values.min(axis=0) - 273.15
    return icy(t_min, wet_mm).astype(np.uint8)


def _hourly(sfc: xr.Dataset, hours: pd.DatetimeIndex, tid: str) -> dict[str, np.ndarray]:
    hl, hn = grid_coords(tid, MODEL_STEP)
    t2m = to_grid(to_times(sfc["2t"], hours), hl, hn).values - 273.15
    u = to_grid(to_times(sfc["10u"], hours), hl, hn).values
    v = to_grid(to_times(sfc["10v"], hours), hl, hn).values
    speed = np.hypot(u, v)
    dir_from = np.degrees(np.arctan2(-u, -v)) % 360
    return {"t2m": np.clip(np.rint(t2m), -128, 127).astype(np.int8),
            "wind10": np.clip(np.rint(speed * 4), 0, 255).astype(np.uint8),
            "windDir": (np.rint(dir_from / 2) % 180).astype(np.uint8)}


def live_fields(tid: str, times: pd.DatetimeIndex, sfc: xr.Dataset, pl: xr.Dataset,
                orog: xr.DataArray | None) -> tuple[dict, dict]:
    lat, lon = grid_coords(tid, GRID_STEP)
    alt = _elevation(orog, lat, lon)
    sun, sun_above = _sunprob_grid(sfc, times, lat, lon, alt)
    tcc = to_grid(to_times(sfc["tcc"], times, clamp=(0, 1)), lat, lon).values
    clear = np.clip(np.rint((1 - tcc) * 100), 0, 100).astype(np.uint8)
    rate = to_grid(to_times(_precip_rate(sfc["tp"]), times, clamp=(0, None)), lat, lon).values
    ptype = np.rint(to_grid(to_times(sfc["ptype"], times), lat, lon).values)
    rate_u8, type_u8 = rate_and_type(rate, ptype)
    t0 = times[:1]
    tl = {lev: to_grid(to_times(pl["t"].sel(level=lev), t0), lat, lon).values[0] - 273.15 for lev in PL_LEVELS}
    zl = {lev: to_grid(to_times(pl["gh"].sel(level=lev), t0), lat, lon).values[0] for lev in PL_LEVELS}
    lcc0 = to_grid(to_times(sfc["lcc"], t0, clamp=(0, 1)), lat, lon).values[0]
    t2m0 = to_grid(to_times(sfc["2t"], t0), lat, lon).values[0] - 273.15
    fog = fog_top_m(tl, zl, lcc0, alt, t2m0)
    fields = {"sunProb": sun, "precipRate": rate_u8, "precipType": type_u8, "fogTopM": fog, "clearProb": clear,
              "sunProbAboveFog": sun_above, "roadIce": _road_ice(sfc, times, lat, lon)}
    return fields, _hourly(sfc, pd.DatetimeIndex([times[0] + pd.Timedelta(hours=h) for h in range(6)]), tid)


def _layers(settings: Settings) -> dict[str, str]:
    return {"ecmwf": "ok", "fci": "ok" if (settings.has_eumetsat and LIVE_LAYERS) else "disabled",
            "hsaf": "disabled", "cmems": "ok" if settings.has_cmems else "disabled",
            "s2": "ok" if settings.has_cdse else "disabled", "sarah": "ok" if settings.has_cmsaf else "disabled"}


def run_live(now: datetime, tiles: list[str], *, source: Source = ecmwf.fetch, run: datetime | None = None,
             publisher: Publisher | None = None, settings: Settings | None = None) -> dict[str, str]:
    settings = settings or Settings.from_env()
    publisher = publisher or get_publisher(settings)
    now = now.astimezone(timezone.utc)
    valid_from = now.replace(minute=now.minute - now.minute % STEP_MINUTES, second=0, microsecond=0)
    times = pd.DatetimeIndex([_naive(valid_from) + pd.Timedelta(minutes=STEP_MINUTES * k) for k in range(NOWCAST_STEPS)])
    run = run or ecmwf.latest_run(now, require_step=24)
    steps = steps_covering(run, times[0] - pd.Timedelta(hours=12), times[-1])  # 12 h back for road ice
    sfc = source(run, steps, OPER_SFC)
    pl = source(run, steps, ["t", "gh"], levels={"t": PL_LEVELS, "gh": PL_LEVELS})
    orog = _orography(source, run)
    issued = iso(now)
    out: dict[str, str] = {}
    for tid in tiles:
        try:
            fields, hourly = live_fields(tid, times, sfc, pl, orog)
        except Exception as exc:  # one broken tile must not hold back the others or the index
            log.warning("live tile %s failed: %s", tid, exc)
            continue
        sources = ["ecmwf-ifs"]
        for layer in LIVE_LAYERS:
            try:
                fields, extra = layer(tid, times, fields)
                sources += extra
            except Exception as exc:  # a satellite problem must never stop the model-based tiles
                log.warning("live layer %s failed for %s: %s", getattr(layer, "__name__", layer), tid, exc)
        tile = validate("live", build_live_tile(tid, now, valid_from, fields, hourly, sources))
        try:
            from .verify.archive import record
            record(ARCHIVE_DIR, now, tid, fields["sunProb"])
        except Exception as exc:  # the archive must never block publishing
            log.warning("archive failed for %s: %s", tid, exc)
        publisher.put_json_gz(f"v1/live/{tid}.json.gz", tile)
        out[tid] = issued
    update_index(publisher, {t: {"live": issued} for t in out}, _layers(settings), now=now)
    return out


def _members_first(da: xr.DataArray) -> xr.DataArray:
    return da.transpose(*[d for d in ("number", "step") if d in da.dims], ...)


def _part_means(prob: np.ndarray, per_part: int) -> np.ndarray:
    """(days*3*per_part, y, x) uint8 with 255=night → (days, 3, y, x) means ignoring night."""
    p = prob.astype(float)
    p[prob == 255] = np.nan
    days = p.shape[0] // (3 * per_part)
    p = p.reshape(days, 3, per_part, *p.shape[1:])
    with np.errstate(all="ignore"):
        m = np.nanmean(p, axis=2)
    return np.where(np.isnan(m), 255, np.rint(m)).astype(np.uint8)


def _step_hours(ds: xr.Dataset) -> np.ndarray:
    st = np.asarray(ds["step"].values)
    return (st / np.timedelta64(1, "h")).astype(int) if np.issubdtype(st.dtype, np.timedelta64) else st.astype(int)


def run_model(now: datetime, tiles: list[str], *, source: Source = ecmwf.fetch, run: datetime | None = None,
              publisher: Publisher | None = None, settings: Settings | None = None) -> dict[str, str]:
    settings = settings or Settings.from_env()
    publisher = publisher or get_publisher(settings)
    now = now.astimezone(timezone.utc)
    run = run or ecmwf.latest_run(now, stream="enfo", require_step=348)
    d0: date = run.date()
    # tomorrow + day after: 05–14 UTC = 08–17 Istanbul, three parts of three hours
    block_dates = [d0 + timedelta(days=1), d0 + timedelta(days=2)]
    btimes = pd.DatetimeIndex([pd.Timestamp(d) + pd.Timedelta(hours=h, minutes=30) for d in block_dates for h in range(5, 14)])
    # the next two days hour by hour (values at half past), for "when is it sunny near me today?"
    h0 = pd.Timestamp(_naive(now)).floor("h")
    htimes = pd.DatetimeIndex([h0 + pd.Timedelta(hours=k, minutes=30) for k in range(MODEL_HOURS)])
    # same fields as the live run, so both share the downloaded files
    sfc = source(run, steps_covering(run, min(btimes[0], htimes[0]), max(btimes[-1], htimes[-1])), OPER_SFC)
    orog = _orography(source, run)
    days = [d0 + timedelta(days=k) for k in range(15)]
    ens = source(run, [12 + 24 * k for k in range(15)], ["tcc", "2t"], stream="enfo")
    t_oper = source(run, OPER_STEPS, ["2t"])
    eps = []
    for step in (240, 360):  # each file holds the 24 h windows up to its step; use whichever arrived
        try:
            eps.append(source(run, [step], ["tpg1"], stream="enfo", type_="ep"))
        except Exception as exc:
            log.warning("precip probability %s h unavailable: %s", step, exc)
    ep = xr.concat(eps, dim="step").drop_duplicates("step").sortby("step") if eps else None
    issued = iso(now)
    for tid in tiles:
        lat, lon = grid_coords(tid, MODEL_STEP)
        alt = _elevation(orog, lat, lon)
        blocks = _part_means(_sunprob_grid(sfc, btimes, lat, lon, alt)[0], per_part=3)
        rain = to_grid(to_times(_precip_rate(sfc["tp"]), htimes, clamp=(0, None)), lat, lon).values
        hours = {"start": h0.to_pydatetime().replace(tzinfo=timezone.utc), **_hourly(sfc, htimes, tid),
                 "sunProb": _sunprob_grid(sfc, htimes, lat, lon, alt)[0],
                 "rain": np.clip(np.rint(rain * 10), 0, 254).astype(np.uint8)}
        tcc = to_grid(_members_first(ens["tcc"]), lat, lon).values  # (number, 15, y, x) or (15, y, x)
        if tcc.ndim == 3:
            tcc = tcc[None]
        sun_daily = np.rint((tcc < 0.5).mean(axis=0) * 100).astype(np.uint8)
        spread = np.clip(np.rint(tcc.std(axis=0) * 200), 0, 100).astype(np.uint8)
        t2 = to_grid(t_oper["2t"], lat, lon).values - 273.15
        vt = pd.DatetimeIndex(t_oper["valid_time"].values)
        tmax = np.zeros((15, len(lat), len(lon)))
        tmin = np.zeros_like(tmax)
        ens_t = to_grid(_members_first(ens["2t"]), lat, lon).values - 273.15
        ens_mean = ens_t.mean(axis=0) if ens_t.ndim == 4 else ens_t
        ranges = []
        for k, d in enumerate(days):
            sel = (vt.date == d)
            if sel.sum() >= 2:
                tmax[k], tmin[k] = t2[sel].max(axis=0), t2[sel].min(axis=0)
                ranges.append(tmax[k] - tmin[k])
            else:  # beyond the deterministic range: ensemble-mean afternoon value minus mean diurnal range
                tmax[k] = ens_mean[k]
                tmin[k] = ens_mean[k] - (np.mean(ranges, axis=0) if ranges else 8.0)
        precip = np.zeros((15, len(lat), len(lon)), np.uint8)
        if ep is not None:
            ends = _step_hours(ep)
            tp = to_grid(ep["tpg1"], lat, lon).values
            tp = tp if tp.ndim == 3 else tp[None]
            for k in range(15):
                idx = int(np.argmin(np.abs(ends - 24 * (k + 1))))
                if abs(ends[idx] - 24 * (k + 1)) <= 12:  # no window near this day: leave 0 rather than borrow another day
                    precip[k] = np.clip(np.rint(np.nan_to_num(tp[idx])), 0, 100).astype(np.uint8)
        tile = build_model_tile(
            tid, run, now,
            {"dates": [d.isoformat() for d in block_dates], "sunProb": blocks},
            {"dates": [d.isoformat() for d in days], "sunProb": sun_daily, "precipProb": precip,
             "tmax": np.clip(np.rint(tmax), -128, 127).astype(np.int8),
             "tmin": np.clip(np.rint(tmin), -128, 127).astype(np.int8), "ensembleSpread": spread}, hours)
        publisher.put_json_gz(f"v1/model/{tid}.json.gz", validate("model", tile))
    update_index(publisher, {t: {"model": issued} for t in tiles}, {"ecmwf": "ok"}, now=now)
    return {t: issued for t in tiles}


def _nearest_valid(da: xr.DataArray, lat: float, lon: float, radius: float = 0.6) -> np.ndarray:
    """Time series at the nearest grid cell that has sea data (wave fields are NaN over land)."""
    box = da.sel(latitude=slice(lat - radius, lat + radius), longitude=slice(lon - radius, lon + radius))
    vals = np.asarray(box.values, float)
    if vals.size == 0:
        return np.zeros(da.sizes.get("time", 1))
    la, lo = np.meshgrid(box["latitude"].values, box["longitude"].values, indexing="ij")
    ok = ~np.isnan(vals).any(axis=0)
    if not ok.any():
        return np.zeros(vals.shape[0])
    d = (la - lat) ** 2 + (lo - lon) ** 2
    d[~ok] = np.inf
    i, j = np.unravel_index(np.argmin(d), d.shape)
    return vals[:, i, j]


class SeaClarity:
    """Measured clarity in front of each spot: Copernicus Marine first, Sentinel-2 at 20 m for the coves it cannot see into.

    Measuring all of Turkey takes minutes to an hour, so `refresh` runs once a day beside the live loop and run_sea only reads the result.
    """
    KEEP_DAYS = 14.0
    MAX_GAP = 25.0  # a bright sand bed under shallow clear water looks like mud at 20 m; then the coarser product is right

    def __init__(self, settings: Settings, folder: Path | None = None, marine=None, space=None):
        from .sources import sentinel2
        both = settings.has_cdse and settings.has_cmems
        self.layers = {"cmems": "ok" if settings.has_cmems else "disabled", "s2": "ok" if both else "disabled"}
        self.folder = folder or RAW_DIR / "clarity"
        self._marine, self._space = marine or (lambda: cmems.Marine(settings)), space or (lambda: sentinel2.DataSpace(settings) if both else None)

    def read(self, tid: str, now: datetime) -> dict[str, dict]:
        """{spot id: {score, at, source}} as last measured, without the answers that have grown old."""
        path = self.folder / f"{tid}.json"
        if self.layers["cmems"] != "ok" or not path.exists():
            return {}
        oldest = _naive(now) - pd.Timedelta(days=self.KEEP_DAYS)
        return {k: v for k, v in json.loads(path.read_text(encoding="utf-8")).items() if pd.Timestamp(v["at"]) >= oldest}

    def refresh(self, tiles: dict[str, list[dict]], now: datetime) -> dict[str, int]:
        """tiles: {tile: its spots}. One broken tile or service costs only its own answers."""
        done: dict[str, int] = {}
        marine, space = self._marine(), self._space()
        t = _naive(now)
        for tid, spots in tiles.items():
            at = {s["id"]: (s["lat"], s["lon"], s["sea"]["normalDeg"]) for s in spots if s.get("sea")}
            if not at:
                continue
            try:
                found = marine.measure(at, now)
                narrow = {k: v for k, v in at.items() if k not in found or found[k].late > 0}
                fine = space.measure(narrow, now, marine.turbidity_map) if space and narrow else {}
            except Exception as exc:
                log.warning("clarity %s failed: %s", tid, exc)
                continue
            for k, m in fine.items():
                old = found.get(k)
                if old is None or (m.rank(t) < old.rank(t) and abs(m.score - old.score) <= self.MAX_GAP):
                    found[k] = m
            self.folder.mkdir(parents=True, exist_ok=True)
            tmp = self.folder / f"{tid}.tmp"
            tmp.write_text(json.dumps({k: {"score": round(m.score, 1), "at": m.at.isoformat(), "source": m.source} for k, m in found.items()}), encoding="utf-8")
            tmp.replace(self.folder / f"{tid}.json")
            done[tid] = len(found)
        return done


def run_sea(now: datetime, tiles: list[str], *, source: Source = ecmwf.fetch, run: datetime | None = None,
            publisher: Publisher | None = None, settings: Settings | None = None,
            clear: SeaClarity | None = None, fine: Callable[[pd.DatetimeIndex], cmems.Waves] | None = None) -> dict[str, str]:
    """`fine` reads the finer wave forecast; where it is missing or does not know the water, ECMWF's waves stand."""
    from .export.sea import build_sea_tile
    from .scoring import sea as S
    from .terrain.dem import offset

    settings = settings or Settings.from_env()
    publisher = publisher or get_publisher(settings)
    now = now.astimezone(timezone.utc)
    start = now.replace(hour=now.hour - now.hour % 3, minute=0, second=0, microsecond=0)
    hours = [start + timedelta(hours=3 * k) for k in range(25)]
    times = pd.DatetimeIndex([_naive(h) for h in hours])
    run = run or ecmwf.latest_run(now, stream="wave", require_step=72)
    steps = [s for s in steps_covering(run, times[0], times[-1]) if s <= 144]
    wave = source(run, steps, ["swh", "mwd", "mwp", "pp1d"], stream="wave")
    met = source(run, steps, ["10u", "10v", "tp"])
    series = {k: to_times(wave[k], times) for k in ("swh", "mwp", "pp1d")}
    rad = np.radians(wave["mwd"])
    sin_t, cos_t = to_times(np.sin(rad), times), to_times(np.cos(rad), times)
    u, v = to_times(met["10u"], times), to_times(met["10v"], times)
    tp = met["tp"]
    issued = iso(now)
    done: dict[str, str] = {}
    clear = clear or SeaClarity(settings)
    finer = fine(times) if fine else None
    for tid in tiles:
        static = publisher.get_json(f"v1/static/{tid}/spots.json.gz")
        if not static:
            continue
        out: dict[str, dict] = {}
        measured = clear.read(tid, now)
        for spot in static["spots"]:
            sea = spot.get("sea")
            if not sea:
                continue
            olat, olon = (float(x) for x in offset(spot["lat"], spot["lon"], sea["normalDeg"], 2000.0))
            near = finer.at(olat, olon) if finer else None
            hs_off = [S.offshore_wave(float(h)) for h in np.nan_to_num(_nearest_valid(series["swh"], olat, olon))] if near is None else [S.offshore_wave_fine(float(h), near[0]) for h in near[1]]
            period = np.nan_to_num(_nearest_valid(series["mwp"], olat, olon), nan=5.0)
            peak = np.nan_to_num(_nearest_valid(series["pp1d"], olat, olon), nan=6.0)
            mwd = np.degrees(np.arctan2(_nearest_valid(sin_t, olat, olon), _nearest_valid(cos_t, olat, olon))) % 360
            uu = to_grid(u, [spot["lat"]], [spot["lon"]]).values[:, 0, 0]
            vv = to_grid(v, [spot["lat"]], [spot["lon"]]).values[:, 0, 0]
            speed = np.hypot(uu, vv)
            wind_from = np.degrees(np.arctan2(-uu, -vv)) % 360
            tp_pt = to_grid(tp, [spot["lat"]], [spot["lon"]]).values[:, 0, 0]
            tp_t = np.interp(times.values.astype("int64"), pd.DatetimeIndex(tp["valid_time"].values).values.astype("int64"), tp_pt)
            rec = {k: [] for k in ("hs", "cls", "swellH", "windSeaH", "periodS", "dirDeg", "clarity", "foam")}
            seen = measured.get(spot["id"])
            if seen:
                rec["clarityMeasuredAt"] = iso(pd.Timestamp(seen["at"]).to_pydatetime().replace(tzinfo=timezone.utc))
            for k in range(len(times)):
                hs = max(S.cove_wave(hs_off[k], float(mwd[k]), sea["exposure"], S.SHELTER_M if near is None else S.SHELTER_FINE_M),  # the model's wave holds the open sea's wind waves
                         S.local_wind_sea(float(speed[k]), float(wind_from[k]), sea["exposure"]))
                swell, wind_sea = S.split_swell(hs, float(period[k]), float(peak[k]), float(speed[k]))
                back = max(0, k - 24)  # 72 h earlier (or the run start)
                rain72 = max(0.0, float(tp_t[k] - tp_t[back]) * 1000)
                onshore = float(speed[k]) * max(0.0, np.cos(np.radians(wind_from[k] - sea["normalDeg"])))
                rec["hs"].append(round(hs, 2)); rec["cls"].append(S.wave_class(hs))
                rec["swellH"].append(round(swell, 2)); rec["windSeaH"].append(round(wind_sea, 2))
                rec["periodS"].append(round(float(period[k]), 1)); rec["dirDeg"].append(round(float(mwd[k])))
                rec["clarity"].append(S.clarity(seen["score"] if seen else None, hs, sea["substrate"], rain72, sea["riverMouthKm"]))
                rec["foam"].append(S.foam(hs, onshore))
            out[spot["id"]] = rec
        publisher.put_json_gz(f"v1/sea/{tid}.json.gz", build_sea_tile(tid, now, hours, out))
        done[tid] = issued
    update_index(publisher, {t: {"sea": issued} for t in done}, clear.layers, now=now)
    return done
