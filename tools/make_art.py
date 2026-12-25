#!/usr/bin/env python3
"""Draws Nightcrate's home-screen art: a crate under a crescent moon, on a night sky.

    python3 tools/make_art.py                 writes app/sce_sys/icon0.png, pic0.dds and pic1.dds
    python3 tools/make_art.py --preview DIR   also writes the backgrounds, decoded again, as PNGs in DIR

Nothing to install: the shapes are drawn from signed distances, so their edges are smooth, and the
backgrounds are packed as the console reads them, 3840x2160 BC7 textures (mode 6 blocks) in a DDS
file. The colours are at the top; change one and run it again.
"""

import argparse
import math
import os
import random
import struct
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "app", "sce_sys"))


def rgb(value):
    value = value.lstrip("#")
    return tuple(float(int(value[i:i + 2], 16)) for i in (0, 2, 4))


# The crate (the logo's, app/ui/Logo.jsx), the moon and the stars.
FRAME_TOP, FRAME_BOTTOM = rgb("#C9772A"), rgb("#9C5318")
PLANK_TOP, PLANK_BOTTOM = rgb("#F6BA58"), rgb("#E08E34")
BRACE_TOP, BRACE_BOTTOM = rgb("#D8862F"), rgb("#B7641E")
GAP, NAIL, OUTLINE = rgb("#6B3810"), rgb("#4E280B"), rgb("#2A1405")
MOON_LIGHT, MOON_DARK, MOON_GLOW = rgb("#FFF2CC"), rgb("#F5C766"), rgb("#FFDB8E")
STAR = rgb("#FFF8E6")
BLACK = (0.0, 0.0, 0.0)

# The icon's sky and hill.
ICON_SKY_TOP, ICON_SKY_BOTTOM, ICON_GLOW = rgb("#0E1334"), rgb("#2B1A55"), rgb("#5B45B5")
ICON_HILL_TOP, ICON_HILL_BOTTOM, ICON_HILL_RIM = rgb("#1B1539"), rgb("#0D0A20"), rgb("#5A48A6")

# The background's: darker on the left, where the console writes the app's name and buttons.
SKY_TOP, SKY_BOTTOM = rgb("#05081A"), rgb("#1A1138")
GLOW_A, GLOW_B = rgb("#3B2A86"), rgb("#1A2A6E")
HILL_TOP, HILL_BOTTOM, HILL_RIM = rgb("#120E2A"), rgb("#07060F"), rgb("#4A3A8C")

AA = 1.0  # edges are a pixel wide


