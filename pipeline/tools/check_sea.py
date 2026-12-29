"""How right are the sea forecasts? Past ECMWF runs against what satellites measured. In the pipeline container (needs the Copernicus Marine account):

  python tools/check_sea.py runs 2026-03-12 2026-12-22 8 [part of]   wave, wind and rain forecasts of every 8th day (~75 MB each, ~2 min)
  python tools/check_sea.py waves 2026-03-07 2026-12-26              wave heights measured by ten satellites (calibrated 1 Hz product)
  python tools/check_sea.py finer [part of]                          Copernicus' finer wave model at those measurements (~1 min a run)
  python tools/check_sea.py buoys                                    five Aegean buoys against ten years of that model (~2 min), with their table
  python tools/check_sea.py clarity t36_28 2026-03-12 2026-12-27     turbidity measured in front of a tile's coves on every clear day
  python tools/check_sea.py score                                    the table

Everything lies in data/verify/seafit; files that exist are kept. The 1 km altimeter product is not used: its Sentinel-3 waves are 37 cm too
high beside the coast, measured against the other satellites and two models. No satellite sees the waves inside a small cove.
`finer` flatters that model: only its newest forecast can be read, for past days it holds waves corrected afterwards, partly with these satellites
(all but SWOT and Sentinel-6B). Satellites see 30-40 cm on a sea that buoys call calm, so `score` first brings them to the buoys' level (LEVELLED).
"""
import gzip
import json
import os
import shutil
import sys
import warnings
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")
OUT = Path("/data/verify/seafit")
SATELLITES = ("al", "c2", "cfo", "h2b", "j3", "s3a", "s3b", "s6a", "s6b", "swon")
CALM_M = 0.5
BUOYS = ("61277", "ATHOS", "HERAKLION", "LESVO", "MYKON")
LEVELLED = (0.92, -0.02)  # slope and metres: satellite heights to those of the buoys, by way of the finer model both were compared with


def runs(first: str, last: str, every: str = "8", part: str = "0", of: str = "1") -> None:
    from datetime import timezone

    from clearspot.sources import ecmwf
    tmp = ecmwf.RAW_DIR = Path(f"/data/tmp/check-sea-{part}")
    for day in pd.date_range(first, last, freq=f"{every}D")[int(part)::int(of)]:
        if (OUT / f"{day:%Y%m%d}.npz").exists():
            continue
        run = day.to_pydatetime().replace(tzinfo=timezone.utc)
        jobs = [(s, ["swh", "mwd"], "wave") for s in range(0, 73, 3)] + [(s, ["10u", "10v", "tp"], "oper") for s in range(6, 73, 6)]
        with ThreadPoolExecutor(6) as pool:
            list(pool.map(lambda j: ecmwf.download_step(run, j[0], j[1], stream=j[2]), jobs))
        w = ecmwf.fetch(run, list(range(0, 73, 3)), ["swh", "mwd"], stream="wave")
        m = ecmwf.fetch(run, list(range(6, 73, 6)), ["10u", "10v", "tp"])
        np.savez_compressed(OUT / f"{day:%Y%m%d}.npz", lat=w.latitude, lon=w.longitude, swh=w.swh.values.astype("f4"), mwd=w.mwd.values.astype("f4"), mlat=m.latitude,
                            mlon=m.longitude, u=m["10u"].values.astype("f4"), v=m["10v"].values.astype("f4"), tp=m.tp.values.astype("f4"))
        shutil.rmtree(tmp)
        print(day.date(), flush=True)


def _account() -> dict:
    return {"username": os.environ["CMEMS_USER"], "password": os.environ["CMEMS_PASS"]}


def waves(first: str, last: str) -> None:
    import copernicusmarine as cm
    (OUT / "hz1").mkdir(exist_ok=True)
    edges = [*pd.date_range(first, last, freq="60D"), pd.Timestamp(last)]
    for sat in SATELLITES:
        if (OUT / "hz1" / f"{sat}.csv.gz").exists():
            continue
        parts = []
        for a, b in zip(edges, edges[1:]):
            try:
                parts.append(cm.read_dataframe(dataset_id=f"cmems_obs-wave_glo_phy-swh_nrt_{sat}-l3_PT1S", minimum_longitude=26, maximum_longitude=42, minimum_latitude=35.3,
                                               maximum_latitude=43, start_datetime=a.isoformat(), end_datetime=b.isoformat(), disable_progress_bar=True, **_account()))
            except Exception as exc:  # not every satellite flew all year
                print(sat, a.date(), type(exc).__name__)
        if parts:
            pd.concat(parts).to_csv(OUT / "hz1" / f"{sat}.csv.gz", index=False)


