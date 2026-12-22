"""Archive of issued sun-probability forecasts (subsampled) for later verification."""
from __future__ import annotations

from datetime import date, datetime
from pathlib import Path

import numpy as np
import pandas as pd

LEAD_STEPS = (0, 4, 8, 12, 16, 20)  # 0..5 h, hourly
CELL_STRIDE = 3                     # every 3rd cell (~6 km) keeps the archive small


def record(root: Path | str, issued_at: datetime, tile: str, sun_u8: np.ndarray) -> Path:
    ii = np.arange(0, sun_u8.shape[1], CELL_STRIDE)
    jj = np.arange(0, sun_u8.shape[2], CELL_STRIDE)
    rows = []
    for s in LEAD_STEPS:
        grid = sun_u8[s][np.ix_(ii, jj)]
        ig, jg = np.meshgrid(ii, jj, indexing="ij")
        rows.append(pd.DataFrame({"issued": pd.Timestamp(issued_at), "tile": tile, "lead_min": s * 15,
                                  "i": ig.ravel().astype("int16"), "j": jg.ravel().astype("int16"), "prob": grid.ravel().astype("uint8")}))
    df = pd.concat(rows, ignore_index=True)
    folder = Path(root) / f"date={issued_at.date().isoformat()}"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{tile}-{issued_at:%H%M}.parquet"
    df.to_parquet(path, index=False)
    return path


def load(root: Path | str, day: date) -> pd.DataFrame:
    folder = Path(root) / f"date={day.isoformat()}"
    files = sorted(folder.glob("*.parquet"))
    return pd.concat([pd.read_parquet(f) for f in files], ignore_index=True) if files else pd.DataFrame()
