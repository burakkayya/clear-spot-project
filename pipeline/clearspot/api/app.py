"""FastAPI app: POST /v1/feedback, GET /health. Never stores IP addresses."""
from __future__ import annotations

import os
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field

from .store import FeedbackStore

LANGS = ("en", "tr", "ru", "de", "ar", "fr", "es", "it", "zh-Hans")
RATE_LIMIT = 30  # requests per minute per client (kept in memory only)


class Feedback(BaseModel):
    model_config = ConfigDict(extra="forbid")
    cell: str = Field(pattern=r"^c\d{3,4}_\d{3,4}$")
    spotId: str | None = Field(default=None, pattern=r"^osm-[nwr]\d+$")
    verdict: Literal["up", "down"]
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    lang: Literal[LANGS]  # type: ignore[valid-type]


def create_app(db_path: Path | str | None = None, clock=time.monotonic) -> FastAPI:
    store = FeedbackStore(db_path or os.environ.get("CLEARSPOT_FEEDBACK_DB", "/data/feedback.sqlite"))
    hits: dict[str, deque] = defaultdict(deque)
    trusted = {h.strip() for h in os.environ.get("CLEARSPOT_TRUSTED_PROXIES", "").split(",") if h.strip()}
    app = FastAPI(title="ClearSpot API", docs_url=None, redoc_url=None)
    app.state.rate_keys = hits  # in memory only, never written anywhere
    last_sweep = [clock()]

    def client_key(request: Request) -> str:
        peer = request.client.host if request.client else "?"
        fwd = request.headers.get("x-forwarded-for", "")
        return fwd.split(",")[0].strip() or peer if peer in trusted else peer

    def sweep(now: float) -> None:
        if now - last_sweep[0] < 60:
            return
        last_sweep[0] = now
        for k in [k for k, q in hits.items() if not q or now - q[-1] > 60]:
            del hits[k]
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["*"])

    @app.get("/health")
    def health() -> dict:
        return {"ok": True}

    @app.post("/v1/feedback", status_code=204)
    def feedback(body: Feedback, request: Request) -> Response:
        now = clock()
        sweep(now)
        q = hits[client_key(request)]
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= RATE_LIMIT:
            raise HTTPException(status_code=429, detail="too many requests")
        q.append(now)
        store.add(body.cell, body.spotId, body.verdict, body.date, body.lang)
        return Response(status_code=204)

    return app
