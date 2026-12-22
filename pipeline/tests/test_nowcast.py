import numpy as np
import pytest
import xarray as xr

from clearspot.config import Settings
from clearspot.nowcast import advect, blend, cirrus, parallax
from clearspot.sources import LayerDisabled
from clearspot.sources import eumetsat_fci


def blob(cx, n=64):
    y, x = np.mgrid[0:n, 0:n]
    return np.exp(-(((x - cx) ** 2) + ((y - 32) ** 2)) / 30.0)


def centroid_x(f):
    y, x = np.mgrid[0:f.shape[0], 0:f.shape[1]]
    return float((f * x).sum() / f.sum())


def test_advection_moves_a_cloud_with_its_motion():
    past = np.stack([blob(20), blob(22), blob(24)])  # 2 px per step to the east
    fc = advect.forecast(past, steps=5, members=4, seed=1)
    assert fc.shape == (4, 5, 64, 64)
    assert abs(centroid_x(fc.mean(axis=0)[-1]) - (24 + 2 * 5)) <= 1.0


def test_parallax_moves_high_cloud_towards_the_satellite():
    dlat, dlon, shift_km = parallax.shift(39.93, 32.85, cloud_top_m=10_000)
    assert 14 <= shift_km <= 17  # ~10 km × tan(57°)
    assert dlat < 0 and dlon < 0  # towards the sub-satellite point (0°N, 0°E)


def test_thin_ice_cloud_lets_sun_through():
    phase = np.array([2, 2, 1]); cot = np.array([2.0, 8.0, 2.0])
    assert cirrus.is_thin(phase, cot).tolist() == [True, False, False]


def test_blend_weights():
    assert blend.weights(0) == 1.0 and blend.weights(90) == 0.5 and blend.weights(300) == 0.0
    out = blend.combine(np.array([100.0]), np.array([0.0]), 90)
    assert out[0] == 50


def test_fci_needs_keys(monkeypatch):
    for k in ("EUMETSAT_KEY", "EUMETSAT_SECRET"):
        monkeypatch.delenv(k, raising=False)
    with pytest.raises(LayerDisabled):
        eumetsat_fci.latest(Settings.from_env())


def test_fci_reader_maps_product_variables(tmp_path):
    ds = xr.Dataset({"cloud_state": (("y", "x"), np.array([[1, 2], [3, 0]], np.uint8)),
                     "cloud_top_height": (("y", "x"), np.full((2, 2), 9000.0)),
                     "cloud_optical_thickness": (("y", "x"), np.full((2, 2), 2.0)),
                     "cloud_phase": (("y", "x"), np.full((2, 2), 2, np.uint8))},
                    coords={"latitude": (("y", "x"), [[39.0, 39.0], [39.02, 39.02]]), "longitude": (("y", "x"), [[32.0, 32.02], [32.0, 32.02]])})
    path = tmp_path / "fci.nc"; ds.to_netcdf(path)
    std = eumetsat_fci.read(path)
    assert set(std.data_vars) >= {"cloudy", "cth", "cot", "phase"}
    assert std["cloudy"].values.tolist() == [[False, True], [True, False]]
    bad = tmp_path / "bad.nc"; xr.Dataset({"foo": (("y",), [1])}).to_netcdf(bad)
    with pytest.raises(ValueError):
        eumetsat_fci.read(bad)


def _fci(cloudy=0.0, cth=None):
    lat = np.arange(38.9, 41.1, 0.02); lon = np.arange(31.9, 34.1, 0.02)
    ds = xr.Dataset({"cloudy": (("latitude", "longitude"), np.full((lat.size, lon.size), cloudy))},
                    coords={"latitude": lat, "longitude": lon})
    if cth is not None:
        ds["cth"] = (("latitude", "longitude"), np.full((lat.size, lon.size), cth))
    return ds


def test_satellite_layer_fetches_once_per_run(monkeypatch):
    import pandas as pd
    from clearspot.nowcast import layer
    calls = []
    monkeypatch.setattr(layer.eumetsat_fci, "latest", lambda *a, **k: calls.append(1) or _fci())
    layer._history.clear(); layer._run_cache.clear()
    times = pd.date_range("2026-12-14T09:00", periods=21, freq="15min")
    fields = {"sunProb": np.full((21, 50, 50), 50, np.uint8)}
    for tid in ("t39_32", "t39_33", "t40_32"):
        layer.satellite_layer(tid, times, fields)
    assert len(calls) == 1


def test_satellite_layer_corrects_parallax_when_cloud_top_is_known(monkeypatch):
    import pandas as pd
    from clearspot.nowcast import layer
    seen = []
    monkeypatch.setattr(layer.eumetsat_fci, "latest", lambda *a, **k: _fci(1.0, cth=9000.0))
    monkeypatch.setattr(layer.parallax, "correct", lambda cloudy, cth, la, lo, **k: seen.append(cth.max()) or cloudy.astype(bool))
    layer._history.clear(); layer._run_cache.clear()
    times = pd.date_range("2026-12-14T09:00", periods=21, freq="15min")
    layer.satellite_layer("t39_32", times, {"sunProb": np.full((21, 50, 50), 50, np.uint8)})
    assert seen and seen[0] == 9000.0