def _measured() -> pd.DataFrame:
    """Every satellite wave height with the middle one of five neighbours (~35 km): single looks scatter."""
    parts = []
    for f in sorted((OUT / "hz1").glob("*.csv.gz")):
        d = pd.read_csv(f)
        d = d[(d.variable == "VAVH") & (d.value_qc == 0)][["time", "latitude", "longitude", "value"]]
        d["time"] = pd.to_datetime(d.time).dt.tz_localize(None)
        d = d.sort_values("time").reset_index(drop=True)
        d["value"] = d.groupby((d.time.diff() > pd.Timedelta(seconds=3)).cumsum()).value.rolling(5, center=True, min_periods=3).median().values
        parts.append(d.dropna())
    return pd.concat(parts, ignore_index=True)


def _after(sat: pd.DataFrame, run: str) -> pd.DataFrame:
    t0 = pd.Timestamp(run)
    o = sat[(sat.time >= t0) & (sat.time <= t0 + pd.Timedelta(hours=72))].reset_index(drop=True)
    return o.assign(run=run, lead=(o.time - t0) / pd.Timedelta(hours=1))


def finer(part: str = "0", of: str = "1") -> None:
    from clearspot.sources import cmems
    sat = _measured()
    for run in sorted(f.stem for f in OUT.glob("20*.npz"))[int(part)::int(of)]:
        path = OUT / f"finer-{run}.csv.gz"
        if path.exists():
            continue
        steps = np.arange(0, 73, 3)
        w = cmems.Waves(pd.Timestamp(run) + pd.to_timedelta(steps, "h"))
        if len(w._seas) < len(cmems.WAVES):
            print(run, "incomplete, run again", flush=True)
            continue
        o = _after(sat, run)
        at = [w.at(a, b) for a, b in zip(o.latitude, o.longitude)]
        o.assign(finer=[np.nan if h is None else np.interp(t, steps, h[1]) for h, t in zip(at, o.lead)]).to_csv(path, index=False)
        print(run, len(o), flush=True)


def buoys() -> None:
    import copernicusmarine as cm
    import xarray as xr

    from clearspot.scoring import sea as S
    folder, parts = OUT / "buoys", {}
    for name in BUOYS:
        path = OUT / f"buoy-{name}.csv.gz"
        if not path.exists():
            cm.get(dataset_id="cmems_obs-ins_med_phybgcwav_mynrt_na_irr", dataset_part="history", regex=f".*MO_TS_MO_{name}.nc", output_directory=str(folder), no_directories=True,
                   skip_existing=True, disable_progress_bar=True, **_account())
            d = xr.open_dataset(folder / f"MO_TS_MO_{name}.nc")
            h, qc = d.VHM0.values, d.VHM0_QC.values
            k = np.isfinite(h).sum(0).argmax()
            o = pd.DataFrame({"time": d.TIME.values.astype("datetime64[ns]"), "value": h[:, k], "qc": qc[:, k], "lat": d.LATITUDE.values, "lon": d.LONGITUDE.values})
            o = o[(o.qc == 1) & (o.value > 0) & o.time.between("2006-01-01", "2022-12-31")].sort_values("time").tail(12_000)
            la, lo = o.lat.median(), o.lon.median()
            m = cm.open_dataset(dataset_id="cmems_mod_med_wav_my_4.2km_PT1H-i", service="arco-time-series", variables=["VHM0"], minimum_longitude=lo - 0.07, maximum_longitude=lo + 0.07,
                                minimum_latitude=la - 0.07, maximum_latitude=la + 0.07, start_datetime=str(o.time.min())[:10], end_datetime=str(o.time.max())[:10], **_account()).VHM0.load()
            i, j = np.nonzero(np.isfinite(m.values).all(0))
            near = np.argsort((m.latitude.values[i] - la) ** 2 + ((m.longitude.values[j] - lo) * np.cos(np.radians(la))) ** 2)[:3]
            top = pd.DataFrame({"time": m.time.values.astype("datetime64[ns]"), "finer": m.values[:, i[near], j[near]].max(1)})
            pd.merge_asof(o[["time", "value"]], top, on="time", direction="nearest", tolerance=pd.Timedelta("40min")).dropna().to_csv(path, index=False)
        parts[name] = pd.read_csv(path)
    for name, d in {"all": pd.concat(parts.values(), ignore_index=True), **parts}.items():
        said, low = d.finer.map(lambda h: S.offshore_wave(h, "med")), d.value < CALM_M
        print(f"buoy {name:10s} {len(d):6d} looks, off by {abs(said - d.value).mean() * 100:.0f} cm ({(said - d.value).mean() * 100:+.0f}), word right {_word_right(said, d.value):.3f}, "
              f"under or over 50 cm right {((said < CALM_M) == low).mean():.3f}; below 50 cm: {low.sum()} looks, word right {_word_right(said[low], d.value[low]):.3f}")


