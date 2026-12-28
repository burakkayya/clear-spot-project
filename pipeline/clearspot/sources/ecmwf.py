"""ECMWF open data (CC BY 4.0) from its public copies on AWS and Google, downloaded by index byte ranges.

AWS sometimes refuses everybody for hours ("SlowDown"); the files on Google are the same byte for byte, so the next copy is asked
and stays first until it refuses too. Only the requested GRIB messages are fetched.
"""
from __future__ import annotations

import hashlib
import json
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import xarray as xr

from ..config import RAW_DIR, TURKEY_BBOX
from .http import NotFound, SourceUnavailable, exists, get_with_backoff

BASE = "https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com"
MIRROR = "https://storage.googleapis.com/ecmwf-open-data"
MAX_CONCURRENCY = 4
_order = [BASE, MIRROR]
_TYPE = {"oper": "fc", "wave": "fc", "scda": "fc", "scwv": "fc", "enfo": "ef", "waef": "ef"}


def run_url(run: datetime, step: int, *, model: str = "ifs", stream: str = "oper", type_: str | None = None) -> str:
    d = run.strftime("%Y%m%d")
    hh = run.strftime("%H")
    return f"{BASE}/{d}/{hh}z/{model}/0p25/{stream}/{d}{hh}0000-{step}h-{stream}-{type_ or _TYPE[stream]}"


def parse_index(text: str) -> list[dict]:
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def select(entries: list[dict], params: list[str], levels: dict[str, list[int]] | None = None) -> list[dict]:
    levels = levels or {}
    out = []
    for e in entries:
        p = e.get("param")
        if p not in params:
            continue
        if e.get("levtype") == "pl":
            wanted = levels.get(p)
            if wanted is None or int(e.get("levelist", -1)) not in wanted:
                continue
        out.append(e)
    return out


def latest_run(now: datetime, *, model: str = "ifs", stream: str = "oper", hours: tuple[int, ...] = (0, 12),
               require_step: int = 0, lookback: int = 4) -> datetime:
    """Newest run (of `hours`) whose `require_step` index is already published."""
    now = now.astimezone(timezone.utc)
    t = now.replace(minute=0, second=0, microsecond=0)
    found = 0
    while found < lookback * 4 and t > now - timedelta(days=3):
        if t.hour in hours:
            found += 1
            url = run_url(t, require_step, model=model, stream=stream) + ".index"
            if any(exists(url.replace(BASE, base)) for base in list(_order)):
                return t
        t -= timedelta(hours=1)
    raise NotFound(f"no {model}/{stream} run with step {require_step} in the last {lookback} runs")


def _get(url: str, headers: dict | None = None) -> bytes:
    """`url` (on BASE) from the first copy that answers."""
    errors: list[SourceUnavailable] = []
    for tries in (2, 6):  # a quick look at both copies, then patience
        for base in list(_order):
            try:
                return get_with_backoff(url.replace(BASE, base), headers, max_tries=tries)
            except SourceUnavailable as exc:
                errors.append(exc)
                if not isinstance(exc, NotFound) and _order[0] == base:
                    _order[:] = [b for b in _order if b != base] + [base]
        if all(isinstance(e, NotFound) for e in errors):
            break
    raise errors[-1]


def _fetch_range(url: str, entry: dict) -> bytes:
    start = int(entry["_offset"])
    end = start + int(entry["_length"]) - 1
    return _get(url, headers={"Range": f"bytes={start}-{end}"})


