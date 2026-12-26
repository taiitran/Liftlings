#!/usr/bin/env python3
"""Generate crisp original pixel-art PNG sprites for the 6 Region 1 wild Liftling
families (base + evolved = 12 sprites) into public/wild/<speciesId>.png.

Uses pure Python standard library (zlib + struct) with zero external deps.
Keeps starter sprites public/00.png..22.png untouched.
"""

import os
import struct
import zlib

GRID = 24
SCALE = 8
CANVAS = GRID * SCALE  # 192x192 crisp nearest-neighbor RGBA PNG
OUTLINE = (23, 39, 56, 255)  # #172738 matching Liftlings UI ink
TRANS = (0, 0, 0, 0)


def hex_rgba(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def write_png(path, width, height, pixels):
    """pixels: flat list/bytearray of RGBA bytes length width*height*4."""
    def chunk(ctype, data):
        c = ctype + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)  # filter type 0
        raw.extend(pixels[y * stride:(y + 1) * stride])

    ihdr = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', ihdr)
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9))
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


class Canvas:
    def __init__(self, size=GRID):
        self.size = size
        self.grid = [[TRANS for _ in range(size)] for _ in range(size)]

    def px(self, x, y, color):
        x, y = int(x), int(y)
        if 0 <= x < self.size and 0 <= y < self.size:
            self.grid[y][x] = hex_rgba(color) if isinstance(color, str) else color

    def rect(self, x, y, w, h, color):
        for dy in range(h):
            for dx in range(w):
                self.px(x + dx, y + dy, color)

    def ellipse(self, cx, cy, rx, ry, color):
        for y in range(self.size):
            for x in range(self.size):
                dx = (x - cx) / rx if rx else 0
                dy = (y - cy) / ry if ry else 0
                if dx * dx + dy * dy <= 1.0:
                    self.px(x, y, color)

    def eye(self, x, y, shine='#ffffff'):
        self.px(x, y, '#172738')
        self.px(x, y + 1, '#172738')
        self.px(x, y, shine)

    def outline(self, color=OUTLINE):
        pts = []
        for y in range(self.size):
            for x in range(self.size):
                if self.grid[y][x][3] == 0:
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                        if 0 <= nx < self.size and 0 <= ny < self.size and self.grid[ny][nx][3] > 0:
                            pts.append((x, y))
                            break
        for x, y in pts:
            self.grid[y][x] = color

    def to_png(self, path, scale=SCALE):
        w = self.size * scale
        h = self.size * scale
        buf = bytearray(w * h * 4)
        for gy in range(self.size):
            for gx in range(self.size):
                r, g, b, a = self.grid[gy][gx]
                if a == 0:
                    continue
                for sy in range(scale):
                    row_off = ((gy * scale + sy) * w + gx * scale) * 4
                    for sx in range(scale):
                        i = row_off + sx * 4
                        buf[i] = r
                        buf[i + 1] = g
                        buf[i + 2] = b
                        buf[i + 3] = a
        write_png(path, w, h, buf)


# === 1. Dewkit & Dewmellow (Water — lily-pad dew otter/spirit) ===
def make_dewkit():
    c = Canvas()
    # Body
    c.ellipse(11.5, 14.5, 6.2, 5.2, '#3ea8ec')
    c.ellipse(11.5, 16.2, 4.5, 3.0, '#c8f0ff')  # belly
    c.ellipse(9.5, 11.5, 2.5, 1.5, '#79d0ff')   # highlight
    # Little ears
    c.ellipse(7.0, 9.5, 1.8, 1.8, '#287fc0')
    c.ellipse(16.0, 9.5, 1.8, 1.8, '#287fc0')
    # Droplet crest
    c.rect(11, 6, 2, 3, '#7ce0ff')
    c.px(11, 5, '#c8f4ff')
    # Tail swirl
    c.rect(17, 16, 3, 2, '#287fc0')
    c.px(19, 14, '#79d0ff')
    c.px(19, 15, '#3ea8ec')
    # Feet
    c.rect(7, 19, 3, 2, '#1f649c')
    c.rect(14, 19, 3, 2, '#1f649c')
    # Face
    c.eye(9, 13)
    c.eye(14, 13)
    c.px(8, 15, '#ff9fb2')
    c.px(15, 15, '#ff9fb2')
    c.px(11, 15, '#172738')
    c.px(12, 15, '#172738')
    c.outline()
    return c