def _word_right(forecast, seen) -> float:
    """How often the measured wave lies within the forecast's word, give or take the 10 cm by which two satellites differ."""
    from clearspot.scoring import sea as S
    edges = np.array([0, *(t for t, _ in S.CLASSES), 99])
    k = np.searchsorted(edges, forecast, side="right") - 1
    return ((seen >= edges[k] - 0.1) & (seen < edges[k + 1] + 0.1)).mean()


def _coves(tile: str) -> list[dict]:
    return [s for s in json.load(gzip.open(f"/data/out/v1/static/{tile}/spots.json.gz"))["spots"] if s.get("sea")]


def clarity(tile: str, first: str, last: str) -> None:
    import copernicusmarine as cm

    from clearspot.sources import cmems
    p = cmems.PRODUCTS[0]
    sea = "blk" if int(tile[1:3]) >= 41 else "med"
    var = cm.open_dataset(dataset_id=p.name.format(sea=sea), service="arco-time-series", **_account())[p.var].sortby("latitude")
    groups: dict = {}
    for s in _coves(tile):
        la, lo = cmems.offshore(s["lat"], s["lon"], s["sea"]["normalDeg"], p.offshore_m)
        groups.setdefault((round(la / 0.15), round(lo / 0.15)), {})[s["id"]] = (la, lo)
    rows, pad = [], p.radius_m / 80_000
    for g in groups.values():
        la, lo = zip(*g.values())
        box = var.sel(latitude=slice(min(la) - pad, max(la) + pad), longitude=slice(min(lo) - pad, max(lo) + pad), time=slice(first, last)).load()
        for day, field in zip(box.time.values, box.values):
            for k, q in g.items():
                v = cmems.around(field, box.latitude.values, box.longitude.values, *q, p.radius_m, p.min_pixels)
                if v is not None:
                    rows.append((k, str(day)[:10], v))
    pd.DataFrame(rows, columns=["spot", "day", "value"]).to_csv(OUT / f"clarity-{tile}.csv.gz", index=False)


