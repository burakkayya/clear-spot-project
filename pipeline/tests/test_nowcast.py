import h5py
import numpy as np
import pandas as pd
import pytest

from clearspot.config import Settings
from clearspot.nowcast import advect, blend, layer, parallax, shade
from clearspot.sources import LayerDisabled
from clearspot.sources import eumetsat_fci as fci

NOON = pd.Timestamp("2026-12-27T10:00")


def frame(time=NOON, box=None, opacity=1.0, top=0.0, ice=False):
    """A clear sky with one rectangular cloud given as (lat0, lat1, lon0, lon1)."""
    o = np.zeros((fci.LAT.size, fci.LON.size), np.float32); t = o.copy(); i = np.zeros(o.shape, bool)
    if box:
        w = np.ix_((fci.LAT > box[0]) & (fci.LAT < box[1]), (fci.LON > box[2]) & (fci.LON < box[3]))
        o[w], t[w], i[w] = opacity, top, ice
    return fci.Frame(pd.Timestamp(time), o, t, i)


def middle(f):
    i, j = np.nonzero(f > 0.5)
    return fci.LAT[i].mean(), fci.LON[j].mean()


def test_advection_follows_the_motion_and_softens_with_time():
    a = frame(box=(38, 39, 30, 31)).opacity; b = np.roll(a, (2, 5), (0, 1))
    v = advect.phase_correlation(a, b)
    assert v == pytest.approx((2, 5), abs=0.6)
    out = advect.ahead(b, np.full(b.shape, v[0]), np.full(b.shape, v[1]), 4)
    i, j = np.nonzero(out > 0.5); m, n = np.nonzero(b)
    assert (i.mean() - m.mean(), j.mean() - n.mean()) == pytest.approx((8, 20), abs=2.5)
    assert ((out > 0.05) & (out < 0.95)).any()


def test_motion_is_smooth_over_the_country_and_filled_where_the_sky_is_clear():
    rng = np.random.default_rng(3)
    o = (np.kron(rng.random((45, 60)), np.ones((10, 10))) > 0.6).astype(np.float32)[:fci.LAT.size]  # clouds in the west only
    west = np.zeros((fci.LAT.size, fci.LON.size), np.float32); west[:, :600] = o[:, :600]
    fs = [frame("2026-12-27T09:50"), frame()]
    fs[0].opacity, fs[1].opacity = west, np.roll(west, (0, 4), (0, 1))
    vy, vx = layer.Scans(fs).motion()
    assert vx.shape == west.shape and abs(np.median(vx) - 4) < 0.5 and abs(np.median(vy)) < 0.5
    assert np.abs(np.diff(vx, axis=1)).max() < 0.2 and np.isfinite(vx).all()


def test_parallax_moves_high_cloud_towards_the_satellite():
    dlat, dlon, shift_km = parallax.shift(39.93, 32.85, cloud_top_m=10_000)
    assert 14 <= shift_km <= 17  # ~10 km × tan(57°)
    assert dlat < 0 and dlon < 0  # towards the sub-satellite point (0°N, 0°E)


def test_shade_falls_north_of_a_high_cloud_at_noon():
    f = frame(box=(39, 40, 32, 33), top=9000.0)
    over, sun = middle(shade.overhead(f)), middle(shade.shade(f, NOON))
    assert 0.12 < sun[0] - over[0] < 0.2 and abs(sun[1] - over[1]) < 0.05  # 9 km / tan(27°) = 17 km
    low = middle(shade.shade(frame(box=(39, 40, 32, 33), top=600.0), NOON))
    assert low == pytest.approx((39.5, 32.5), abs=0.03)


def test_thin_ice_cloud_lets_sun_through_and_low_fog_ends_below_the_heights():
    s = np.sin(np.radians(27))
    at = lambda f, **k: float(shade.blocked(f, s, **k).max())
    assert at(frame(box=(39, 40, 32, 33), opacity=0.3, top=10_000, ice=True)) == 0.0
    assert at(frame(box=(39, 40, 32, 33), opacity=0.95, top=10_000, ice=True)) > 0.9
    fog = frame(box=(39, 40, 32, 33), top=1200.0)
    assert at(fog) == 1.0 and at(fog, above_fog=True) == 0.0


def test_blend_weights():
    assert blend.weights(0) == 1.0 and blend.weights(90) == 0.5 and blend.weights(300) == 0.0
    out = blend.combine(np.array([100.0]), np.array([0.0]), 90)
    assert out[0] == 50


def test_fci_needs_keys(monkeypatch):
    for k in ("EUMETSAT_KEY", "EUMETSAT_SECRET"):
        monkeypatch.delenv(k, raising=False)
    with pytest.raises(LayerDisabled):
        fci.frames(settings=Settings.from_env())