def make_dewmellow():
    c = Canvas()
    # Flowing lily cape
    c.ellipse(11.5, 15.5, 7.6, 5.5, '#2b8f5e')
    c.ellipse(11.5, 16.8, 6.2, 3.6, '#4db876')
    # Body
    c.ellipse(11.5, 13.5, 5.8, 5.4, '#3ea8ec')
    c.ellipse(11.5, 15.2, 4.2, 3.1, '#d9f6ff')
    c.ellipse(9.5, 10.5, 2.5, 1.6, '#8ee0ff')
    # Lotus crown
    c.rect(8, 6, 2, 3, '#ff99bd')
    c.rect(14, 6, 2, 3, '#ff99bd')
    c.rect(10, 4, 4, 4, '#ffc4da')
    c.rect(11, 5, 2, 2, '#ffe885')
    # Ears
    c.ellipse(6.0, 9.8, 2.0, 1.8, '#287fc0')
    c.ellipse(17.0, 9.8, 2.0, 1.8, '#287fc0')
    # Floating pearl orbs
    c.rect(3, 13, 2, 2, '#b8f2ff')
    c.rect(19, 12, 2, 2, '#b8f2ff')
    # Feet
    c.rect(7, 19, 3, 2, '#1f649c')
    c.rect(14, 19, 3, 2, '#1f649c')
    # Face
    c.eye(9, 12)
    c.eye(14, 12)
    c.px(8, 14, '#ff9fb2')
    c.px(15, 14, '#ff9fb2')
    c.rect(11, 14, 2, 1, '#172738')
    c.outline()
    return c


# === 2. Thornip & Bramblet (Leaf — spiky berry sprout hedgehog) ===
def make_thornip():
    c = Canvas()
    # Spiky back mane
    for sx, sy in ((6, 9), (9, 7), (12, 6), (15, 7), (17, 9), (18, 12)):
        c.rect(sx, sy, 2, 2, '#2d7a42')
    c.ellipse(12.2, 12.8, 6.2, 5.2, '#3d9c52')
    # Berries
    c.px(9, 9, '#ff6d8d')
    c.px(15, 9, '#ff6d8d')
    c.px(12, 7, '#ffcf5c')
    # Cream face & body
    c.ellipse(10.5, 15.2, 5.2, 4.2, '#c8e89e')
    c.ellipse(9.5, 14.5, 3.8, 2.8, '#e8f7cc')
    # Feet
    c.rect(7, 19, 3, 2, '#5e3c24')
    c.rect(13, 19, 3, 2, '#5e3c24')
    # Face
    c.eye(8, 14)
    c.eye(12, 14)
    c.px(10, 16, '#8c3b28')
    c.px(7, 16, '#ff9fb2')
    c.outline()
    return c


