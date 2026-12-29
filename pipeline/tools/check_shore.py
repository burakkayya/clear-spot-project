"""How right is the sea right at the beach? Measured from space, in the pipeline container:

  python tools/check_shore.py laser              ICESat-2 wave heights beside Mugla's coves since 2018 (NASA ATL13; needs EARTHDATA_USER/PASS, ~8 GB read, ~1 h)
  python tools/check_shore.py fields             the wave model and the wind at the hour of every pass (needs the Copernicus Marine account, ~5 min)
  python tools/check_shore.py waves [metres]     the table: which rule explains the laser within so many metres of a cove
  python tools/check_shore.py images             Sentinel-2 red light 20-450 m off the beach, summer 2026 (public archive, no account, ~7 GB read, ~25 min)
  python tools/check_shore.py clarity            the table: is the water at the beach like the water further out

Everything lies in data/verify/shore; files that exist are kept. Traps:
- ATL13's `significant_wave_ht` is measured, in steps of 2 cm, but below some 25 cm it mostly drops to 2-4 cm: it tells "calm", not how calm.
- `met_wind10_atl13` is no wind but that same wave height (height = 0.02 x wind squared). Do not feed it to a forecast that is then judged on the height.
- The laser scatters widely, so forecasts are not compared with it metre by metre. `waves` learns on the open sea, where the wave model is known to be
  good, which readings a true height gives, and asks how likely each rule makes the readings beside the coves.
"""
import glob
import gzip
import io
import json
import os
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import requests

warnings.filterwarnings("ignore")
OUT = Path("/data/verify/shore")
TILES = ("t36_27", "t36_28", "t36_29", "t37_27", "t37_28")
BOX = (27.1, 36.2, 29.6, 37.45)
COLUMNS = {"segment_lat": "lat", "segment_lon": "lon", "delta_time": "sec", "significant_wave_ht": "laser", "inland_water_body_type": "type", "qf_stdev_lseg": "flag"}
GRANULES = "https://cmr.earthdata.nasa.gov/search/granules.json"
IMAGES = "https://earth-search.aws.element84.com/v1/search"
SEA_TYPES = (6, 7)  # bay, coastal water


def coves() -> dict[str, dict]:
    return {s["id"]: s for t in TILES for s in json.load(gzip.open(f"/data/out/v1/static/{t}/spots.json.gz"))["spots"] if s.get("sea")}


class Archive(requests.Session):
    """Only NASA's sign-in host ever sees the password; the archive behind it gets a short-lived address."""

    def rebuild_auth(self, prepared, response):
        prepared.headers.pop("Authorization", None)
        if requests.utils.urlparse(prepared.url).hostname == "urs.earthdata.nasa.gov":
            prepared.prepare_auth((os.environ["EARTHDATA_USER"].strip(), os.environ["EARTHDATA_PASS"].strip()))


class Remote(io.RawIOBase):
    """A file on the archive read in blocks, so only the wanted columns are fetched."""

    def __init__(self, url: str, block: int = 1 << 19):
        first = Archive()
        first.trust_env = False
        with first.get(url, headers={"Range": "bytes=0-7"}, timeout=60, stream=True) as r:
            r.raise_for_status()
            self.url, self.size = r.url, int(r.headers["Content-Range"].split("/")[1])
        self.block, self.pos, self.have, self.http = block, 0, {}, requests.Session()

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.pos

    def seek(self, to: int, whence: int = 0) -> int:
        self.pos = to + (0, self.pos, self.size)[whence]
        return self.pos

    def _load(self, i: int) -> bytes:
        for left in (2, 1, 0):
            try:
                r = self.http.get(self.url, headers={"Range": f"bytes={i * self.block}-{min((i + 1) * self.block, self.size) - 1}"}, timeout=60)
                r.raise_for_status()
                return r.content
            except requests.RequestException:
                if not left:
                    raise

    def readinto(self, out) -> int:
        n = min(len(out), self.size - self.pos)
        if n <= 0:
            return 0
        a, b = self.pos // self.block, (self.pos + n - 1) // self.block
        for i in range(a, b + 1):
            if i not in self.have:
                self.have[i] = self._load(i)
        start = self.pos - a * self.block
        out[:n] = b"".join(self.have[i] for i in range(a, b + 1))[start:start + n]
        self.pos += n
        return n