def _file(path, kind, rows=5568):
    """A file with the names, codes, scales and axis directions of the real ones (28 Dec 2026), clear but for one cloud and one snow field."""
    codes = {**fci._ENUM, "Not processed (no or corrupt data)": 0}
    with h5py.File(path, "w") as h:
        p = h.create_dataset("mtg_geos_projection", data=0); p.attrs["perspective_point_height"] = 35786400.0
        for n, s, o in (("x", -5.5887776e-05, 0.15561952), ("y", 5.5887776e-05, -0.15561952)):
            d = h.create_dataset(n, data=np.arange(1, rows + 1, dtype=np.int16)); d.attrs["scale_factor"] = s; d.attrs["add_offset"] = o
        with_cloud = np.zeros((rows, rows), bool); snow = with_cloud.copy()
        r, c = fci._pixels(*fci._axis(h, "x"), *fci._axis(h, "y"), 35786400.0)
        i, j = np.argmin(abs(fci.LAT - 39.9)), np.argmin(abs(fci.LON - 32.9)); with_cloud[r[i, j] - 3:r[i, j] + 4, c[i, j] - 3:c[i, j] + 4] = True
        i, j = np.argmin(abs(fci.LAT - 39.7)), np.argmin(abs(fci.LON - 44.3)); snow[r[i, j], c[i, j]] = True
        if kind == "mask":
            v = np.where(with_cloud, 3, np.where(snow, 8, 1)).astype(np.int8)
            h.create_dataset("cloud_state", data=v, dtype=h5py.enum_dtype(codes, basetype=np.int8), compression="gzip", chunks=(47, rows))
        else:
            for n, val, dt, fill, s in (("effective_cloudiness", 80, np.int8, -127, 0.01), ("cloud_top_height", 9000, np.uint16, 65535, 1.0), ("cloud_top_temperature", 23000, np.uint16, 65535, 0.01)):
                d = h.create_dataset(n, data=np.where(with_cloud, val, fill).astype(dt), compression="gzip", chunks=(47, rows))
                d.attrs["_FillValue"] = np.array([fill], dt); d.attrs["scale_factor"] = np.array([s], np.float32)


def test_fci_reader_places_a_cloud_where_it_is_and_takes_snow_for_clear(tmp_path):
    _file(tmp_path / "m.nc", "mask"); _file(tmp_path / "h.nc", "height")
    f = fci.read(tmp_path / "m.nc", tmp_path / "h.nc", NOON)
    assert middle(f.opacity) == pytest.approx((39.9, 32.9), abs=0.06)
    assert f.opacity.max() == pytest.approx(0.8) and f.top.max() == 9000 and f.ice[f.opacity > 0].all()
    assert not np.isnan(f.opacity).any() and f.opacity[np.argmin(abs(fci.LAT - 39.7)), np.argmin(abs(fci.LON - 44.3))] == 0
    fci._save(f, tmp_path / "20261227T1000.npz"); g = fci._load(tmp_path / "20261227T1000.npz")
    assert g.time == NOON and np.allclose(g.opacity, f.opacity, atol=0.006) and (g.ice == f.ice).all()


def test_fci_reader_refuses_other_codes(tmp_path):
    with h5py.File(tmp_path / "bad.nc", "w") as h:
        h.create_dataset("cloud_state", data=np.zeros((4, 4), np.int8))
    with pytest.raises(ValueError):
        fci.read(tmp_path / "bad.nc", tmp_path / "bad.nc", NOON)


def _run(monkeypatch, frames, tids=("t39_32",), start="2026-12-27T10:00"):
    calls = []
    monkeypatch.setattr(layer.eumetsat_fci, "frames", lambda *a, **k: calls.append(1) or frames)
    layer._runs.clear()
    times = pd.date_range(start, periods=5, freq="90min")
    fields = {n: np.full((5, 50, 50), 50, np.uint8) for n in ("sunProb", "sunProbAboveFog", "clearProb")}
    fields["sunProb"][-1:] = 255
    out = [layer.satellite_layer(t, times, fields) for t in tids]
    layer._runs.clear()
    return out, calls


def test_satellite_layer_fetches_once_and_fades_into_the_model(monkeypatch):
    out, calls = _run(monkeypatch, [frame("2026-12-27T09:50"), frame()], ("t39_32", "t39_33", "t40_32"))
    f, src = out[0]
    assert len(calls) == 1 and src == ["fci-nowcast"]
    assert f["sunProb"][0].min() == 100 and 70 <= f["sunProb"][1].mean() <= 80 and (f["sunProb"][-1:] == 255).all()
    assert f["clearProb"][0].min() == 100 and f["clearProb"][-1].mean() == 50


def test_fog_seen_from_space_keeps_the_heights_sunny(monkeypatch):
    fog = [frame(t, box=(36, 43, 28, 38), top=1300.0) for t in ("2026-12-27T09:50", NOON)]
    f = _run(monkeypatch, fog)[0][0][0]
    assert f["sunProb"][0].max() == 0 and f["sunProbAboveFog"][0].min() == 100


def test_a_failed_fetch_leaves_the_model_alone(monkeypatch):
    def boom(*a, **k): raise OSError("down")
    monkeypatch.setattr(layer.eumetsat_fci, "frames", boom); layer._runs.clear()
    fields = {"sunProb": np.full((21, 50, 50), 50, np.uint8)}
    assert layer.satellite_layer("t39_32", pd.date_range(NOON, periods=21, freq="15min"), fields) == (fields, [])
    layer._runs.clear()