def make_bramblet():
    c = Canvas()
    # Towering briar crest
    for sx, sy in ((5, 8), (7, 5), (11, 4), (15, 5), (18, 8), (19, 12), (4, 12)):
        c.rect(sx, sy, 2, 3, '#225e34')
    c.ellipse(11.8, 12.5, 7.2, 5.8, '#348a49')
    # Blossoms
    c.rect(7, 7, 2, 2, '#ff7ba0')
    c.px(8, 7, '#ffe885')
    c.rect(15, 7, 2, 2, '#ff7ba0')
    c.px(15, 7, '#ffe885')
    c.rect(11, 5, 2, 2, '#ffcf5c')
    # Body armor
    c.ellipse(11.5, 15.5, 5.8, 4.4, '#88c964')
    c.ellipse(11.5, 15.8, 4.0, 2.8, '#e5f5c4')
    # Vine horns
    c.rect(6, 10, 1, 3, '#c8f09c')
    c.rect(17, 10, 1, 3, '#c8f09c')
    # Sturdy paws
    c.rect(6, 19, 4, 2, '#52341f')
    c.rect(14, 19, 4, 2, '#52341f')
    # Face
    c.eye(9, 14)
    c.eye(14, 14)
    c.rect(11, 16, 2, 1, '#5e3c24')
    c.outline()
    return c


# === 3. Baskit & Sunscutt (Fire — sunny gecko/skink with flame frill) ===
def make_baskit():
    c = Canvas()
    # Flame tail
    c.rect(16, 15, 3, 2, '#e85b2c')
    c.rect(18, 12, 2, 4, '#ff8f32')
    c.rect(19, 10, 2, 2, '#ffe066')
    # Sun frill
    c.rect(6, 8, 2, 3, '#ff9c33')
    c.rect(14, 8, 2, 3, '#ff9c33')
    c.rect(9, 6, 4, 3, '#ffd248')
    # Body
    c.ellipse(11.0, 14.5, 5.2, 5.0, '#ff6d32')
    c.ellipse(11.0, 15.8, 3.4, 2.8, '#ffe69e')
    c.ellipse(9.5, 11.2, 2.0, 1.4, '#ffaa66')
    # Feet
    c.rect(7, 19, 3, 2, '#b83c18')
    c.rect(12, 19, 3, 2, '#b83c18')
    # Face
    c.eye(9, 13)
    c.eye(13, 13)
    c.px(8, 15, '#ff4d6d')
    c.px(14, 15, '#ff4d6d')
    c.px(11, 15, '#7a1f10')
    c.outline()
    return c


def make_sunscutt():
    c = Canvas()
    # Radiant sun-mane rays
    for rx, ry in ((11, 3), (6, 5), (16, 5), (4, 10), (18, 10)):
        c.rect(rx, ry, 2, 3, '#ffd848')
    c.ellipse(11.5, 10.5, 6.4, 4.4, '#ff7d2e')
    # Big flame tail
    c.rect(16, 15, 4, 3, '#e84f24')
    c.rect(18, 11, 3, 5, '#ff9c2e')
    c.rect(19, 9, 2, 3, '#fff08a')
    # Body
    c.ellipse(11.2, 14.8, 5.8, 5.2, '#f05929')
    c.ellipse(11.2, 16.0, 3.8, 3.0, '#ffebb0')
    c.ellipse(9.5, 11.0, 2.4, 1.4, '#ffb56b')
    # Wings / fins
    c.rect(3, 13, 3, 4, '#ffae38')
    # Claws
    c.rect(6, 19, 4, 2, '#992b14')
    c.rect(13, 19, 4, 2, '#992b14')
    # Face
    c.eye(9, 13)
    c.eye(14, 13)
    c.rect(11, 15, 2, 1, '#5e1a0d')
    c.outline()
    return c


# === 4. Plumbit & Pebblord (Stone — stout mossy cairn golem) ===
def make_plumbit():
    c = Canvas()
    # Sprout on top stone
    c.rect(11, 5, 2, 3, '#4fa856')
    c.rect(9, 5, 2, 1, '#7ad66d')
    c.rect(13, 4, 2, 2, '#7ad66d')
    # Stacked pebble body
    c.ellipse(11.5, 10.8, 4.5, 3.4, '#b5aba0')
    c.ellipse(11.5, 15.8, 6.2, 4.5, '#8f8476')
    c.ellipse(9.5, 9.8, 2.2, 1.2, '#dcd4c8')
    c.ellipse(9.5, 14.2, 2.8, 1.4, '#b5aba0')
    # Moss patches
    c.rect(7, 13, 3, 2, '#64b856')
    c.rect(14, 15, 3, 2, '#64b856')
    # Tiny arms
    c.rect(4, 15, 2, 3, '#8f8476')
    c.rect(17, 15, 2, 3, '#8f8476')
    # Feet
    c.rect(7, 19, 3, 2, '#5e554c')
    c.rect(13, 19, 3, 2, '#5e554c')
    # Friendly glowing eyes
    c.eye(9, 11, '#fff8c4')
    c.eye(14, 11, '#fff8c4')
    c.outline()
    return c


