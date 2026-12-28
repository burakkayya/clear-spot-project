from datetime import datetime, timezone
from pathlib import Path

import pytest
import responses

from clearspot.sources import ecmwf
from clearspot.sources.http import SourceUnavailable, get_with_backoff

SAMPLE = (Path(__file__).parent / "data" / "ecmwf_sample.index").read_text()
RUN = datetime(2026, 12, 13, 0, tzinfo=timezone.utc)
SLOWDOWN = b'<?xml version="1.0"?><Error><Code>SlowDown</Code></Error>'


def test_parse_index_offsets():
    entries = ecmwf.parse_index(SAMPLE)
    tcc = [e for e in entries if e["param"] == "tcc"][0]
    assert tcc["_offset"] == 17172262 and tcc["_length"] == 470415 and tcc["step"] == "6"


def test_select_respects_levels():
    entries = ecmwf.parse_index(SAMPLE)
    chosen = ecmwf.select(entries, ["tcc", "t"], levels={"t": [925]})
    assert sorted(e["param"] for e in chosen) == ["t", "tcc"]
    assert ecmwf.select(entries, ["t"], levels={"t": [850]}) == []


@responses.activate
def test_download_step_one_range_request_per_param(tmp_path):
    base = ecmwf.run_url(RUN, 6, model="ifs", stream="oper")
    responses.add(responses.GET, base + ".index", body=SAMPLE)
    responses.add(responses.GET, base + ".grib2", body=b"GRIBDATA", status=206)
    out = ecmwf.download_step(RUN, 6, ["tcc", "2t"], cache_dir=tmp_path)
    ranges = [c.request.headers.get("Range") for c in responses.calls if c.request.url.endswith(".grib2")]
    assert sorted(ranges) == ["bytes=17172262-17642676", "bytes=23083346-23400644"]
    assert out["sfc"].exists() and out["sfc"].read_bytes() == b"GRIBDATA" * 2


@responses.activate
def test_backoff_slowdown_then_ok():
    responses.add(responses.GET, "https://x/y", body=SLOWDOWN, status=503)
    responses.add(responses.GET, "https://x/y", body=SLOWDOWN, status=503)
    responses.add(responses.GET, "https://x/y", body=b"ok")
    sleeps = []
    assert get_with_backoff("https://x/y", sleep=sleeps.append) == b"ok"
    assert sleeps == [1, 2]


@responses.activate
def test_backoff_gives_up_after_six_tries():
    for _ in range(6):
        responses.add(responses.GET, "https://x/z", body=SLOWDOWN, status=503)
    with pytest.raises(SourceUnavailable):
        get_with_backoff("https://x/z", sleep=lambda s: None)


def test_run_url_layout():
    assert ecmwf.run_url(RUN, 48, model="ifs", stream="enfo") == (
        "https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com/20261213/00z/ifs/0p25/enfo/20261213000000-48h-enfo-ef")


@pytest.mark.network
def test_fetch_real_turkey_subset():
    run = ecmwf.latest_run(datetime.now(timezone.utc), require_step=3)
    ds = ecmwf.fetch(run, [0, 3], ["tcc", "2t"])
    assert float(ds["tcc"].min()) >= 0 and float(ds["tcc"].max()) <= 1
    lat = ds["latitude"].values
    assert lat.min() <= 35.76 and lat.max() >= 42.0


def test_valid_time_uses_dataset_steps_when_multiple_windows():
    import numpy as np
    import xarray as xr
    ds = xr.Dataset({"tpg1": (("step",), [10.0, 20.0])}, coords={"step": np.array([24, 48], "timedelta64[h]")})
    out = ecmwf.with_valid_time(ds, RUN, [240])
    assert [str(v)[:13] for v in out["valid_time"].values] == ["2026-12-14T00", "2026-12-15T00"]


def test_valid_time_from_requested_int_steps():
    import xarray as xr
    ds = xr.Dataset({"tcc": (("step",), [0.1, 0.2])}, coords={"step": [0, 3]})
    out = ecmwf.with_valid_time(ds, RUN, [0, 3])
    assert [str(v)[:13] for v in out["valid_time"].values] == ["2026-12-13T00", "2026-12-13T03"]


@responses.activate
def test_index_is_cached_after_first_download(tmp_path):
    base = ecmwf.run_url(RUN, 6, model="ifs", stream="oper")
    responses.add(responses.GET, base + ".index", body=SAMPLE)
    responses.add(responses.GET, base + ".grib2", body=b"GRIBDATA", status=206)
    ecmwf.download_step(RUN, 6, ["tcc"], cache_dir=tmp_path)
    ecmwf.download_step(RUN, 6, ["2t"], cache_dir=tmp_path)
    assert sum(1 for c in responses.calls if c.request.url.endswith(".index")) == 1


@responses.activate
def test_a_throttled_copy_hands_over_to_the_other_one(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None); monkeypatch.setattr(ecmwf, "_order", [ecmwf.BASE, ecmwf.MIRROR])
    monkeypatch.setattr(ecmwf.get_with_backoff, "__kwdefaults__", {**ecmwf.get_with_backoff.__kwdefaults__, "sleep": lambda s: None})
    for name in ("a", "b"):
        responses.add(responses.GET, f"{ecmwf.BASE}/{name}", status=503)
        responses.add(responses.GET, f"{ecmwf.MIRROR}/{name}", body=name.encode())
    assert ecmwf._get(f"{ecmwf.BASE}/a") == b"a" and ecmwf._get(f"{ecmwf.BASE}/b") == b"b"
    assert [c.request.url.startswith(ecmwf.BASE) for c in responses.calls] == [True, True, False, False]  # the second file goes straight to Google
