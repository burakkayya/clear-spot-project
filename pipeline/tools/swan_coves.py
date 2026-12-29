"""Waves inside coves: SWAN (TU Delft) carries a wave from the open sea in over the real depths and shores, once per direction, and leaves a small table per cove.

  docker build -o data/tools pipeline/swan                         the program, once (from the repository's root)
  python tools/swan_coves.py tables t36_28 [part of]               work out a tile's coves (in the pipeline container, ~1 min a box; done boxes are kept)
  python tools/swan_coves.py collect                               put them into clearspot/scoring/coves.json, which the forecast reads

Depths: EMODnet Bathymetry (about 115 m), shores: Copernicus DEM (30 m). For waves from 16 directions (N, NNE, ...) the table holds the share of the
wave model's height that arrives where people swim. The model's own points already lie in the lee of big land, so SWAN's height at the beach is taken
relative to SWAN's height at those points; relative to the open sea the shelter would count twice (tried against satellites beside land: 21 cm too low).
"""
import json
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from scipy.ndimage import binary_opening, distance_transform_edt

OUT = Path("/data/verify/swan")
SWAN = os.environ.get("SWAN", "/data/tools/swan")
DIRECTIONS = np.arange(16) * 22.5
STEP_M, HALF_M, EDGE_M = 50.0, 6500.0, 4000.0  # grid step, half the box, least distance from a cove to the box's edge
SPREAD_DEG, HEIGHT_M, PERIOD_S = 30, 0.7, 5.0
FULL_SEA_M = 25_000.0  # open water after which a wave counts as one of the open sea
TURNS, PERIODS, ROUNDS = 24, 8, 2  # directions and wave lengths SWAN carries, sweeps over the box; 36, 24 and 30 change the share by 0.01 on average