def mix(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def cover(d):
    """How much of a pixel a shape covers, from its signed distance (negative inside)."""
    return clamp(0.5 - d / AA)


def sd_round_rect(x, y, cx, cy, hw, hh, r):
    qx = abs(x - cx) - hw + r
    qy = abs(y - cy) - hh + r
    ox, oy = (qx if qx > 0 else 0.0), (qy if qy > 0 else 0.0)
    return math.sqrt(ox * ox + oy * oy) + min(max(qx, qy), 0.0) - r


def sd_segment(x, y, ax, ay, bx, by, r):
    px, py, dx, dy = x - ax, y - ay, bx - ax, by - ay
    h = clamp((px * dx + py * dy) / (dx * dx + dy * dy))
    ex, ey = px - dx * h, py - dy * h
    return math.sqrt(ex * ex + ey * ey) - r


def sd_ellipse(x, y, cx, cy, rx, ry):
    """Close to the true distance near the edge, which is where it is used."""
    u, v = (x - cx) / rx, (y - cy) / ry
    k = math.sqrt(u * u + v * v)
    if k == 0:
        return -min(rx, ry)
    gu, gv = u / rx, v / ry
    return (k - 1.0) * k / math.sqrt(gu * gu + gv * gv)


def glow(c, x, y, cx, cy, r, color, strength):
    dx, dy = x - cx, y - cy
    d2 = dx * dx + dy * dy
    if d2 >= r * r:
        return c
    h = 1.0 - math.sqrt(d2) / r
    return mix(c, color, strength * h * h)


def paint_star(c, x, y, star):
    sx, sy, r, a, halo = star
    dx, dy = x - sx, y - sy
    reach = halo if halo > r + 2 else r + 2
    if dx > reach or dx < -reach or dy > reach or dy < -reach:
        return c
    dist = math.sqrt(dx * dx + dy * dy)
    if halo and dist < halo:
        h = 1.0 - dist / halo
        c = mix(c, STAR, 0.2 * a * h * h)
    k = cover(dist - r) * a
    return mix(c, STAR, k) if k > 0 else c


class Moon:
    def __init__(self, cx, cy, r, glow_r):
        self.cx, self.cy, self.r, self.glow_r = cx, cy, r, glow_r
        # The dark part is a second circle up and to the right: a crescent lit from the lower left.
        self.ix, self.iy, self.ir = cx + 0.38 * r, cy - 0.30 * r, 0.88 * r
        self.box = (cx - r - 2, cy - r - 2, cx + r + 2, cy + r + 2)

    def glow(self, c, x, y):
        return glow(c, x, y, self.cx, self.cy, self.glow_r, MOON_GLOW, 0.2)

    def paint(self, c, x, y):
        b = self.box
        if x < b[0] or x > b[2] or y < b[1] or y > b[3]:
            return c
        d1 = math.hypot(x - self.cx, y - self.cy) - self.r
        d2 = math.hypot(x - self.ix, y - self.iy) - self.ir
        k = cover(max(d1, -d2))
        if k <= 0:
            return c
        t = clamp(((x - self.cx) - (y - self.cy)) / (2.8 * self.r) + 0.5)
        return mix(c, mix(MOON_LIGHT, MOON_DARK, t), k)


class Crate:
    """The crate front: a frame, three planks, a diagonal brace and a nail in each corner."""

    def __init__(self, cx, cy, s):
        self.cx, self.cy, self.s = cx, cy, s
        self.hw, self.hh, self.radius, border = 150 * s, 118 * s, 24 * s, 30 * s
        self.ihw, self.ihh = self.hw - border, self.hh - border
        self.shadow = (cx, cy + self.hh + 10 * s, self.hw * 1.15, 22 * s)
        pad = 30 * s
        self.box = (cx - self.hw * 1.15 - pad, cy - self.hh - 4 * s, cx + self.hw * 1.15 + pad, cy + self.hh + 32 * s + pad)
        inset = 20 * s
        self.brace = (cx - self.ihw + inset, cy + self.ihh - inset, cx + self.ihw - inset, cy - self.ihh + inset, 17 * s)
        n = 15 * s
        self.nails = [(cx + sx * (self.hw - n), cy + sy * (self.hh - n)) for sx in (-1, 1) for sy in (-1, 1)]
        self.gaps = [cy - self.ihh + 2 * self.ihh * k / 3 for k in (1, 2)]

    def covers(self, x0, y0, x1, y1):
        b = self.box
        return x1 >= b[0] and x0 <= b[2] and y1 >= b[1] and y0 <= b[3]

    def paint(self, c, x, y):
        b = self.box
        if x < b[0] or x > b[2] or y < b[1] or y > b[3]:
            return c
        s = self.s
        scx, scy, srx, sry = self.shadow
        a = clamp(0.5 - sd_ellipse(x, y, scx, scy, srx, sry) / (28 * s)) * 0.5
        if a > 0:
            c = mix(c, BLACK, a)
        d_out = sd_round_rect(x, y, self.cx, self.cy, self.hw, self.hh, self.radius)
        k_out = cover(d_out)
        if k_out <= 0:
            return c
        t = clamp((y - (self.cy - self.hh)) / (2 * self.hh))
        wood = mix(FRAME_TOP, FRAME_BOTTOM, t)
        d_in = sd_round_rect(x, y, self.cx, self.cy, self.ihw, self.ihh, 6 * s)
        k_in = cover(d_in)
        if k_in > 0:
            plank = mix(PLANK_TOP, PLANK_BOTTOM, t)
            for gy in self.gaps:
                g = cover(abs(y - gy) - 3.5 * s)
                if g > 0:
                    plank = mix(plank, GAP, g)
            ax, ay, bx, by, r = self.brace
            db = sd_segment(x, y, ax, ay, bx, by, r)
            kb = cover(db)
            if kb > 0:
                plank = mix(plank, mix(BRACE_TOP, BRACE_BOTTOM, t), kb)
            edge = cover(abs(db) - 1.8 * s)
            if edge > 0:
                plank = mix(plank, GAP, edge * 0.85)
            wood = mix(wood, plank, k_in)
        groove = cover(abs(d_in) - 2.2 * s)
        if groove > 0:
            wood = mix(wood, GAP, groove * 0.9)
        for nx, ny in self.nails:
            kn = cover(math.hypot(x - nx, y - ny) - 6.5 * s)
            if kn > 0:
                wood = mix(wood, NAIL, kn)
        rim = cover(abs(d_out + 2.0 * s) - 2.0 * s)
        if rim > 0:
            wood = mix(wood, OUTLINE, rim * 0.9)
        return mix(c, wood, k_out)


class Scene:
    """A sky, a hill the crate stands on, stars, the moon and the crate."""

    def __init__(self, width, height, sky, sky_glows, hill, hill_colors, moon, crate, stars):
        self.width, self.height = width, height
        self.sky_top, self.sky_bottom = sky
        self.sky_glows = sky_glows
        self.hill = hill
        self.hill_top, self.hill_bottom, self.hill_rim = hill_colors
        self.moon, self.crate, self.stars = moon, crate, stars
        self.hill_crest = hill[1] - hill[3]
        self.rim = max(3.0, width / 1280)

    def hill_sd(self, x, y):
        cx, cy, rx, ry = self.hill
        return sd_ellipse(x, y, cx, cy, rx, ry)

    def sky(self, x, y):
        c = mix(self.sky_top, self.sky_bottom, y / self.height)
        for gx, gy, gr, color, strength in self.sky_glows:
            c = glow(c, x, y, gx, gy, gr, color, strength)
        return self.moon.glow(c, x, y)

    def ground(self, y):
        return mix(self.hill_top, self.hill_bottom, clamp((y - self.hill_crest) / (self.height * 0.13)))

    def flat(self, x, y):
        """A smooth stretch's colour: sky or hill, nothing drawn on it."""
        return self.ground(y) if self.hill_sd(x, y) < 0 else self.sky(x, y)

    def pixel(self, x, y, stars=None):
        stars = self.stars if stars is None else stars
        d = self.hill_sd(x, y)
        k = cover(d)
        c = None
        if k < 1:
            c = self.sky(x, y)
            for star in stars:
                c = paint_star(c, x, y, star)
            c = self.moon.paint(c, x, y)
        if k > 0:
            g = self.ground(y)
            rim = cover(abs(d + self.rim * 1.7) - self.rim)
            if rim > 0:
                g = mix(g, self.hill_rim, rim * 0.85)
            c = g if c is None else mix(c, g, k)
        return self.crate.paint(c, x, y)


def icon_scene():
    stars = [(70, 70, 2.6, 0.9), (140, 120, 1.8, 0.7), (205, 58, 2.2, 0.8), (262, 140, 1.6, 0.6), (95, 190, 2.0, 0.7),
             (40, 262, 1.6, 0.5), (472, 252, 2.0, 0.7), (440, 52, 1.8, 0.6), (296, 74, 2.8, 0.95), (180, 196, 1.4, 0.5),
             (470, 176, 1.5, 0.55), (30, 140, 1.4, 0.5), (240, 28, 1.5, 0.6), (120, 38, 1.3, 0.5), (482, 318, 1.6, 0.5),
             (52, 330, 1.8, 0.6)]
    return Scene(512, 512, (ICON_SKY_TOP, ICON_SKY_BOTTOM), [(256, 340, 290, ICON_GLOW, 0.45)],
                 (256, 650, 430, 208), (ICON_HILL_TOP, ICON_HILL_BOTTOM, ICON_HILL_RIM),
                 Moon(362, 130, 64, 150), Crate(250, 338, 1.0),
                 [(x, y, r, a, r * 5 if r >= 2.4 else 0) for x, y, r, a in stars])


def background_scene():
    width, height = 3840, 2160
    moon, crate = Moon(3150, 560, 250, 780), Crate(2880, 1528, 3.0)
    scene = Scene(width, height, (SKY_TOP, SKY_BOTTOM), [(2650, 1250, 1900, GLOW_A, 0.55), (450, 200, 1100, GLOW_B, 0.35)],
                  (2880, 2810, 2900, 930), (HILL_TOP, HILL_BOTTOM, HILL_RIM), moon, crate, [])
    rng = random.Random(7)
    while len(scene.stars) < 330:
        x, y = rng.uniform(0, width), rng.uniform(0, height)
        if scene.hill_sd(x, y) < 40 or math.hypot(x - moon.cx, y - moon.cy) < moon.r + 40 or crate.covers(x, y, x, y):
            continue
        r = 1.3 + 3.4 * rng.random() ** 4
        scene.stars.append((x, y, r, 0.35 + 0.6 * rng.random(), r * 6 if r > 3.2 else 0))
    return scene


# PNG, 8-bit RGB.
def write_png(path, width, height, rows):
    raw = b"".join(b"\x00" + bytes(row) for row in rows)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
                + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def byte(v):
    return 0 if v <= 0 else 255 if v >= 255 else int(v + 0.5)


# BC7 mode 6: one pair of RGBA 7.7.7.7 endpoints with a p-bit each, sixteen 4-bit indices.
WEIGHTS = (0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64)
NEAREST = [min(range(16), key=lambda i: abs(WEIGHTS[i] - w)) for w in range(65)]
ZERO = [0] * 16


def q7(v):
    """A channel as a 7-bit endpoint whose p-bit is 1 (so alpha is exactly 255): 2*q+1."""
    q = int(round((v - 1.0) / 2.0))
    return 0 if q < 0 else 127 if q > 127 else q


def pack_mode6(q0, q1, indices):
    bits, pos = 1 << 6, 7
    for ch in range(3):
        bits |= q0[ch] << pos
        bits |= q1[ch] << (pos + 7)
        pos += 14
    bits |= (127 << pos) | (127 << (pos + 7)) | (1 << (pos + 14)) | (1 << (pos + 15))
    pos += 16
    bits |= indices[0] << pos  # the anchor index: 3 bits, its top bit always 0
    pos += 3
    for i in range(1, 16):
        bits |= indices[i] << pos
        pos += 4
    return bits.to_bytes(16, "little")


def encode_block(pixels):
    lum = [0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2] for p in pixels]
    lo = pixels[lum.index(min(lum))]
    hi = pixels[lum.index(max(lum))]
    q0 = (q7(lo[0]), q7(lo[1]), q7(lo[2]))
    q1 = (q7(hi[0]), q7(hi[1]), q7(hi[2]))
    if q0 == q1:
        return pack_mode6(q0, q0, ZERO)
    e0 = [2 * q + 1 for q in q0]
    d = [2 * q1[i] + 1 - e0[i] for i in range(3)]
    dd = float(d[0] * d[0] + d[1] * d[1] + d[2] * d[2])
    indices = []
    for p in pixels:
        t = ((p[0] - e0[0]) * d[0] + (p[1] - e0[1]) * d[1] + (p[2] - e0[2]) * d[2]) / dd
        w = 0 if t <= 0 else 64 if t >= 1 else int(t * 64 + 0.5)
        indices.append(NEAREST[w])
    if indices[0] >= 8:  # the anchor's top bit is not stored: swap the ends instead
        q0, q1 = q1, q0
        indices = [15 - i for i in indices]
    return pack_mode6(q0, q1, indices)