def _pass(job: tuple[str, str]) -> str | None:
    import h5py
    name, url = job
    path, cols = OUT / "atl13" / f"{name}.npz", {}
    if path.exists():
        return None
    try:
        h = h5py.File(Remote(url), "r")
        for g in (k for k in h if k.startswith("gt")):
            beam = h[g]
            if "strong" not in str(beam.attrs.get("atlas_beam_type")) or "segment_lat" not in beam:
                continue
            la = beam["segment_lat"][:]
            i = np.flatnonzero((la > BOX[1]) & (la < BOX[3]))
            if not i.size:
                continue
            part = slice(i[0], i[-1] + 1)
            lo = beam["segment_lon"][part]
            inside = (la[part] > BOX[1]) & (la[part] < BOX[3]) & (lo > BOX[0]) & (lo < BOX[2])
            cols |= {f"{g}|{c}": beam[c][part][inside] for c in COLUMNS} if inside.any() else {}
        tmp = path.with_suffix(".tmp.npz")
        np.savez_compressed(tmp, **cols)
        tmp.replace(path)
        return None
    except Exception as exc:
        return f"{name}: {type(exc).__name__} {str(exc)[:90]}"


def laser() -> None:
    (OUT / "atl13").mkdir(parents=True, exist_ok=True)
    jobs, page = {}, 1
    while True:
        found = requests.get(GRANULES, timeout=60, params={"short_name": "ATL13", "version": "007", "provider": "NSIDC_CPRD", "bounding_box": ",".join(map(str, BOX)),
                                                           "page_size": 500, "page_num": page}).json()["feed"]["entry"]
        for e in found:
            url = next((x["href"] for x in e["links"] if x["href"].startswith("https") and x["href"].endswith(".h5")), None)
            if url:
                jobs[url.rsplit("/", 1)[1][:-3]] = url
        if len(found) < 500:
            break
        page += 1
    with ProcessPoolExecutor(16) as pool:
        for n, lost in enumerate(pool.map(_pass, jobs.items()), 1):
            if lost:
                print("lost", lost, flush=True)
            if n % 50 == 0:
                print(n, "of", len(jobs), flush=True)


def _points() -> pd.DataFrame:
    parts = []
    for f in sorted((OUT / "atl13").glob("ATL13_*.npz")):
        if f.name.endswith(".tmp.npz"):
            continue
        z = np.load(f)
        for g in sorted({n.split("|")[0] for n in z.files}):
            parts.append(pd.DataFrame({to: z[f"{g}|{c}"] for c, to in COLUMNS.items()}).assign(file=f.stem, beam=g))
    p = pd.concat(parts, ignore_index=True)
    p["hour"] = (pd.Timestamp("2018-01-01") + pd.to_timedelta(p.groupby("file").sec.transform("first"), "s")).dt.round("h")
    return p[(p.laser < 20) & p.type.isin(SEA_TYPES) & (p.flag <= 1)].reset_index(drop=True)


def fields() -> None:
    import copernicusmarine as cm
    (OUT / "fields").mkdir(parents=True, exist_ok=True)

    def source(name: str, variables: list[str], first: str, last: str | None = None):
        # chunk_size_limit=0: otherwise every single hour drags in a hundred neighbours
        return cm.open_dataset(dataset_id=name, variables=variables, service="arco-geo-series", chunk_size_limit=0, start_datetime=first, end_datetime=last,
                               minimum_longitude=26.9, maximum_longitude=29.9, minimum_latitude=35.9, maximum_latitude=37.7,
                               username=os.environ["CMEMS_USER"], password=os.environ["CMEMS_PASS"])
    waves = [source(f"cmems_mod_med_wav_{k}_4.2km_PT1H-i", ["VHM0", "VMDR"], a) for k, a in (("my", "2018-10-01"), ("anfc", "2024-12-01"))]
    winds = [source(f"cmems_obs-wind_glo_phy_{k}_l4_0.125deg_PT1H", ["eastward_wind", "northward_wind"], a) for k, a in (("my", "2018-10-01"), ("nrt", "2024-12-01"))]

    def one(hour: pd.Timestamp) -> None:
        path = OUT / "fields" / f"{hour:%Y%m%d%H}.npz"
        if path.exists():
            return
        w, a = (next(d for d in pair if hour <= pd.Timestamp(d.time.values[-1])).sel(time=hour, method="nearest").load() for pair in (waves, winds))
        np.savez_compressed(path, la=w.latitude, lo=w.longitude, hs=w.VHM0, dir=w.VMDR, wla=a.latitude, wlo=a.longitude, u=a.eastward_wind, v=a.northward_wind)
    with ThreadPoolExecutor(12) as pool:
        list(pool.map(one, sorted(_points().hour.unique())))


