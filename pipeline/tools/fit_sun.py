"""Teach scoring/sunmodel.py from measured sunlight. Run again when a new season of CM SAF files lies in data/raw/sarah.

  1. in the pipeline container:  python tools/fit_sun.py collect 2026-12-14 2026-12-26   (fetches the day-ahead model runs, ~13 MB a day)
  2. anywhere with scikit-learn: python pipeline/tools/fit_sun.py fit data/verify/sunfit.npz pipeline/clearspot/scoring/sunmodel.npz
"""
import sys
from pathlib import Path

import numpy as np

STEPS = [18, 21, 24, 27]  # of the 12 UTC run a day earlier: 06–15 UTC


def collect(first: str, last: str, out: str = "/data/verify/sunfit.npz") -> None:
    from datetime import timezone

    import pandas as pd

    from clearspot.scoring import sunmodel
    from clearspot.sources import ecmwf
    from clearspot.verify.sarah import files, load_dni

    lat, lon = np.arange(41.975, 36, -0.15), np.arange(26.025, 44.8, 0.15)
    xs, ys, days = [], [], []
    for day in pd.date_range(first, last):
        if not files(day.date()):
            continue
        run = (day - pd.Timedelta(hours=12)).to_pydatetime().replace(tzinfo=timezone.utc)
        sfc = ecmwf.fetch(run, STEPS, ["tcc", "lcc", "mcc", "hcc", *sunmodel.FIELDS])
        times = pd.date_range(day + pd.Timedelta(hours=7), periods=12, freq="30min")
        seen = load_dni(day.date()).sel(time=times).sel(latitude=lat, longitude=lon, method="nearest").values
        x = sunmodel.features(sfc, times, lat, lon)
        xs.append(x); ys.append(seen >= 120); days.append(np.full(seen.shape, day.toordinal()))
        print(day.date(), f"{(seen >= 120).mean():.2f} sunny", flush=True)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out, x=np.stack(xs), y=np.stack(ys), day=np.stack(days))


def _learn(x, y, rng, n):
    from sklearn.ensemble import HistGradientBoostingClassifier

    pick = rng.choice(len(y), min(n, len(y)), replace=False)
    return HistGradientBoostingClassifier(max_iter=100, learning_rate=0.06, max_leaf_nodes=10, min_samples_leaf=1000, l2_regularization=30,
                                          early_stopping=False, random_state=0).fit(x[pick], y[pick])


def fit(source: str, target: str) -> None:
    z = np.load(source)
    x, y, day = z["x"].reshape(-1, z["x"].shape[-1]), z["y"].ravel(), z["day"].ravel()
    rng, p = np.random.default_rng(0), np.zeros(len(y))
    for test in np.array_split(np.unique(day), max(2, len(np.unique(day)) // 2)):  # neighbouring days stay together
        out = np.isin(day, test)
        p[out] = _learn(x[~out], y[~out], rng, 60000).predict_proba(x[out])[:, 1]
    old = (1 - 0.87 * x[:, 0]) * (1 - 0.83 * x[:, 1]) * (1 - 0.10 * x[:, 2])
    for name, q in (("cloud cover only", old), ("this model", p)):
        sure = q >= 0.8
        print(f"{name:17s} right {((q >= .5) == y).mean():.3f}  squared error {((q - y) ** 2).mean():.3f}  said sunny (>=80 %) {sure.mean():.2f}, was sunny {y[sure].mean():.3f}")
    for a in np.arange(0, 1, 0.1):
        s = (p >= a) & (p < a + 0.1)
        print(f"  said {a:.1f}-{a + .1:.1f}: {s.mean():.2f} of cases, sunny {y[s].mean():.2f}")
    m = _learn(x, y, rng, 150000)
    nodes = [t[0].nodes for t in m._predictors]
    size = max(len(n) for n in nodes)
    pad = lambda get, kind: np.stack([np.pad(get(n).astype(kind), (0, size - len(n))) for n in nodes])
    trees = {"base": np.float64(np.ravel(m._baseline_prediction)[0]), "feature": pad(lambda n: np.where(n["is_leaf"], -1, n["feature_idx"].astype(int)), np.int8),
             "limit": pad(lambda n: n["num_threshold"], np.float32), "left": pad(lambda n: n["left"], np.int16), "right": pad(lambda n: n["right"], np.int16),
             "value": pad(lambda n: n["value"], np.float32)}
    np.savez_compressed(target, **trees)
    np.savez("data/tmp/check.npz", x=x[:5000], p=m.predict_proba(x[:5000])[:, 1]) if Path("data/tmp").is_dir() else None


if __name__ == "__main__":
    {"collect": collect, "fit": fit}[sys.argv[1]](*sys.argv[2:])
