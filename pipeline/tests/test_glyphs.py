from PIL import ImageFont

from clearspot.glyphs import Glyph, encode_range, render


def _varint(b, i):
    v = s = 0
    while True:
        x = b[i]; i += 1; v |= (x & 0x7F) << s; s += 7
        if x < 0x80:
            return v, i


def _fields(b):
    i, out = 0, []
    while i < len(b):
        key, i = _varint(b, i)
        f, t = key >> 3, key & 7
        if t == 0:
            v, i = _varint(b, i)
        else:
            n, i = _varint(b, i); v = b[i:i + n]; i += n
        out.append((f, v))
    return out


def _zig(v):
    return (v >> 1) ^ -(v & 1)


FONT = ImageFont.load_default(size=24)


def test_letter_is_a_signed_distance_field():
    g = render(FONT, ord("I"), ascent=26)
    assert g.width > 0 and g.height > 10 and g.advance > 0
    assert len(g.bitmap) == (g.width + 6) * (g.height + 6)
    w = g.width + 6
    mid = g.bitmap[(3 + g.height // 2) * w + 3 + g.width // 2]
    assert mid > 192            # inside the stroke
    assert g.bitmap[0] < 100    # far outside


def test_space_has_advance_and_no_bitmap():
    g = render(FONT, ord(" "), ascent=26)
    assert g.bitmap == b"" and g.width == 0 and g.advance > 0


def test_range_encodes_as_maplibre_glyph_pbf():
    pbf = encode_range("cs-regular", 0, [render(FONT, ord("A"), ascent=26), Glyph(ord("B"), b"", 0, 0, -2, -5, 9)])
    (f, stack), = _fields(pbf)
    assert f == 1
    fs = _fields(stack)
    assert fs[0] == (1, b"cs-regular") and fs[1] == (2, b"0-255")
    glyphs = [dict(_fields(v)) for k, v in fs if k == 3]
    assert [g[1] for g in glyphs] == [65, 66]
    assert _zig(glyphs[1][5]) == -2 and _zig(glyphs[1][6]) == -5 and glyphs[1][7] == 9
