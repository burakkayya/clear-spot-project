"""`clearspot` command line."""
from __future__ import annotations

import argparse
import logging
from datetime import datetime, timezone

from .config import PILOT_TILES
from .tiles import turkey_tiles

COMMANDS = ("live", "model", "sea", "clarity", "heights", "static", "light", "travel", "climate", "terrain", "verify", "backtest", "picture", "usage", "serve-api", "schedule")


def resolve_tiles(spec: str) -> list[str]:
    if spec == "pilot":
        return list(PILOT_TILES)
    if spec == "all":
        return turkey_tiles()
    return [t.strip() for t in spec.split(",") if t.strip()]


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="clearspot")
    sub = p.add_subparsers(dest="cmd", required=True)
    for cmd in COMMANDS:
        s = sub.add_parser(cmd)
        if cmd not in ("serve-api", "schedule", "verify", "backtest", "picture", "usage"):
            s.add_argument("--tiles", default="pilot")
        if cmd == "backtest":
            s.add_argument("--from", dest="date_from", required=True)
            s.add_argument("--to", dest="date_to", required=True)
        if cmd == "serve-api":
            s.add_argument("--host", default="0.0.0.0")
            s.add_argument("--port", type=int, default=8788)
        if cmd == "schedule":
            s.add_argument("--tiles", default="all")
            s.add_argument("--once", action="store_true")
    return p


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    args = build_parser().parse_args(argv)
    now = datetime.now(timezone.utc)
    if args.cmd == "live":
        from .runs import run_live
        print(run_live(now, resolve_tiles(args.tiles)))
    elif args.cmd == "model":
        from .runs import run_model
        print(run_model(now, resolve_tiles(args.tiles)))
    elif args.cmd == "serve-api":
        import uvicorn

        from .api.app import create_app
        uvicorn.run(create_app(), host=args.host, port=args.port, access_log=False)  # no client IPs in logs (spec §6.9)
    elif args.cmd == "schedule":
        from .scheduler import loop
        loop(resolve_tiles(args.tiles), once=args.once)
    else:
        from . import jobs
        getattr(jobs, args.cmd)(args, now)