def decode_block(block):
    bits = int.from_bytes(block, "little")
    if bits & 0x7F != 0x40:
        raise ValueError("not a mode 6 block")
    values, pos = [], 7
    for _ in range(8):
        values.append((bits >> pos) & 0x7F)
        pos += 7
    p0, p1 = (bits >> pos) & 1, (bits >> (pos + 1)) & 1
    pos += 2
    r0, r1, g0, g1, b0, b1, a0, a1 = values
    e0 = [(c << 1) | p0 for c in (r0, g0, b0, a0)]
    e1 = [(c << 1) | p1 for c in (r1, g1, b1, a1)]
    indices = [(bits >> pos) & 7]
    pos += 3
    for _ in range(15):
        indices.append((bits >> pos) & 15)
        pos += 4
    return [tuple(((64 - WEIGHTS[i]) * a + WEIGHTS[i] * b + 32) >> 6 for a, b in zip(e0, e1)) for i in indices]


def dds_header(width, height, size):
    # CAPS | HEIGHT | WIDTH | PIXELFORMAT | MIPMAPCOUNT | LINEARSIZE; a DX10 pixel format; BC7_UNORM (98).
    header = struct.pack("<4s7I44x", b"DDS ", 124, 0xA1007, height, width, size, 0, 1)
    header += struct.pack("<2I4s5I", 32, 0x4, b"DX10", 0, 0, 0, 0, 0)
    header += struct.pack("<5I", 0x1000, 0, 0, 0, 0)
    return header + struct.pack("<5I", 98, 3, 0, 1, 0)


