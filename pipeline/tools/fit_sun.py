"""Teach scoring/sunmodel.py from measured sunlight. Run again when a new season of CM SAF files lies in data/raw/sarah.

  1. in the pipeline container:  python tools/fit_sun.py collect 2026-10-21 2026-12-26 2   (every 2nd day; fetches the day-ahead model
     runs, ~13 MB a day; a day already in data/verify/sunfit/ is skipped, so parts of the year can run side by side)
  2. anywhere with scikit-learn: python pipeline/tools/fit_sun.py fit data/verify/sunfit pipeline/clearspot/scoring/sunmodel.npz

ECMWF has published cloud layers and cloud water only since 20 October 2026; on earlier days those features are left empty (NaN).
"""
import sys
from pathlib import Path

import numpy as np

STEPS = [18, 21, 24, 27]  # of the 12 UTC run a day earlier: 06–15 UTC


def collect(first: str, last: str, every: str = "1", out: str = "/data/verify/sunfit") -> None:
    from datetime import timezone

    import pandas as pd

    from clearspot.scoring import sunmodel
    from clearspot.sources import ecmwf
    from clearspot.verify.sarah import files, load_dni

    lat, lon = np.arange(41.975, 36, -0.15), np.arange(26.025, 44.8, 0.15)
    fields = ["tcc", "lcc", "mcc", "hcc", *sunmodel.FIELDS]
    Path(out).mkdir(parents=True, exist_ok=True)
    for day in pd.date_range(first, last, freq=f"{every}D"):
        target = Path(out) / f"{day:%Y%m%d}.npz"
        if target.exists() or not files(day.date()):
            continue
        run = (day - pd.Timedelta(hours=12)).to_pydatetime().replace(tzinfo=timezone.utc)
        sfc = ecmwf.fetch(run, STEPS, fields)
        for k in fields:
            if k not in sfc:
                sfc[k] = sfc["tcc"] * np.nan
        times = pd.date_range(day + pd.Timedelta(hours=7), periods=12, freq="30min")
        seen = load_dni(day.date()).reindex(time=times).sel(latitude=lat, longitude=lon, method="nearest").values
        np.savez_compressed(target, x=sunmodel.features(sfc, times, lat, lon), y=np.where(np.isnan(seen), np.nan, seen >= 120).astype(np.float32), day=day.toordinal())
        print(day.date(), f"{(seen >= 120).mean():.2f} sunny, {np.isnan(seen).mean():.2f} not measured", flush=True)


def _learn(x, y, rng, n):
    from sklearn.ensemble import HistGradientBoostingClassifier

    pick = rng.choice(len(y), min(n, len(y)), replace=False)
    return HistGradientBoostingClassifier(max_iter=100, learning_rate=0.06, max_leaf_nodes=10, min_samples_leaf=1000, l2_regularization=30,
                                          early_stopping=False, random_state=0).fit(x[pick], y[pick])


def fit(source: str, target: str) -> None:
    from datetime import date

    days = [np.load(f) for f in sorted(Path(source).glob("*.npz"))]
    x = np.concatenate([z["x"].reshape(-1, z["x"].shape[-1]) for z in days])
    y = np.concatenate([z["y"].ravel() for z in days])
    day = np.concatenate([np.full(z["y"].size, int(z["day"])) for z in days])
    known = ~np.isnan(y)
    x, y, day = x[known], y[known] > 0.5, day[known]
    cloud = (1 - 0.87 * x[:, 0]) * (1 - 0.83 * x[:, 1]) * (1 - 0.10 * x[:, 2])  # NaN where the layers were not published yet
    rng, p, each = np.random.default_rng(0), np.zeros(len(y)), np.unique(day)
    blocks = np.array_split(each, max(5, len(each) // 4))  # neighbouring days stay together
    for k in range(5):
        out = np.isin(day, np.concatenate(blocks[k::5]))
        p[out] = _learn(x[~out], y[~out], rng, 60000).predict_proba(x[out])[:, 1]
    p = np.fmin(p, cloud)  # as the run does
    month = np.array([date.fromordinal(int(d)).month for d in each])[np.searchsorted(each, day)]
    print("days left out of the training, by month:")
    for m in np.unique(month):
        s = month == m
        sure = s & (p >= 0.85)
        print(f"  {m:2d}: {len(np.unique(day[s])):2d} days, right {((p[s] >= .5) == y[s]).mean():.3f}, squared error {((p[s] - y[s]) ** 2).mean():.3f}, "
              f"said sunny (>=85 %) {sure.sum() / s.sum():.2f}, was sunny {y[sure].mean():.3f}")
    m = _learn(x, y, rng, 200000)
    nodes = [t[0].nodes for t in m._predictors]
    size = max(len(n) for n in nodes)
    pad = lambda get, kind: np.stack([np.pad(get(n).astype(kind), (0, size - len(n))) for n in nodes])
    trees = {"base": np.float64(np.ravel(m._baseline_prediction)[0]), "feature": pad(lambda n: np.where(n["is_leaf"], -1, n["feature_idx"].astype(int)), np.int8),
             "limit": pad(lambda n: n["num_threshold"], np.float32), "left": pad(lambda n: n["left"], np.int16), "right": pad(lambda n: n["right"], np.int16),
             "value": pad(lambda n: n["value"], np.float32)}
    np.savez_compressed(target, **trees)


if __name__ == "__main__":
    {"collect": collect, "fit": fit}[sys.argv[1]](*sys.argv[2:])
