from clearspot.config import PILOT_TILES, Settings
from clearspot.tiles import grid_coords, tile_bounds, tile_id, turkey_tiles


def test_tile_id_ankara():
    assert tile_id(39.93, 32.85) == "t39_32"


def test_tile_id_negative_edge():
    assert tile_id(37.0, 27.0) == "t37_27"


def test_bounds():
    assert tile_bounds("t36_28") == (28.0, 36.0, 29.0, 37.0)


def test_turkey_tiles_contains_pilots():
    assert set(PILOT_TILES) <= set(turkey_tiles())


def test_turkey_tile_count():
    assert 100 <= len(turkey_tiles()) <= 140


def test_grid_centers():
    la, lo = grid_coords("t39_32", 0.02)
    assert len(la) == 50 and abs(la[0] - 39.01) < 1e-9 and abs(lo[-1] - 32.99) < 1e-9


def test_settings_without_env(monkeypatch):
    for k in ("EUMETSAT_KEY", "EUMETSAT_SECRET"):
        monkeypatch.delenv(k, raising=False)
    assert Settings.from_env().has_eumetsat is False


def test_gokceada_tile_is_in_turkey():
    assert "t40_25" in turkey_tiles()
