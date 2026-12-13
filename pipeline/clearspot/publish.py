"""Publishers: local directory (dev, served by Caddy) or Cloudflare R2 (S3 API)."""
from __future__ import annotations

import gzip
import json
import os
import tempfile
from pathlib import Path
from typing import Protocol

from .config import OUT_DIR, Settings
from .sources import LayerDisabled


def _dumps(obj: dict) -> bytes:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


class Publisher(Protocol):
    def put_json(self, key: str, obj: dict) -> None: ...
    def put_json_gz(self, key: str, obj: dict) -> None: ...
    def put_bytes_gz(self, key: str, data: bytes) -> None: ...
    def get_json(self, key: str) -> dict | None: ...


class LocalPublisher:
    def __init__(self, out_dir: Path | str = OUT_DIR):
        self.root = Path(out_dir)

    def _write(self, key: str, data: bytes) -> None:
        path = self.root / key
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-")
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.replace(tmp, path)

    def put_json(self, key: str, obj: dict) -> None:
        self._write(key, _dumps(obj))

    def put_json_gz(self, key: str, obj: dict) -> None:
        self._write(key, gzip.compress(_dumps(obj), mtime=0))

    def put_bytes_gz(self, key: str, data: bytes) -> None:
        self._write(key, gzip.compress(data, mtime=0))

    def get_json(self, key: str) -> dict | None:
        path = self.root / key
        if not path.exists():
            return None
        raw = path.read_bytes()
        return json.loads(gzip.decompress(raw) if key.endswith(".gz") else raw)


class R2Publisher:
    def __init__(self, settings: Settings):
        if not settings.has_r2:
            raise LayerDisabled("R2 credentials missing")
        import boto3

        self.bucket = os.environ["R2_BUCKET"]
        self.s3 = boto3.client(
            "s3", endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"], aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
            region_name="auto")

    def _put(self, key: str, data: bytes, content_type: str) -> None:
        self.s3.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type,
                           CacheControl="public, max-age=60")

    def put_json(self, key: str, obj: dict) -> None:
        self._put(key, _dumps(obj), "application/json")

    def put_json_gz(self, key: str, obj: dict) -> None:
        self._put(key, gzip.compress(_dumps(obj), mtime=0), "application/octet-stream")

    def put_bytes_gz(self, key: str, data: bytes) -> None:
        self._put(key, gzip.compress(data, mtime=0), "application/octet-stream")

    def get_json(self, key: str) -> dict | None:
        try:
            body = self.s3.get_object(Bucket=self.bucket, Key=key)["Body"].read()
        except self.s3.exceptions.NoSuchKey:
            return None
        return json.loads(gzip.decompress(body) if key.endswith(".gz") else body)


def get_publisher(settings: Settings, out_dir: Path | str = OUT_DIR) -> Publisher:
    return R2Publisher(settings) if settings.has_r2 else LocalPublisher(out_dir)