def background_blocks(scene):
    """The background as BC7 blocks, row by row. Smooth stretches are one colour a block; blocks a
    shape crosses are drawn pixel by pixel."""
    bw, bh = scene.width // 4, scene.height // 4
    grid = {}
    for star in scene.stars:
        reach = max(star[2] + 2, star[4]) + 1
        for by in range(int((star[1] - reach) // 4), int((star[1] + reach) // 4) + 1):
            for bx in range(int((star[0] - reach) // 4), int((star[0] + reach) // 4) + 1):
                grid.setdefault((bx, by), []).append(star)
    moon, crate = scene.moon.box, scene.crate
    flat_blocks, out, detailed = {}, bytearray(), 0
    for by in range(bh):
        y0 = by * 4
        for bx in range(bw):
            x0 = bx * 4
            stars = grid.get((bx, by))
            shaped = (stars is not None or crate.covers(x0, y0, x0 + 4, y0 + 4)
                      or (x0 + 4 >= moon[0] and x0 <= moon[2] and y0 + 4 >= moon[1] and y0 <= moon[3])
                      or abs(scene.hill_sd(x0 + 2.0, y0 + 2.0)) < 14)
            if shaped:
                pixels = [scene.pixel(x0 + i + 0.5, y0 + j + 0.5, stars or ()) for j in range(4) for i in range(4)]
                out += encode_block(pixels)
                detailed += 1
            else:
                c = scene.flat(x0 + 2.0, y0 + 2.0)
                key = (q7(c[0]), q7(c[1]), q7(c[2]))
                block = flat_blocks.get(key)
                if block is None:
                    block = flat_blocks[key] = pack_mode6(key, key, ZERO)
                out += block
    return bytes(out), detailed


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", default=OUT, help="where icon0.png, pic0.dds and pic1.dds go (app/sce_sys)")
    parser.add_argument("--preview", help="also write the backgrounds, decoded from the DDS, as PNGs here")
    args = parser.parse_args()

    icon = icon_scene()
    rows = []
    for y in range(icon.height):
        row = []
        for x in range(icon.width):
            c = icon.pixel(x + 0.5, y + 0.5)
            row += (byte(c[0]), byte(c[1]), byte(c[2]))
        rows.append(row)
    write_png(os.path.join(args.out, "icon0.png"), icon.width, icon.height, rows)
    print("icon0.png: 512x512")

    scene = background_scene()
    data, detailed = background_blocks(scene)
    assert len(data) == scene.width * scene.height
    dds = dds_header(scene.width, scene.height, len(data)) + data
    for name in ("pic0.dds", "pic1.dds"):
        with open(os.path.join(args.out, name), "wb") as f:
            f.write(dds)
    print(f"pic0.dds, pic1.dds: {scene.width}x{scene.height} BC7, {detailed} of {len(data) // 16} blocks drawn pixel by pixel")

    if args.preview:
        # Decode every block again and check it against the drawing, then write a quarter-size view.
        bw = scene.width // 4
        worst, rows, row = 0, [], []
        rng = random.Random(1)
        checks = set(rng.randrange(len(data) // 16) for _ in range(3000))
        for n in range(len(data) // 16):
            decoded = decode_block(data[n * 16:n * 16 + 16])
            if n in checks:
                bx, by = n % bw, n // bw
                for i, p in enumerate(decoded):
                    want = scene.pixel(bx * 4 + i % 4 + 0.5, by * 4 + i // 4 + 0.5)
                    worst = max(worst, max(abs(p[ch] - want[ch]) for ch in range(3)))
            row += (sum(p[0] for p in decoded) // 16, sum(p[1] for p in decoded) // 16, sum(p[2] for p in decoded) // 16)
            if len(row) == bw * 3:
                rows.append(row)
                row = []
        write_png(os.path.join(args.preview, "pic0-preview.png"), bw, len(rows), rows)
        print(f"decoded again: worst channel error in 3000 sampled blocks {worst:.1f} of 255; preview {bw}x{len(rows)}")


if __name__ == "__main__":
    sys.exit(main())
