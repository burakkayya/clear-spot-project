"""MapLibre glyph PBFs (signed distance fields) from TrueType fonts, so map labels need no third-party font server.

`build(out_dir, name, primary, fallback)` writes `{out_dir}/{name}/{start}-{end}.pbf` for every 256-codepoint range of the
Basic Multilingual Plane. Codepoints missing from the primary font (e.g. Arabic in Open Sans) come from the fallback.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt

SIZE = 24      # MapLibre ONE_EM
BUFFER = 3     # GLYPH_PBF_BORDER
RADIUS = 8
CUTOFF = 0.25  # edge lands at 191/255 ≈ MapLibre's 0.75 SDF threshold


@dataclass
class Glyph:
    id: int
    bitmap: bytes
    width: int
    height: int
    left: int
    top: int
    advance: int


def render(font: ImageFont.FreeTypeFont, cp: int, ascent: int) -> Glyph:
    ch = chr(cp)
    advance = int(round(font.getlength(ch)))
    l, t, r, b = font.getbbox(ch, anchor="ls")
    if r <= l or b <= t:
        return Glyph(cp, b"", 0, 0, 0, 0, advance)
    w, h = r - l, b - t
    img = Image.new("L", (w + 2 * BUFFER, h + 2 * BUFFER), 0)
    ImageDraw.Draw(img).text((BUFFER - l, BUFFER - t), ch, font=font, fill=255, anchor="ls")
    a = np.asarray(img, dtype=np.float32) / 255.0
    inside = a > 0.5
    dist = distance_transform_edt(~inside) - distance_transform_edt(inside)
    sdf = np.clip(255 - 255 * (dist / RADIUS + CUTOFF), 0, 255).astype(np.uint8)
    return Glyph(cp, sdf.tobytes(), w, h, int(l), int(-t - ascent), advance)


def _varint(v: int) -> bytes:
    out = bytearray()
    while True:
        b = v & 0x7F
        v >>= 7
        out.append(b | (0x80 if v else 0))
        if not v:
            return bytes(out)


def _key(field: int, wire: int) -> bytes:
    return _varint(field << 3 | wire)


def _bytes(field: int, data: bytes) -> bytes:
    return _key(field, 2) + _varint(len(data)) + data


def _uint(field: int, v: int) -> bytes:
    return _key(field, 0) + _varint(v)


def _sint(field: int, v: int) -> bytes:
    return _uint(field, (v << 1) ^ (v >> 63))


def encode_range(name: str, start: int, glyphs: list[Glyph]) -> bytes:
    body = _bytes(1, name.encode()) + _bytes(2, f"{start}-{start + 255}".encode())
    for g in glyphs:
        gb = _uint(1, g.id) + (_bytes(2, g.bitmap) if g.bitmap else b"") + _uint(3, g.width) + _uint(4, g.height)
        gb += _sint(5, g.left) + _sint(6, g.top) + _uint(7, g.advance)
        body += _bytes(3, gb)
    return _bytes(1, body)


def _cmap(path: Path) -> set[int]:
    from fontTools.ttLib import TTFont

    return set(TTFont(str(path))["cmap"].getBestCmap())


def build(out_dir: Path, name: str, primary: Path, fallback: Path | None = None) -> int:
    fonts = [(ImageFont.truetype(str(primary), SIZE, layout_engine=ImageFont.Layout.BASIC), _cmap(primary))]
    if fallback:
        fonts.append((ImageFont.truetype(str(fallback), SIZE, layout_engine=ImageFont.Layout.BASIC), _cmap(fallback)))
    ascent = fonts[0][0].getmetrics()[0]
    target = out_dir / name
    target.mkdir(parents=True, exist_ok=True)
    count = 0
    for start in range(0, 65536, 256):
        glyphs = []
        for cp in range(start, start + 256):
            font = next((f for f, cm in fonts if cp in cm), None)
            if font is not None and cp >= 32:
                glyphs.append(render(font, cp, ascent))
        (target / f"{start}-{start + 255}.pbf").write_bytes(encode_range(name, start, glyphs))
        count += len(glyphs)
    return count
