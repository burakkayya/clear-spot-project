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
    for cmd in ("live", "model", "sea", "static", "light", "travel", "climate", "verify", "backtest", "serve-api", "schedule"):
        assert p.parse_args([cmd] + (["--from", "2026-01-01", "--to", "2026-01-02"] if cmd == "backtest" else [])).cmd == cmd


def test_feedback_api_keeps_no_access_log(monkeypatch):
    import uvicorn
    from clearspot import cli
    seen = {}
    monkeypatch.setattr(uvicorn, "run", lambda app, **kw: seen.update(kw))
    cli.main(["serve-api"])
    assert seen.get("access_log") is False  # an access log would store client IPs (spec §6.9)