def _km(la, lo) -> np.ndarray:
    return np.c_[np.asarray(lo) * 111.32 * np.cos(np.radians(36.8)), np.asarray(la) * 110.57]


def _nearest(la, lo, values) -> tuple:
    from scipy.spatial import cKDTree
    i, j = np.nonzero(np.isfinite(values))
    return cKDTree(_km(la[i], lo[j])), i, j


READINGS = np.array([0, .1, .25, .33, .41, .51, .65, .85, 99])
HEIGHTS = np.log([.08, .13, .18, .25, .35, .45, .6, .85, 1.2, 2])


def readings(true: np.ndarray, laser_m: np.ndarray) -> np.ndarray:
    """Chance of each laser reading (columns) at each true height (rows), learnt where both are known."""
    seen, out = np.digitize(laser_m, READINGS) - 1, []
    for h in HEIGHTS:
        n = np.bincount(seen, np.exp(-0.5 * ((np.log(true) - h) / 0.12) ** 2), len(READINGS) - 1) + 0.5
        out.append(n / n.sum())
    return np.array(out)


def surprise(chance: np.ndarray, forecast: np.ndarray, laser_m: np.ndarray) -> np.ndarray:
    """Log-likelihood of each reading if the forecast height were the true one."""
    x = np.interp(np.log(np.clip(forecast, 0.03, 3)), HEIGHTS, np.arange(len(HEIGHTS)))
    i, seen = np.minimum(x.astype(int), len(HEIGHTS) - 2), np.digitize(laser_m, READINGS) - 1
    return np.log(chance[i, seen] * (1 - x + i) + chance[i + 1, seen] * (x - i))


def _pairs(p: pd.DataFrame, reach_km: float) -> pd.DataFrame:
    """Every pass within reach of a cove, with what each rule says for that hour from the archived waves and wind."""
    from clearspot.scoring import sea as S
    from clearspot.terrain.dem import offset
    spots, rows = coves(), []
    for hour, now in p[p.km < reach_km].groupby("hour"):
        z = np.load(OUT / "fields" / f"{hour:%Y%m%d%H}.npz")
        wave, i, j = _nearest(z["la"], z["lo"], z["hs"])
        wind, a, b = _nearest(z["wla"], z["wlo"], z["u"])
        for (file, beam, cove), q in now.groupby(["file", "beam", "cove"]):
            s, table = spots[cove], S.cove_tables().get(cove)
            if len(q) < 4 or not table:
                continue
            e = s["sea"]
            d, k = wave.query(_km(*(np.atleast_1d(np.asarray(x, float)) for x in offset(s["lat"], s["lon"], e["normalDeg"], 2000.0)))[0], k=3)
            if d[0] > 20:
                continue
            off = S.offshore_wave(float(z["hs"][i[k], j[k]].max()), "med")
            way = float(z["dir"][i[k[0]], j[k[0]]])
            n = wind.query(_km([s["lat"]], [s["lon"]])[0])[1]
            u, v = float(z["u"][a[n], b[n]]), float(z["v"][a[n], b[n]])
            at = (off, way, float(np.hypot(u, v)), float(np.degrees(np.arctan2(-u, -v)) % 360), e["exposure"])
            rows.append({"file": file, "cove": cove, "laser": q.laser.median(), "share": S.from_table(table["share"], way), "open sea": off,
                         "shelter rule 5 km": S.wave_in_cove(*at, S.SHELTER_M), "shelter rule 1 km": S.wave_in_cove(*at, S.SHELTER_FINE_M),
                         "SWAN tables": S.wave_in_cove(*at, S.SHELTER_FINE_M, table)})
    return pd.DataFrame(rows)