def _save(path: Path, data: bytes) -> None:
    """In one move: the live run and the side jobs share these files and must never read half of one."""
    tmp = path.with_name(f"{path.name}.{uuid.uuid4().hex[:8]}.tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def download_step(run: datetime, step: int, params: list[str], *, model: str = "ifs", stream: str = "oper",
                  levels: dict[str, list[int]] | None = None, cache_dir: Path | None = None,
                  type_: str | None = None) -> dict[str, Path]:
    """Download the selected messages of one step into `{sfc,pl}` GRIB files (cached)."""
    url = run_url(run, step, model=model, stream=stream, type_=type_)
    cache_dir = Path(cache_dir or RAW_DIR / "ecmwf") / f"{model}-{stream}{type_ or ''}-{run:%Y%m%d%H}"
    cache_dir.mkdir(parents=True, exist_ok=True)
    key = "-".join(sorted(params)) + ("-" + "-".join(f"{k}{'_'.join(map(str, v))}" for k, v in sorted(levels.items())) if levels else "")
    index_path = cache_dir / f"{step:03d}.index"  # published indexes never change: fetch once
    if not index_path.exists():
        _save(index_path, _get(url + ".index"))
    entries = select(parse_index(index_path.read_text(encoding="utf-8")), params, levels)
    groups = {"sfc": [e for e in entries if e.get("levtype") != "pl"], "pl": [e for e in entries if e.get("levtype") == "pl"]}
    out: dict[str, Path] = {}
    for kind, group in groups.items():
        if not group:
            continue
        path = cache_dir / f"{step:03d}-{kind}-{hashlib.sha1(key.encode()).hexdigest()[:10]}.grib2"
        expected = sum(int(e["_length"]) for e in group)
        if not (path.exists() and path.stat().st_size == expected):
            with ThreadPoolExecutor(MAX_CONCURRENCY) as pool:
                chunks = list(pool.map(lambda e: _fetch_range(url + ".grib2", e), group))
            _save(path, b"".join(chunks))
        out[kind] = path
    return out


def _open_grib(path: Path, bbox=TURKEY_BBOX) -> xr.Dataset:
    import cfgrib

    parts = []
    for ds in cfgrib.open_datasets(str(path), backend_kwargs={"indexpath": ""}):
        drop = [c for c in ("heightAboveGround", "surface", "meanSea", "entireAtmosphere") if c in ds.coords]
        ds = ds.drop_vars(drop)
        if "isobaricInhPa" in ds.dims:
            ds = ds.rename({"isobaricInhPa": "level"})
        if "number" in ds.coords and "number" not in ds.dims:
            ds = ds.expand_dims("number")
        ds = ds.rename({v: ds[v].attrs.get("GRIB_shortName", v) for v in ds.data_vars})
        parts.append(ds)
    merged = xr.merge(parts, compat="override", join="outer") if len(parts) > 1 else parts[0]
    lon0, lat0, lon1, lat1 = bbox
    lat = merged["latitude"]
    lat_slice = slice(lat1 + 0.25, lat0 - 0.25) if lat[0] > lat[-1] else slice(lat0 - 0.25, lat1 + 0.25)
    merged = merged.sel(latitude=lat_slice, longitude=slice(lon0 - 0.25, lon1 + 0.25))
    return merged.sortby("latitude").load()


def with_valid_time(ds: xr.Dataset, run: datetime, steps: list[int]) -> xr.Dataset:
    """Attach `valid_time` along `step`: from timedelta steps in the data, else from the requested steps."""
    base = np.datetime64(run.replace(tzinfo=None), "ns")
    st = np.asarray(ds["step"].values) if "step" in ds.coords else None
    if st is not None and np.issubdtype(st.dtype, np.timedelta64) and st.size == ds.sizes.get("step", 0):
        vt = base + st.astype("timedelta64[ns]")
    else:
        vt = np.array([base + np.timedelta64(int(s), "h") for s in steps])
    if "valid_time" in ds.coords:
        ds = ds.drop_vars("valid_time")
    return ds.assign_coords(valid_time=("step", vt))


def fetch(run: datetime, steps: list[int], params: list[str], *, model: str = "ifs", stream: str = "oper",
          levels: dict[str, list[int]] | None = None, bbox=TURKEY_BBOX, type_: str | None = None) -> xr.Dataset:
    """Turkey subset with dims (step, [number], [level], latitude, longitude) and `valid_time`."""
    per_step = []
    for step in steps:
        files = download_step(run, step, params, model=model, stream=stream, levels=levels, type_=type_)
        dss = [_open_grib(p, bbox) for p in files.values()]
        ds = xr.merge(dss, compat="override") if len(dss) > 1 else dss[0]
        if "step" not in ds.dims:
            ds = ds.expand_dims("step")
        per_step.append(ds)
    out = xr.concat(per_step, dim="step", coords="minimal", compat="override")
    out = with_valid_time(out, run, steps)
    out.attrs.update(run=run.isoformat(), model=model, stream=stream, source="ECMWF open data (CC BY 4.0)")
    return out