class Box:
    """Depths on a square around a point; 0 on land."""

    def __init__(self, lat: float, lon: float, land, depth, step: float = STEP_M, half: float = HALF_M):
        self.lat, self.lon, self.step, self.half = lat, lon, step, half
        self.ky, self.kx = 110_540.0, 111_320.0 * np.cos(np.radians(lat))
        self.x = np.arange(-half, half + step / 2, step)
        xx, yy = np.meshgrid(self.x, self.x)
        la, lo = lat + yy / self.ky, lon + xx / self.kx
        self.water = binary_opening(~land(la.ravel(), lo.ravel()).reshape(xx.shape), np.ones((2, 2)))  # SWAN drops water one cell wide, and breaks down where that lies on the rim
        self.land, self._edge = land, None
        self.depth = np.where(self.water, np.maximum(depth(la, lo), self._shelf()), 0.0)

    def edge(self) -> list[tuple[tuple[int, int, int, int], np.ndarray]]:
        """The box's rim in pieces of about a kilometre: (first and last cell), and for each direction the part of a full sea that the water
        outside can raise there. Without this, a bay's far shore would send in waves of the open sea."""
        if self._edge is None:
            n, k = len(self.x) - 1, int(round(1000 / self.step))
            self._edge = []
            for spot in (lambda c: (c, 0), lambda c: (c, n), lambda c: (0, c), lambda c: (n, c)):
                wet = [c for c in range(n + 1) if self.water[spot(c)[::-1]]]
                for run in np.split(wet, np.flatnonzero(np.diff(wet) > 1) + 1):
                    for a in range(0, len(run) - 1, k):  # only wet cells: SWAN breaks down on pieces that touch land
                        i, j = spot(int(run[min(a + k // 2, len(run) - 1)]))
                        f = np.array(fetch(self.lat + self.x[j] / self.ky, self.lon + self.x[i] / self.kx, self.land))
                        self._edge.append(((*spot(int(run[a])), *spot(int(run[min(a + k, len(run) - 1)]))), np.minimum(1.0, np.sqrt(f / FULL_SEA_M))))
        return self._edge

    def _shelf(self) -> np.ndarray:
        """Least depth, falling 3 cm a metre from the shore: EMODnet's cells beside land often read as dry or as unknown."""
        return 0.5 + 0.03 * np.minimum(distance_transform_edt(self.water) * self.step, 300.0)

    def share(self, from_deg: float, period: float = PERIOD_S, height: float = HEIGHT_M, spread: float = SPREAD_DEG, keep=None) -> np.ndarray:
        """Wave height over that of the open sea, NaN on land, for waves coming from one direction."""
        n = len(self.x) - 1
        with tempfile.TemporaryDirectory() as tmp:
            np.savetxt(f"{tmp}/depth", np.where(self.water, self.depth, -99.0), "%.2f")
            at = from_deg % 360 / 22.5
            sea = [(p, h[int(at) % 16] * (1 - at % 1) + h[(int(at) + 1) % 16] * (at % 1)) for p, h in self.edge()]
            sides = "\n".join(f"BOUN SEGM IJ {i} {j} {i2} {j2} CON PAR {height * h:.3f} {period} {from_deg} {spread}" for (i, j, i2, j2), h in sea if h > 0.05)
            Path(tmp, "INPUT").write_text(f"""PROJ 'cove' '1'
SET NAUTICAL
CGRID 0. 0. 0. {n * self.step} {n * self.step} {n} {n} CIRCLE {TURNS} 0.1 0.6 {PERIODS}
INPGRID BOTTOM 0. 0. 0. {n} {n} {self.step} {self.step} EXC -99.
READINP BOTTOM 1. 'depth' 3 0 FREE
BOUN SHAPE JONSWAP 3.3 PEAK DSPR DEGREES
{sides}
OFF QUAD
OFF WCAP
FRICTION JONSWAP CONSTANT 0.038
NUM STOPC 0.005 0.01 0.005 99.5 STAT {ROUNDS}
BLOCK 'COMPGRID' NOHEAD 'hs' LAY 3 HS
COMPUTE
STOP
""")
            done = subprocess.run([SWAN], cwd=tmp, capture_output=True, text=True, env={**os.environ, "OMP_NUM_THREADS": "1"})
            if keep:
                keep.write_text(Path(tmp, "PRINT").read_text(errors="replace"))
            if not Path(tmp, "hs").exists():
                raise RuntimeError(f"code {done.returncode} " + done.stderr[-600:] + done.stdout[-200:] + "".join(p.read_text(errors="replace")[-800:] for p in Path(tmp).glob("Errfile*")))
            hs = np.array(Path(tmp, "hs").read_text().split(), float).reshape(n + 1, n + 1)
        return np.where(self.water & (hs >= 0), hs / height, np.nan)

    def swim(self, lat: float, lon: float, radius: float = 150.0) -> np.ndarray:
        """The water people swim in: wet cells within `radius` of a point, or the five nearest where that is dry."""
        d = np.where(self.water, np.hypot(self.x[None, :] - (lon - self.lon) * self.kx, self.x[:, None] - (lat - self.lat) * self.ky), np.inf)
        return d <= max(radius, np.partition(d.ravel(), 4)[4])

    def mean(self, field: np.ndarray, lat: float, lon: float, radius: float) -> float:
        """The mean wave energy around a point, as a height; NaN outside the box and on land."""
        d = np.hypot(self.x[None, :] - (lon - self.lon) * self.kx, self.x[:, None] - (lat - self.lat) * self.ky)
        q = (d <= radius) & np.isfinite(field)
        return float(np.sqrt((field[q] ** 2).mean())) if q.sum() > 4 else float("nan")

    def middle(self, cells: np.ndarray) -> tuple[float, float]:
        """The one of these cells farthest from the shore, as (lat, lon)."""
        i, j = np.unravel_index(np.where(cells, distance_transform_edt(self.water), -1).argmax(), cells.shape)
        return self.lat + self.x[i] / self.ky, self.lon + self.x[j] / self.kx


def depths(folder: Path):
    """A reader of EMODnet depths (metres, positive down, 0 where unknown or dry), kept on disk by quarter degree."""
    import io

    import rasterio

    from clearspot.sources.emodnet import WCS
    from clearspot.sources.http import get_with_backoff
    folder.mkdir(parents=True, exist_ok=True)
    cells: dict = {}

    def cell(i: int, j: int) -> np.ndarray:
        if (i, j) not in cells:
            path = folder / f"{i}_{j}.tif"
            if not path.exists():
                a, b = i / 4, j / 4
                path.write_bytes(get_with_backoff(f"{WCS}?service=WCS&version=2.0.1&request=GetCoverage&coverageId=emodnet__mean&format=image/tiff"
                                                  f"&subset=Lat({a},{a + 0.25})&subset=Long({b},{b + 0.25})", timeout=120))
            with rasterio.open(io.BytesIO(path.read_bytes())) as src:
                cells[i, j] = np.nan_to_num(np.maximum(0.0, -src.read(1).astype(float)))
        return cells[i, j]

    def at(la: np.ndarray, lo: np.ndarray) -> np.ndarray:
        out = np.zeros(la.shape)
        i, j = np.floor(la * 4).astype(int), np.floor(lo * 4).astype(int)
        for a, b in {*zip(i.ravel(), j.ravel())}:
            z, q = cell(a, b), (i == a) & (j == b)
            ny, nx = z.shape
            out[q] = z[np.clip(((a + 1) / 4 - la[q]) * 4 * ny, 0, ny - 1).astype(int), np.clip((lo[q] - b / 4) * 4 * nx, 0, nx - 1).astype(int)]
        return out
    return at


def shores():
    """A land test over any place, reading the DEM tiles it needs."""
    from clearspot.terrain.dem import Sampler
    held: dict = {}

    def land(la: np.ndarray, lo: np.ndarray) -> np.ndarray:
        out = np.zeros(len(la), bool)
        for a, b in {*zip(np.floor(la).astype(int), np.floor(lo).astype(int))}:
            path = Path(f"/data/raw/dem/N{a:02d}E{b:03d}.tif")
            if (a, b) not in held:
                if len(held) > 11:
                    held.pop(next(iter(held)))
                held[a, b] = Sampler([path]) if path.exists() else None
            if held[a, b]:
                q = (np.floor(la) == a) & (np.floor(lo) == b)
                out[q] = held[a, b].land(la[q], lo[q])
        return out
    return land


def fetch(lat: float, lon: float, land, most: float = 50_000.0, step: float = 50.0) -> list[int]:
    """Metres of water over which wind from each of the 16 directions can raise waves here: rays up to 42° to each side, those ahead counting most
    (the effective fetch of the Shore Protection Manual)."""
    turn = np.arange(-42, 43, 6.0)
    d = np.concatenate([np.arange(step, 5000, step), np.arange(5000, most + 1, 250.0)])
    b = np.radians((DIRECTIONS[:, None] + turn).ravel())
    la = lat + d[None, :] * np.cos(b)[:, None] / 110_540
    lo = lon + d[None, :] * np.sin(b)[:, None] / (111_320 * np.cos(np.radians(lat)))
    dry = land(la.ravel(), lo.ravel()).reshape(la.shape)
    ray = np.where(dry.any(1), d[dry.argmax(1)] - step, most).reshape(16, -1)
    c = np.cos(np.radians(turn))
    return [int(round(x)) for x in (ray * c ** 2).sum(1) / c.sum()]


def groups(spots: list[dict], reach: float = HALF_M - EDGE_M) -> list[tuple[float, float, list[dict]]]:
    """Few boxes that hold every cove at least EDGE_M from the edge: (lat, lon, coves)."""
    left, out = list(spots), []
    while left:
        def around(c):
            return [s for s in left if abs(s["lat"] - c["lat"]) * 110_540 <= reach and abs(s["lon"] - c["lon"]) * 111_320 * np.cos(np.radians(c["lat"])) <= reach]
        best = max(left, key=lambda c: len(around(c)))
        held = around(best)
        out.append((best["lat"], best["lon"], held))
        left = [s for s in left if s not in held]
    return out


def model_points(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """The sea points (lat, lon) of Copernicus' two wave models around Turkey, from one hour of each."""
    from clearspot.sources import cmems
    if not path.exists():
        la, lo = [], []
        for name, box in cmems.WAVES.values():
            f = cmems._wave_field(name, box).isel(time=-1).load()
            i, j = np.nonzero(np.isfinite(f.values))
            la.append(f["latitude"].values[i]); lo.append(f["longitude"].values[j])
        np.savez_compressed(path, la=np.concatenate(la), lo=np.concatenate(lo))
    z = np.load(path)
    return z["la"], z["lo"]


def tables(tile: str, part: str = "0", of: str = "1", workers: str = "5") -> None:
    import gzip

    from clearspot.sources.cmems import WAVE_REACH
    from clearspot.terrain.dem import offset
    land, depth = shores(), depths(Path("/data/raw/emodnet"))
    spots = [s for s in json.load(gzip.open(f"/data/out/v1/static/{tile}/spots.json.gz"))["spots"] if s.get("sea")]
    folder = OUT / tile
    folder.mkdir(parents=True, exist_ok=True)
    pla, plo = model_points(OUT / "points.npz")
    with ThreadPoolExecutor(int(workers)) as pool:
        for k, (lat, lon, held) in list(enumerate(groups(spots)))[int(part)::int(of)]:
            path = folder / f"{k:03d}.json"
            if path.exists():
                continue
            box = Box(lat, lon, land, depth)
            box.edge()
            try:
                shares = list(pool.map(box.share, DIRECTIONS))
            except RuntimeError as exc:
                print(tile, k, "failed:", str(exc)[:120], flush=True)
                continue
            out = {}
            for s in held:
                cells = box.swim(s["lat"], s["lon"])
                a, b = (float(x) for x in offset(s["lat"], s["lon"], s["sea"]["normalDeg"], 2000.0))  # where run_sea asks the model
                d = np.hypot(pla - a, (plo - b) * np.cos(np.radians(a)))
                near = np.argsort(d)[:3] if d.min() <= WAVE_REACH else []
                at = [[box.mean(f, pla[i], plo[i], 2100.0) for i in near] for f in shares]
                out[s["id"]] = {"swim": [round(float(np.nanmedian(f[cells])), 3) for f in shares], "model": [[None if np.isnan(x) else round(x, 3) for x in r] for r in at],
                                "fetch": fetch(*box.middle(cells), land)}
            path.write_text(json.dumps(out))
            print(tile, k, len(held), flush=True)


def collect() -> None:
    out = {}
    for path in sorted(OUT.glob("t*/*.json")):
        for spot, t in json.loads(path.read_text()).items():
            open_ = [max((x for x in r if x is not None), default=1.0) for r in t["model"]]
            out[spot] = {"share": [round(min(1.0, a / max(b, 0.2)), 2) for a, b in zip(t["swim"], open_)], "fetch": t["fetch"]}
    target = Path(__file__).parents[1] / "clearspot/scoring/coves.json"
    target.write_text("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v, separators=(',', ':'))}" for k, v in sorted(out.items())) + "\n}\n")
    print(len(out), "coves")


if __name__ == "__main__":
    {"tables": tables, "collect": collect}[sys.argv[1]](*sys.argv[2:])