def make_pebblord():
    c = Canvas()
    # Golden orchard horns & crown fruit
    c.rect(5, 5, 2, 4, '#c78c38')
    c.rect(17, 5, 2, 4, '#c78c38')
    c.rect(10, 4, 4, 3, '#ff7d6b')
    c.px(11, 3, '#64b856')
    # Broad monolith shoulders
    c.rect(4, 11, 16, 8, '#7a7066')
    c.ellipse(11.5, 10.5, 5.8, 4.0, '#b0a599')
    c.ellipse(11.5, 15.5, 7.2, 4.8, '#8d8275')
    c.ellipse(9.5, 9.2, 2.8, 1.5, '#ded7cc')
    # Mossy shoulder pads
    c.rect(4, 10, 4, 3, '#58ad4c')
    c.rect(16, 10, 4, 3, '#58ad4c')
    # Glowing core rune
    c.rect(10, 15, 4, 3, '#ffdf66')
    c.rect(11, 16, 2, 1, '#fff9d6')
    # Heavy feet
    c.rect(6, 19, 4, 2, '#4f4840')
    c.rect(14, 19, 4, 2, '#4f4840')
    # Face
    c.eye(9, 11, '#ffe885')
    c.eye(14, 11, '#ffe885')
    c.outline()
    return c


# === 5. Breezow & Galewing (Gale — fluffy cloud owl / sky falcon) ===
def make_breezow():
    c = Canvas()
    # Ear tufts
    c.rect(6, 7, 2, 3, '#44b5b0')
    c.rect(16, 7, 2, 3, '#44b5b0')
    # Round cloud body
    c.ellipse(11.5, 13.8, 6.2, 5.4, '#5dc7bf')
    c.ellipse(11.5, 15.5, 4.2, 3.4, '#e6fbf8')
    c.ellipse(9.8, 10.8, 2.6, 1.5, '#9ce8e2')
    # Little wings
    c.ellipse(5.2, 14.5, 1.8, 3.0, '#369994')
    c.ellipse(17.8, 14.5, 1.8, 3.0, '#369994')
    # Beak & feet
    c.rect(11, 14, 2, 2, '#ffbe3d')
    c.rect(8, 19, 2, 2, '#e8952e')
    c.rect(14, 19, 2, 2, '#e8952e')
    # Big owl eyes
    c.rect(8, 11, 2, 2, '#172738')
    c.px(8, 11, '#ffffff')
    c.rect(14, 11, 2, 2, '#172738')
    c.px(14, 11, '#ffffff')
    c.outline()
    return c


def make_galewing():
    c = Canvas()
    # Sweeping wings
    c.ellipse(4.8, 12.5, 3.6, 2.8, '#2d8f8b')
    c.ellipse(18.5, 12.5, 3.6, 2.8, '#2d8f8b')
    c.rect(2, 10, 4, 2, '#9ce8e2')
    c.rect(17, 10, 4, 2, '#9ce8e2')
    # Head plumes
    c.rect(6, 5, 2, 4, '#2d8f8b')
    c.rect(16, 5, 2, 4, '#2d8f8b')
    c.rect(10, 5, 4, 2, '#ffdf66')
    # Sleek body
    c.ellipse(11.5, 13.5, 5.2, 5.6, '#50bfb7')
    c.ellipse(11.5, 15.2, 3.5, 3.4, '#ecfffc')
    # Sky scarf fluttering right
    c.rect(7, 15, 10, 2, '#ffffff')
    c.rect(16, 16, 5, 2, '#ffcf48')
    c.rect(18, 18, 4, 1, '#fff3b0')
    # Beak & talons
    c.rect(11, 12, 2, 2, '#ffbe3d')
    c.rect(8, 19, 3, 2, '#d98426')
    c.rect(13, 19, 3, 2, '#d98426')
    # Eyes
    c.eye(9, 10)
    c.eye(14, 10)
    c.outline()
    return c


