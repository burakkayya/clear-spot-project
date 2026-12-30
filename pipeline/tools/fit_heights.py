"""Teach buildings/heights.py from buildings whose floors are mapped, and say how good it is where it has never been.

  in the pipeline container:  python tools/fit_heights.py collect 32.6,39.8,32.9,40.1 /data/verify/heights-ankara.npz
                              python tools/fit_heights.py fit clearspot/buildings/heights.npz /data/verify/heights-*.npz

`fit` first scores itself on 2 km squares it was not taught on, then learns from everything and writes the model.
"""
import sys
from datetime import datetime, timezone
from multiprocessing import Pool
from pathlib import Path

import numpy as np

ROUNDS, DEPTH, RATE, LEAF, BINS, WEIGHT = 220, 4, 0.06, 15, 32, 0.6
MOST_FLOORS = 60


def _one(job):
    from clearspot.buildings import heights, shadows

    box, items = job
    looks = shadows.fetch(box, datetime.now(timezone.utc))
    if looks is None:
        return None
    ks, x = heights.table(items, list(range(len(items))), looks, lambda f: f.floors and 1 <= f.floors <= MOST_FLOORS)
    c = [items[k].poly.centroid for k in ks]
    print(box, len(ks), flush=True)
    return x, [items[k].floors for k in ks], [p.x for p in c], [p.y for p in c]


def collect(box: str, out: str) -> None:
    import tempfile

    from clearspot.buildings import heights
    from clearspot.candidates.osm_extract import clip
    from clearspot.config import RAW_DIR

    with tempfile.TemporaryDirectory() as tmp:
        items = heights.footprints(clip(RAW_DIR / "osm" / "layers" / "buildings.osm.pbf", tuple(map(float, box.split(","))), Path(tmp) / "b.osm.pbf"))
    jobs = [(b, [items[k] for k in ks]) for b, ks in heights.chunks(items).items() if sum(bool(items[k].floors) for k in ks) >= 20]
    with Pool(2) as pool:
        got = [g for g in pool.imap_unordered(_one, jobs) if g and len(g[1])]
    np.savez_compressed(out, x=np.concatenate([g[0] for g in got]), **{n: np.concatenate([g[k] for g in got]) for k, n in ((1, "floors"), (2, "lon"), (3, "lat"))})


def train(x: np.ndarray, floors: np.ndarray, seed: int = 0) -> dict[str, np.ndarray]:
    """Gradient boosting on log(floors) with complete trees, in plain numpy."""
    rng, y = np.random.default_rng(seed), np.log(floors)
    w = floors ** WEIGHT  # towers are rare but matter most in the picture
    w = w / w.mean()
    cuts = [np.unique(np.nanquantile(c, np.linspace(0, 1, BINS)[1:-1])) for c in x.T]
    z = np.stack([np.where(np.isfinite(c), np.searchsorted(q, c, side="left"), 0) for c, q in zip(x.T, cuts)], 1)  # bin b: c ≤ cuts[b]
    base = np.average(y, weights=w)
    f, inner = np.full(len(y), base), 2 ** DEPTH - 1
    feature, limit, value = np.zeros((ROUNDS, inner), int), np.full((ROUNDS, inner), np.inf), np.zeros((ROUNDS, inner + 1))
    for r in range(ROUNDS):
        rest, rows, cols = (y - f) * w, rng.random(len(y)) < 0.7, np.flatnonzero(rng.random(x.shape[1]) < 0.6)
        node = np.zeros(len(y), int)
        for n in range(inner):
            m = rows & (node == n)
            best = 1e-9
            if m.sum() >= 2 * LEAF:
                zz, rr, ww = z[m], rest[m], w[m]
                for j in cols:
                    g, h, c = (np.cumsum(np.bincount(zz[:, j], v, BINS)) for v in (rr, ww, None))
                    ok = (c >= LEAF) & (c[-1] - c >= LEAF)
                    ok[len(cuts[j]):] = False
                    if ok.any():
                        gain = np.where(ok, g ** 2 / np.maximum(h, 1e-9) + (g[-1] - g) ** 2 / np.maximum(h[-1] - h, 1e-9) - g[-1] ** 2 / h[-1], 0)
                        b = int(gain.argmax())
                        if gain[b] > best:
                            best, feature[r, n], limit[r, n] = gain[b], j, cuts[j][b]
            here = node == n
            node[here] = 2 * n + 1 + (x[here, feature[r, n]] > limit[r, n])
        leaf = node - inner
        value[r] = RATE * np.bincount(leaf[rows], rest[rows], inner + 1) / (np.bincount(leaf[rows], w[rows], inner + 1) + 3)
        f += value[r][leaf]
    return {"base": np.array(base), "feature": feature, "limit": limit, "value": value}


def _fold(job):
    from clearspot.buildings import heights

    x, floors, test = job
    return heights.floors(x[test], train(x[~test], floors[~test]))


def fit(target: str, *sources: str) -> None:
    got = [np.load(s) for s in sources]
    x, floors, lon, lat = (np.concatenate([g[k] for g in got]) for k in ("x", "floors", "lon", "lat"))
    square = np.floor(lon * 42.5).astype(int) * 100_000 + np.floor(lat * 55).astype(int)  # about 2 km
    names = np.random.default_rng(0).permutation(np.unique(square))
    fold = np.searchsorted(np.sort(names), square)
    fold = np.argsort(names)[fold] % 8
    with Pool(4) as pool:
        parts = pool.map(_fold, [(x, floors, fold == k) for k in range(8)], chunksize=1)
    said = np.zeros(len(floors))
    for k in range(8):
        said[fold == k] = parts[k]
    print(len(floors), "buildings in", len(names), "squares; within 30 %:", round(float(np.mean(abs(said - floors) < 0.3 * floors)), 2))
    for a, b in ((1, 4), (4, 8), (8, 13), (13, 20), (20, 99)):
        k = (floors >= a) & (floors < b)
        if k.any():
            print(f"  {a}–{b - 1} floors: {k.sum():5d}  said {np.median(said[k]):.1f}, true {np.median(floors[k]):.0f}, "
                  f"off by {np.median(abs(said[k] - floors[k])):.1f}, within 30 % {np.mean(abs(said[k] - floors[k]) < 0.3 * floors[k]):.2f}")
    np.savez_compressed(target, **train(x, floors))


if __name__ == "__main__":
    {"collect": collect, "fit": fit}[sys.argv[1]](*sys.argv[2:])