def _at(z, lat, lon, hours):
    """Forecast waves, wind and rain at points (lat, lon) `hours` after the run."""
    i, j = np.nonzero(~np.isnan(z["swh"]).any(0))
    d = (np.asarray(lat)[:, None] - z["lat"][i]) ** 2 + (np.asarray(lon)[:, None] - z["lon"][j]) ** 2
    k, far = d.argmin(1), np.sqrt(d.min(1))
    a = np.clip((hours // 3).astype(int), 0, 23); w = hours / 3 - a
    wave = lambda f: f[a, i[k], j[k]] * (1 - w) + f[a + 1, i[k], j[k]] * w
    mi, mj = np.abs(z["mlat"] - np.asarray(lat)[:, None]).argmin(1), np.abs(z["mlon"] - np.asarray(lon)[:, None]).argmin(1)
    t = np.clip(hours / 6 - 1, 0, 10.999); b = t.astype(int); q = t - b
    met = lambda f: f[b, mi, mj] * (1 - q) + f[b + 1, mi, mj] * q
    rad = np.radians(z["mwd"]); u, v = met(z["u"]), met(z["v"])
    return pd.DataFrame({"hs": wave(z["swh"]), "from": np.degrees(np.arctan2(wave(np.sin(rad)), wave(np.cos(rad)))) % 360, "wind": np.hypot(u, v),
                         "wind_from": np.degrees(np.arctan2(-u, -v)) % 360, "rain": met(z["tp"]) * 1000, "far": far})


def _cove(f: dict, exposure, table: dict | None = None) -> float:
    """As run_sea does it."""
    from clearspot.scoring import sea as S
    known = not np.isnan(f.get("finer", np.nan))
    hs, shelter = (S.offshore_wave(f["finer"], "med"), S.SHELTER_FINE_M) if known else (S.offshore_wave(f["hs"]), S.SHELTER_M)
    return S.wave_in_cove(hs, f["from"], f["wind"], f["wind_from"], exposure, shelter, table)


def score() -> None:
    from clearspot.candidates.coast import exposure
    from clearspot.scoring import sea as S
    from clearspot.sources.cmems import LOOKS
    from clearspot.terrain.dem import Sampler, offset

    forecasts = {f.stem: np.load(f) for f in sorted(OUT.glob("20*.npz"))}
    sat, parts = _measured(), []
    for run, z in forecasts.items():
        path = OUT / f"finer-{run}.csv.gz"
        o = pd.read_csv(path, parse_dates=["time"], dtype={"run": str}) if path.exists() else _after(sat, run).assign(finer=np.nan)
        parts.append(pd.concat([o, _at(z, o.latitude, o.longitude, o.lead.to_numpy())], axis=1))
    df = pd.concat(parts, ignore_index=True)
    df = df[(df.far < 0.6) & df[["hs", "wind", "value"]].notna().all(axis=1)].reset_index(drop=True)

    df["value"] = (LEVELLED[1] + LEVELLED[0] * df.value).clip(lower=0)

    def line(name, forecast, seen):
        said = forecast < CALM_M
        print(f"{name:44s} {len(seen):6d} points, off by {abs(forecast - seen).mean() * 100:3.0f} cm ({(forecast - seen).mean() * 100:+3.0f}), word right {_word_right(forecast, seen):.3f}, "
              f"under or over 50 cm right {(said == (seen < CALM_M)).mean():.3f}, always 'over' would be right {(seen >= CALM_M).mean():.3f}")
    coarse = df.hs.map(S.offshore_wave)
    model = np.where((df.latitude > 40.3) & (df.longitude > 27.3), "blk", "med")
    fixed = pd.Series([c if np.isnan(h) else S.offshore_wave(h, m) for h, m, c in zip(df.finer, model, coarse)])
    off_mugla = df.latitude.between(35.9, 37.9) & df.longitude.between(26.5, 30.3)
    black = df.latitude > 40.8
    line("open sea, ECMWF as it is", df.hs, df.value); line("open sea, ECMWF levelled", coarse, df.value); line("open sea, with the finer model", fixed, df.value)
    for name, q in {"  Aegean and Mediterranean": ~black, "  Black Sea and Marmara": black, "  May-October": df.run.str[4:6].between("05", "10"), "  Muğla's coast": off_mugla,
                    "  first day": df.lead < 24, "  third day": df.lead >= 48}.items():
        line(name, fixed[q], df.value[q]); line("    ECMWF alone", coarse[q], df.value[q])
    m = df[df.latitude.between(36.05, 37.9) & df.longitude.between(26.6, 30.3)]
    land = Sampler([p for p in Path("/data/raw/dem").glob("N3[5-8]E0*.tif") if int(p.stem[-3:]) <= 30]).land
    m = m[~land(m.latitude.values, m.longitude.values)]
    ex = [exposure(a, b, land, step_m=500) for a, b in zip(m.latitude, m.longitude)]
    cove = pd.Series([_cove(f, e) for f, e in zip(m.to_dict("records"), ex)], m.index)
    line("Muğla, with the shelter rule", cove, m.value)
    near = np.array([e[int(round(d / 45)) % 8] < 20 for e, d in zip(ex, m["from"])])
    line("  land less than 10 km upwave", cove[near], m.value[near])

    files = sorted(OUT.glob("clarity-t??_??.csv.gz"))
    seen = {k: (pd.to_datetime(g.day).values, g.value.map(S.from_turbidity).values) for f in files for k, g in pd.read_csv(f).sort_values("day").groupby("spot")}
    rows = []
    for f in files:
        coves = [s for s in _coves(f.name[8:14]) if s["id"] in seen]
        at = [offset(s["lat"], s["lon"], s["sea"]["normalDeg"], 2000.0) for s in coves]
        la, lo = np.array([float(a[0]) for a in at]), np.array([float(a[1]) for a in at])
        for run, z in forecasts.items():
            for lead in range(3):
                now, day = np.datetime64(pd.Timestamp(run)), np.datetime64(pd.Timestamp(run) + pd.Timedelta(days=lead))
                fc = _at(z, la, lo, np.full(len(la), 9.0 + 24 * lead)).to_dict("records")
                for s, x in zip(coves, fc):
                    t, v = seen[s["id"]]
                    i, j = np.searchsorted(t, day), np.searchsorted(t, now)
                    if i >= len(t) or t[i] != day or j == 0 or now - t[j - 1] > np.timedelta64(14, "D"):
                        continue
                    last = v[max(0, j - LOOKS):j]
                    known, hs = float(np.median(last)) if len(last) > 2 else float(last[-1]), _cove(x, s["sea"]["exposure"], S.cove_tables().get(s["id"]))
                    rows.append((S.clarity(known, hs, s["sea"]["substrate"], x["rain"], s["sea"]["riverMouthKm"]), v[i], hs))
    c = pd.DataFrame(rows, columns=["said", "was", "hs"])
    for name, x in (("clarity", c), ("  waves over 30 cm", c[c.hs > 0.3]), ("  waves over 60 cm", c[c.hs > 0.6])):
        said, was = x.said >= 75, x.was >= 75
        print(f"{name:44s} {len(x):6d} looks, clear or not right {(said == was).mean():.3f}, said clear and was {was[said].mean():.3f}, off by {(x.said - x.was).abs().mean():.1f} of 100, "
              f"always 'clear' would be right {was.mean():.3f}")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    {"runs": runs, "waves": waves, "finer": finer, "buoys": buoys, "clarity": clarity, "score": score}[sys.argv[1]](*sys.argv[2:])
