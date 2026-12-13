from clearspot.cli import build_parser, resolve_tiles
from clearspot.config import PILOT_TILES


def test_pilot_alias():
    assert resolve_tiles("pilot") == list(PILOT_TILES)


def test_explicit_tiles():
    assert resolve_tiles("t39_32,t36_27") == ["t39_32", "t36_27"]


def test_all_tiles():
    assert len(resolve_tiles("all")) > 100


def test_parser_has_commands():
    p = build_parser()
    for cmd in ("live", "model", "sea", "static", "travel", "climate", "verify", "backtest", "serve-api", "schedule"):
        assert p.parse_args([cmd] + (["--from", "2026-01-01", "--to", "2026-01-02"] if cmd == "backtest" else [])).cmd == cmd