# === 6. Lumashell & Lumaspire (Glow — lantern tidepool snail/turtle) ===
def make_lumashell():
    c = Canvas()
    # Glowing lantern shell
    c.ellipse(13.2, 12.5, 5.5, 5.2, '#8b5cd6')
    c.ellipse(13.5, 12.0, 3.5, 3.4, '#c7a4ff')
    c.rect(12, 10, 3, 3, '#fff39c')
    c.px(13, 11, '#ffffff')
    # Soft head & body
    c.ellipse(8.2, 16.5, 4.8, 3.0, '#ffe8b8')
    c.ellipse(7.5, 13.5, 3.2, 3.2, '#ffd9f0')
    # Antennae stars
    c.rect(6, 9, 1, 2, '#8b5cd6')
    c.px(6, 8, '#fff39c')
    c.rect(9, 9, 1, 2, '#8b5cd6')
    c.px(9, 8, '#fff39c')
    # Base
    c.rect(6, 19, 11, 2, '#d4b88e')
    # Eyes
    c.eye(6, 13)
    c.eye(9, 13)
    c.px(5, 15, '#ff85b3')
    c.outline()
    return c


def make_lumaspire():
    c = Canvas()
    # Beacon spire on shell
    c.rect(10, 3, 4, 5, '#6c42b3')
    c.rect(11, 2, 2, 2, '#fff5a6')
    c.rect(11, 4, 2, 3, '#ffe470')
    # Big radiant shell dome
    c.ellipse(12.2, 12.2, 6.8, 5.2, '#7c4fc7')
    c.ellipse(12.2, 12.0, 4.8, 3.4, '#b88cff')
    c.rect(10, 10, 4, 3, '#fff099')
    # Floating tiny stars
    c.px(4, 6, '#fff3a8')
    c.px(19, 5, '#fff3a8')
    c.px(19, 10, '#c7a4ff')
    # Regal head & shell rim
    c.rect(5, 16, 14, 2, '#ffd859')
    c.ellipse(7.5, 15.8, 3.8, 3.4, '#ffd4ef')
    # Sturdy glowing legs
    c.rect(5, 18, 4, 3, '#5f3a9e')
    c.rect(14, 18, 4, 3, '#5f3a9e')
    # Eyes
    c.eye(6, 15, '#fff8c4')
    c.eye(9, 15, '#fff8c4')
    c.outline()
    return c


BUILDERS = {
    'dewkit': make_dewkit,
    'dewmellow': make_dewmellow,
    'thornip': make_thornip,
    'bramblet': make_bramblet,
    'baskit': make_baskit,
    'sunscutt': make_sunscutt,
    'plumbit': make_plumbit,
    'pebblord': make_pebblord,
    'breezow': make_breezow,
    'galewing': make_galewing,
    'lumashell': make_lumashell,
    'lumaspire': make_lumaspire,
}


def main():
    out_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'public', 'wild')
    os.makedirs(out_dir, exist_ok=True)
    for species_id, fn in BUILDERS.items():
        canvas = fn()
        out_path = os.path.join(out_dir, f'{species_id}.png')
        canvas.to_png(out_path)
        print(f'wrote {out_path} ({os.path.getsize(out_path)} bytes)')


if __name__ == '__main__':
    main()