def waves(metres: str = "500") -> None:
    from scipy.spatial import cKDTree
    p, spots = _points(), coves()
    p["km"], k = cKDTree(_km([s["lat"] for s in spots.values()], [s["lon"] for s in spots.values()])).query(_km(p.lat, p.lon))
    p["cove"] = np.array(list(spots))[k]
    sea = p[p.km > 5].assign(hs=np.nan)
    for hour, q in sea.groupby("hour"):
        z = np.load(OUT / "fields" / f"{hour:%Y%m%d%H}.npz")
        tree, i, j = _nearest(z["la"], z["lo"], z["hs"])
        d, n = tree.query(_km(q.lat, q.lon))
        sea.loc[q.index, "hs"] = np.where(d < 3, z["hs"][i[n], j[n]], np.nan)
    sea["cell"] = (sea.lat * 110.57 // 0.7).astype(int)
    sea = sea.dropna(subset=["hs"]).groupby(["file", "beam", "cell"]).agg(n=("laser", "size"), laser=("laser", "median"), hs=("hs", "median")).query("n >= 4")
    chance = readings(0.05 + 0.89 * sea.hs.values, sea.laser.values)
    d = _pairs(p, float(metres) / 1000)
    rules = [c for c in d if c not in ("file", "cove", "laser", "share")]
    print(f"{len(d)} looks at {d.cove.nunique()} coves in {d.file.nunique()} passes; scatter learnt on {len(sea)} stretches of open sea")
    _, g = np.unique(d.file, return_inverse=True)
    draw = np.random.default_rng(0).integers(0, g.max() + 1, (2000, g.max() + 1))
    base = surprise(chance, d["SWAN tables"].values, d.laser.values)
    for r in rules:
        gap = surprise(chance, d[r].values, d.laser.values) - base
        lo, hi = np.quantile(np.bincount(g, gap)[draw].sum(1) / np.bincount(g)[draw].sum(1), [0.025, 0.975])
        calm = d.laser.values < 0.2
        rank = d[r].rank().values
        tells = 1 - (rank[calm].sum() - calm.sum() * (calm.sum() + 1) / 2) / (calm.sum() * (~calm).sum())
        print(f"  {r:18s} mean {d[r].mean():.2f} m, likelihood against the SWAN tables {gap.mean():+.3f} ({lo:+.3f} to {hi:+.3f}), tells calm from not {tells:.2f}")
    for group, q in d.groupby(pd.cut(d.share, [-1, 0.1, 0.25, 0.5, 0.75, 3])):
        if len(q) >= 10:
            tries = np.linspace(0.02, 1.5, 75)
            best = tries[np.argmax([surprise(chance, t * q["open sea"].values, q.laser.values).sum() for t in tries])]
            print(f"  share of the open sea's waves let in, by SWAN {q.share.mean():.2f}, by the laser {best:.2f} ({len(q)} looks)")


BANDS = ((20, 50), (50, 100), (100, 150), (150, 250), (350, 450))
SIZE = 120  # pixels of 10 m around a cove


def images(first: str = "2026-05-15", last: str = "2026-10-31") -> None:
    """Red less short-wave light in rings off the beach, per cove and picture; the pictures themselves are not kept."""
    import rasterio
    from pyproj import Transformer
    from rasterio.windows import Window
    from scipy.ndimage import distance_transform_edt, label
    OUT.mkdir(parents=True, exist_ok=True)
    scenes = requests.post(IMAGES, timeout=60, json={"collections": ["sentinel-2-c1-l2a"], "intersects": {"type": "Point", "coordinates": [29.10, 36.57]}, "limit": 100,
                                                     "datetime": f"{first}T00:00:00Z/{last}T00:00:00Z", "query": {"eo:cloud_cover": {"lt": 10}}}).json()["features"]
    scenes = [s for s in scenes if "T35SPA" in s["id"]]
    spots = {k: s for k, s in coves().items() if s["lon"] > 28}

    def cut(job) -> dict[str, np.ndarray]:
        scene, band = job
        out = {}
        with rasterio.open("/vsicurl/" + scene["assets"][band]["href"]) as f:
            to, size = Transformer.from_crs(4326, f.crs, always_xy=True), f.res[0]
            n = int(SIZE * 10 / size)
            for k, s in spots.items():
                x, y = to.transform(s["lon"], s["lat"])
                r, c = (v - n // 2 for v in f.index(np.floor(x / 20) * 20 + 1, np.floor(y / 20) * 20 + 19))
                if 0 <= r <= f.height - n and 0 <= c <= f.width - n:
                    out[k] = f.read(1, window=Window(c, r, n, n)).repeat(SIZE // n, 0).repeat(SIZE // n, 1)
        print(scene["id"], band, flush=True)
        return out
    names = ("red", "swir16", "scl")
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY=3, GDAL_HTTP_TIMEOUT=60, GDAL_CACHEMAX=1024), ThreadPoolExecutor(16) as pool:
        got = list(pool.map(cut, [(s, b) for s in scenes for b in names]))
    yy, xx = np.mgrid[:SIZE, :SIZE]
    away, rows = np.hypot(yy - SIZE / 2, xx - SIZE / 2) * 10, []
    for k in got[0]:
        red, swir, scl = (np.stack([got[3 * t + b][k] for t in range(len(scenes))]) for b in range(3))
        ok = (red > 0) & (swir > 0)
        red, swir = (red.astype("f4") - 1000) / 1e4, (swir.astype("f4") - 1000) / 1e4
        clear = ok & np.isin(scl, (2, 4, 5, 6, 7, 11))
        parts, n = label((np.nanmedian(np.where(clear, swir, np.nan), 0) < 0.03) & (((scl == 6) & clear).sum(0) > 0.6 * np.maximum(clear.sum(0), 1)))
        if not n:
            continue
        beach = distance_transform_edt(parts == 1 + np.argmax(np.bincount(parts.ravel())[1:])) * 10
        for t, s in enumerate(scenes):
            water = np.where((scl[t] == 6) & ok[t] & (swir[t] < 0.05), red[t] - swir[t], np.nan)
            row = {"cove": k, "time": s["properties"]["datetime"]}
            for a, b in BANDS:
                v = water[(beach >= max(a, 1)) & (beach < b) & (away <= (350 if b <= 250 else 600))]
                v = v[np.isfinite(v)]
                row[f"r{a}"] = float(np.median(v)) if v.size >= 12 else np.nan
            rows.append(row)
    pd.DataFrame(rows).to_csv(OUT / "rings.csv.gz", index=False)


def clarity() -> None:
    """The official turbidity 400 m out, moved by how much more (or less) red the water at the beach was that day than it usually is there."""
    from clearspot.scoring import sea as S
    known = pd.concat(pd.read_csv(f) for f in glob.glob("/data/verify/seafit/clarity-t36_2[89].csv.gz"))  # check_sea.py clarity
    m = pd.read_csv(OUT / "rings.csv.gz", parse_dates=["time"])
    m["day"] = m.time.dt.strftime("%Y-%m-%d")
    m = m.merge(known.rename(columns={"spot": "cove"})[["cove", "day", "value"]], on=["cove", "day"])

    def word(fnu) -> np.ndarray:  # murky, fair, clear: the app's words
        return np.digitize([S.from_turbidity(max(v, 0.15)) for v in fnu], [50, 75])
    for near, far in ((20, 150), (50, 150), (50, 350)):
        gap = (m[f"r{near}"] - m[f"r{far}"]) * 228.1  # reflectance to FNU, Nechad et al.
        d = m.assign(more=gap - gap.groupby(m.cove).transform("median")).dropna(subset=["more"]).sort_values(["cove", "time"])
        soon = d.groupby("cove").time.diff() <= pd.Timedelta(days=3.1)
        noise = np.percentile(d.groupby("cove").more.diff()[soon].abs(), 68) / 2 ** 0.5
        fake = d.value + np.random.default_rng(0).normal(0, noise, len(d))
        print(f"{near} m against {far} m: {len(d)} looks at {d.cove.nunique()} coves on {d.day.nunique()} days; same word {np.mean(word(d.value + d.more) == word(d.value)):.3f}, "
              f"with nothing but the satellite's noise {np.mean(word(fake) == word(d.value)):.3f}; over 1 FNU murkier at the beach {np.mean(d.more > 1):.3f}")


if __name__ == "__main__":
    {"laser": laser, "fields": fields, "waves": waves, "images": images, "clarity": clarity}[sys.argv[1]](*sys.argv[2:])
