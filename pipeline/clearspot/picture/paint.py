"""The daily picture, drawn like the app's sky: the day's arc, its sunny stretches and the places that have them."""
from __future__ import annotations

from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image, ImageDraw, ImageFont

from ..brand import BRAND_NAME
from ..sun.geometry import solar_position

W, H, M = 1080, 1350, 84
S = 2  # drawn twice as large, then reduced: smooth edges
SKY = ((0x6D, 0xB1, 0xF7), (0xAB, 0xD6, 0xFD), (0xF6, 0xEC, 0xD6))
INK, SOFT, SUN = (0x0B, 0x1A, 0x35), (0x22, 0x31, 0x4D), (0xFF, 0xD5, 0x3D)
FOOT, TALL = 768, 270
FONTS = Path(__file__).parent / "fonts"


@lru_cache(maxsize=None)
def _font(part: str, size: int, weight: int) -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(str(FONTS / f"geologica-{part}.woff2"), size * S)
    f.set_variation_by_axes([weight])
    return f


def _part(ch: str) -> str:
    cp = ord(ch)
    return "latin" if cp <= 0xFF or cp in (0x131, 0x152, 0x153) or 0x2000 <= cp <= 0x206F else "latin-ext"


def _pieces(text: str, size: int, weight: int):
    """The web font comes in two files; each stretch of letters goes to the one that has them."""
    run = ""
    for ch in text:
        if run and _part(ch) != _part(run[-1]):
            yield run, _font(_part(run[-1]), size, weight)
            run = ""
        run += ch
    if run:
        yield run, _font(_part(run[-1]), size, weight)


def width(text: str, size: int, weight: int) -> float:
    return sum(f.getlength(t) for t, f in _pieces(text, size, weight)) / S


def _write(d: ImageDraw.ImageDraw, x: float, y: float, text: str, size: int, weight: int, fill=INK) -> float:
    for t, f in _pieces(text, size, weight):
        d.text((x * S, y * S), t, font=f, fill=fill, anchor="ls")
        x += f.getlength(t) / S
    return x


def _fit(text: str, size: int, weight: int, room: float) -> str:
    while width(text, size, weight) > room and len(text) > 2:
        text = text.rstrip("…")[:-1].rstrip() + "…"
    return text


def _sky(sun: tuple[float, float]) -> Image.Image:
    y = np.linspace(0, 1, H * S)[:, None]
    stops = np.array(SKY, float)
    col = np.where(y < 0.55, stops[0] + (stops[1] - stops[0]) * (y / 0.55), stops[1] + (stops[2] - stops[1]) * ((y - 0.55) / 0.45))
    img = np.repeat(col[:, None, :], W * S, axis=1)
    yy, xx = np.mgrid[0:H * S, 0:W * S]
    glow = np.clip(1 - np.hypot(xx - sun[0] * S, yy - sun[1] * S) / (430 * S), 0, 1)[..., None] ** 1.6 * 0.85
    return Image.fromarray((img + (np.array((255, 244, 205)) - img) * glow).round().astype(np.uint8))


def _pin(d: ImageDraw.ImageDraw, x: float, y: float, k: float) -> None:
    t = np.linspace(0, 1, 24)[:, None]
    curve = lambda *p: (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t ** 2 * p[2] + t ** 3 * p[3]
    pts = [np.array(p, float) for p in ((0, 0), (-3.6, -13), (-23, -27), (-23, -48))]
    a = np.linspace(np.pi, 2 * np.pi, 40)[:, None]
    left, dome = curve(*pts), np.concatenate([23 * np.cos(a), -48 + 23 * np.sin(a)], axis=1)
    right = (left * (-1, 1))[::-1]
    d.polygon([((x + px * k) * S, (y + py * k) * S) for px, py in np.concatenate([left, dome, right])], fill=INK)
    r = 9 * k
    d.ellipse([(x - r) * S, (y - 48 * k - r) * S, (x + r) * S, (y - 48 * k + r) * S], fill=SUN)


def paint(title: tuple[str, str], day: str, picks, light: tuple[datetime, datetime], at: tuple[float, float]) -> Image.Image:
    rise, down = light
    span = (down - rise).total_seconds()
    ts = pd.date_range(rise, down, periods=241)
    el = np.clip(solar_position(ts, *at)[0], 0, None)
    peak = max(8.0, float(el.max()))
    tall = TALL * (0.6 + 0.4 * min(1.0, peak / 72))  # a low winter sun draws a low arc, as in the app

    def xy(t: datetime) -> tuple[float, float]:
        f = min(1.0, max(0.0, (t - rise).total_seconds() / span))
        return M + f * (W - 2 * M), FOOT - float(np.interp(f * 240, np.arange(241), el)) / peak * tall

    midnight = rise.replace(hour=0, minute=0, second=0, microsecond=0)
    clock = lambda s: midnight + timedelta(hours=int(s[:2]), minutes=int(s[3:]))
    img = _sky(xy(clock(picks[0].start)))
    d = ImageDraw.Draw(img)
    dot = lambda p, r, fill: d.ellipse([(p[0] - r) * S, (p[1] - r) * S, (p[0] + r) * S, (p[1] + r) * S], fill=fill)

    _write(d, M, 132, day, 44, 400, SOFT)
    size = next(s for s in range(112, 50, -4) if max(width(title[0], s, 300), width(title[1], s, 700)) <= W - 2 * M)
    _write(d, M - 5, 132 + size * 1.25, title[0], size, 300)
    _write(d, M - 5, 132 + size * 2.35, title[1], size, 700)

    n = int((W - 2 * M) / 17)
    for k in range(n + 1):
        dot(xy(rise + timedelta(seconds=span * k / n)), 2.6, tuple((3 * a + 2 * b) // 5 for a, b in zip(INK, SKY[1])))
    for extra, fill in ((5, INK), (0, SUN)):  # every sunny stretch, outlined like the app's ribbon
        for p in picks:
            a, b = clock(p.start) + timedelta(minutes=5), clock(p.end) - timedelta(minutes=5)  # neighbours stay two
            for k in range(161):
                dot(xy(a + (b - a) * k / 160), 13 + extra, fill)
    first = xy(clock(picks[0].start))
    dot(first, 33, INK); dot(first, 28, SUN)

    y, gap = 884, 132
    for p in picks:
        _write(d, M, y, f"{p.start}–{p.end}", 56, 700)
        _write(d, M, y + 50, _fit(p.name, 42, 400, W - 2 * M), 42, 400, SOFT)
        y += gap
    _pin(d, M + 20, H - 52, 0.72)
    x = _write(d, M + 56, H - 66, BRAND_NAME[:5], 42, 300)
    _write(d, x, H - 66, BRAND_NAME[5:], 42, 700)
    return img.resize((W, H), Image.LANCZOS)
