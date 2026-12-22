"""HTTP helpers with polite exponential backoff (S3 'SlowDown' aware)."""
from __future__ import annotations

import time
from typing import Callable

import requests

BACKOFF = (1, 2, 4, 8, 16)
_session = requests.Session()
_session.headers["User-Agent"] = "clearspot-pipeline/0.1"


class SourceUnavailable(RuntimeError):
    pass


class NotFound(SourceUnavailable):
    pass


def _retryable(resp: requests.Response) -> bool:
    if resp.status_code in (429, 500, 502, 503, 504):
        return True
    return resp.status_code >= 400 and b"SlowDown" in resp.content[:300]


def get_with_backoff(url: str, headers: dict | None = None, *, max_tries: int = 6,
                     sleep: Callable[[float], None] = time.sleep, timeout: float = 120) -> bytes:
    last: Exception | None = None
    for attempt in range(max_tries):
        try:
            resp = _session.get(url, headers=headers or {}, timeout=timeout)
            if resp.status_code == 404:
                raise NotFound(url)
            if not _retryable(resp):
                resp.raise_for_status()
                return resp.content
            last = SourceUnavailable(f"{resp.status_code} {url}")
        except NotFound:
            raise
        except requests.RequestException as exc:
            last = exc
        if attempt < max_tries - 1:
            sleep(BACKOFF[min(attempt, len(BACKOFF) - 1)])
    raise SourceUnavailable(f"gave up after {max_tries} tries: {url}") from last


def exists(url: str, timeout: float = 30) -> bool:
    try:
        return _session.head(url, timeout=timeout).status_code == 200
    except requests.RequestException:
        return False
