#!/usr/bin/env python3
"""Generate crisp, 100% original pixel-art PWA icons for Liftlings.

Uses pure Python standard library (zlib + struct) with zero external dependencies
(Pillow is not preinstalled in this environment).

Outputs:
  - public/icons/icon-192.png          (192x192, RGBA, purpose: any)
  - public/icons/icon-512.png          (512x512, RGBA, purpose: any)
  - public/icons/icon-maskable-512.png (512x512, opaque full-bleed with safe-zone padding)
  - public/icons/apple-touch-icon.png  (180x180, opaque background for iOS)
"""

import os
import struct
import zlib

OUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons')

# Liftlings palette
INK = (21, 36, 51, 255)          # #152433
TEAL_DARK = (13, 68, 63, 255)    # #0d443f
TEAL = (19, 98, 91, 255)         # #13625b (theme_color)
TEAL_LIGHT = (34, 134, 122, 255) # #22867a
MEADOW = (104, 168, 77, 255)     # #68a84d (background_color)
MEADOW_LIGHT = (138, 200, 98, 255)
MEADOW_DARK = (70, 128, 56, 255)
SKY_TOP = (122, 204, 214, 255)
SKY_LOW = (173, 230, 210, 255)
CREAM = (255, 249, 228, 255)     # #fff9e4
GOLD_HI = (255, 243, 167, 255)   # #fff3a7
GOLD = (255, 210, 68, 255)       # #ffd244
GOLD_MID = (242, 178, 42, 255)   # #f2b22a
GOLD_SH = (204, 132, 24, 255)    # #cc8418
LEAF = (96, 196, 112, 255)
LEAF_HI = (164, 234, 134, 255)
LEAF_DK = (48, 124, 68, 255)
SHADOW_TURF = (52, 102, 48, 255)
TRANS = (0, 0, 0, 0)


def write_png(path, width, height, pixels):
    """Write an RGBA PNG using pure stdlib zlib + struct."""
    def chunk(ctype, data):
        c = ctype + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(pixels[y * stride:(y + 1) * stride])

    ihdr = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', ihdr)
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9))
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


class PixelCanvas:
    def __init__(self, w, h, bg=TRANS):
        self.w = w
        self.h = h
        self.grid = [[bg for _ in range(w)] for _ in range(h)]

    def px(self, x, y, color):
        x, y = int(x), int(y)
        if 0 <= x < self.w and 0 <= y < self.h:
            self.grid[y][x] = color

    def rect(self, x, y, w, h, color):
        for dy in range(h):
            for dx in range(w):
                self.px(x + dx, y + dy, color)

    def rounded_rect(self, x, y, w, h, r, color):
        for dy in range(h):
            for dx in range(w):
                if dx < r and dy < r and (r - 1 - dx) + (r - 1 - dy) >= r + 1:
                    continue
                if dx >= w - r and dy < r and (dx - (w - r)) + (r - 1 - dy) >= r + 1:
                    continue
                if dx < r and dy >= h - r and (r - 1 - dx) + (dy - (h - r)) >= r + 1:
                    continue
                if dx >= w - r and dy >= h - r and (dx - (w - r)) + (dy - (h - r)) >= r + 1:
                    continue
                self.px(x + dx, y + dy, color)

    def render_scaled(self, target_w, target_h, bg=TEAL):
        """Scale using crisp nearest-neighbor integer centering."""
        scale = min(target_w // self.w, target_h // self.h)
        if scale < 1:
            scale = 1
        draw_w = self.w * scale
        draw_h = self.h * scale
        off_x = (target_w - draw_w) // 2
        off_y = (target_h - draw_h) // 2

        buf = bytearray(target_w * target_h * 4)
        br, bgc, bb, ba = bg
        if ba > 0:
            for i in range(0, len(buf), 4):
                buf[i] = br
                buf[i + 1] = bgc
                buf[i + 2] = bb
                buf[i + 3] = ba

        for gy in range(self.h):
            for gx in range(self.w):
                r, g, b, a = self.grid[gy][gx]
                if a == 0:
                    continue
                for sy in range(scale):
                    py = off_y + gy * scale + sy
                    row_off = py * target_w * 4
                    for sx in range(scale):
                        px = off_x + gx * scale + sx
                        i = row_off + px * 4
                        buf[i] = r
                        buf[i + 1] = g
                        buf[i + 2] = b
                        buf[i + 3] = a
        return buf


def draw_dumbbell(c, ox, oy, compact=False):
    """Draw Liftlings golden dumbbell crest with meadow sprout leaves.

    Standard: 20x15 footprint (fits nicely in 32x32 and 36x36 icons).
    Compact:  16x12 footprint (strictly inside Android maskable safe zone).
    """
    if compact:
        # 16x12 crest centered at (ox, oy)
        mask = [
            (1, 5, 1, 4),   # L cap
            (2, 3, 3, 8),   # L plate
            (5, 5, 6, 4),   # bar
            (11, 3, 3, 8),  # R plate
            (14, 5, 1, 4),  # R cap
        ]
        # Leaf sprout above bar
        leaf_pts = [
            (7, 4, LEAF_DK), (8, 4, LEAF_DK),
            (6, 3, LEAF), (7, 3, LEAF_HI), (8, 3, LEAF_HI), (9, 3, LEAF),
            (5, 2, LEAF_DK), (6, 2, LEAF_HI), (9, 2, LEAF_HI), (10, 2, LEAF_DK),
        ]
        leaf_outline = [
            (4, 2), (5, 1), (6, 1), (7, 2), (8, 2), (9, 1), (10, 1), (11, 2),
            (5, 3), (10, 3),
        ]
        filled = set()
        for x, y, w, h in mask:
            for dy in range(h):
                for dx in range(w):
                    filled.add((x + dx, y + dy))
        # Ground shadow beneath plates
        for x in (2, 3, 4, 11, 12, 13):
            c.px(ox + x, oy + 12, SHADOW_TURF)
        # Ink outline
        for x, y in filled:
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if (nx, ny) not in filled:
                    c.px(ox + nx, oy + ny, INK)
        # Bar
        c.rect(ox + 5, oy + 5, 6, 4, GOLD)
        c.rect(ox + 5, oy + 5, 6, 1, GOLD_HI)
        c.rect(ox + 5, oy + 8, 6, 1, GOLD_SH)
        c.px(ox + 7, oy + 6, GOLD_MID)
        c.px(ox + 8, oy + 7, GOLD_SH)
        # Plates
        for px0 in (2, 11):
            c.rect(ox + px0, oy + 3, 3, 8, GOLD)
            c.rect(ox + px0, oy + 3, 3, 1, GOLD_HI)
            c.rect(ox + px0, oy + 3, 1, 6, GOLD_HI)
            c.rect(ox + px0 + 2, oy + 4, 1, 6, GOLD_MID)
            c.rect(ox + px0, oy + 10, 3, 1, GOLD_SH)
            c.px(ox + px0 + 1, oy + 4, CREAM)
        # Caps
        c.rect(ox + 1, oy + 5, 1, 4, GOLD_MID)
        c.px(ox + 1, oy + 5, GOLD_HI)
        c.px(ox + 1, oy + 8, GOLD_SH)
        c.rect(ox + 14, oy + 5, 1, 4, GOLD_SH)
        c.px(ox + 14, oy + 5, GOLD)
        # Leaf crown
        for lx, ly in leaf_outline:
            c.px(ox + lx, oy + ly, INK)
        for lx, ly, col in leaf_pts:
            c.px(ox + lx, oy + ly, col)
        return

    # Standard 20x15 crest
    mask = [
        (1, 6, 2, 5),   # L outer cap
        (3, 4, 3, 9),   # L inner plate
        (6, 6, 8, 5),   # center grip bar
        (14, 4, 3, 9),  # R inner plate
        (17, 6, 2, 5),  # R outer cap
    ]
    filled = set()
    for x, y, w, h in mask:
        for dy in range(h):
            for dx in range(w):
                filled.add((x + dx, y + dy))

    # Subtle ground turf shadow directly beneath plates
    for x in (3, 4, 5, 14, 15, 16):
        c.px(ox + x, oy + 14, SHADOW_TURF)
    for x in (2, 17):
        c.px(ox + x, oy + 13, SHADOW_TURF)

    # Ink outline
    for x, y in filled:
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if (nx, ny) not in filled:
                c.px(ox + nx, oy + ny, INK)

    # Center grip bar
    c.rect(ox + 6, oy + 6, 8, 5, GOLD)
    c.rect(ox + 6, oy + 6, 8, 1, GOLD_HI)
    c.rect(ox + 6, oy + 10, 8, 1, GOLD_SH)
    for gx in (8, 10, 12):
        c.px(ox + gx, oy + 7, GOLD_MID)
        c.px(ox + gx, oy + 8, GOLD_MID)
        c.px(ox + gx, oy + 9, GOLD_SH)

    # Inner plates
    for px0 in (3, 14):
        c.rect(ox + px0, oy + 4, 3, 9, GOLD)
        c.rect(ox + px0, oy + 4, 3, 1, GOLD_HI)
        c.rect(ox + px0, oy + 4, 1, 7, GOLD_HI)
        c.rect(ox + px0 + 2, oy + 6, 1, 7, GOLD_MID)
        c.rect(ox + px0, oy + 12, 3, 1, GOLD_SH)
        c.px(ox + px0 + 1, oy + 5, CREAM)

    # Outer caps
    c.rect(ox + 1, oy + 6, 2, 5, GOLD_MID)
    c.rect(ox + 1, oy + 6, 2, 1, GOLD_HI)
    c.rect(ox + 1, oy + 10, 2, 1, GOLD_SH)
    c.rect(ox + 1, oy + 6, 1, 4, GOLD)

    c.rect(ox + 17, oy + 6, 2, 5, GOLD_MID)
    c.rect(ox + 17, oy + 6, 2, 1, GOLD_HI)
    c.rect(ox + 17, oy + 10, 2, 1, GOLD_SH)
    c.rect(ox + 18, oy + 7, 1, 4, GOLD_SH)

    # Cute meadow leaf sprout crown centered above bar
    leaf_outline = [
        (6, 2), (7, 1), (8, 1), (9, 2), (10, 2), (11, 1), (12, 1), (13, 2),
        (7, 3), (12, 3), (8, 4), (11, 4),
    ]
    for lx, ly in leaf_outline:
        c.px(ox + lx, oy + ly, INK)
    for lx, ly, col in [
        (7, 2, LEAF_HI), (8, 2, LEAF_HI), (11, 2, LEAF_HI), (12, 2, LEAF_HI),
        (8, 3, LEAF), (9, 3, LEAF_HI), (10, 3, LEAF_HI), (11, 3, LEAF),
        (9, 4, LEAF_DK), (10, 4, LEAF_DK),
    ]:
        c.px(ox + lx, oy + ly, col)


def draw_sparkle(c, x, y):
    c.px(x, y, CREAM)
    c.px(x - 1, y, GOLD_HI)
    c.px(x + 1, y, GOLD_HI)
    c.px(x, y - 1, GOLD_HI)
    c.px(x, y + 1, GOLD_HI)


def build_badge_icon():
    """Crisp 32x32 rounded badge icon (scales 6x -> 192, 16x -> 512)."""
    c = PixelCanvas(32, 32, bg=TRANS)

    # Layered teal badge bezel
    c.rounded_rect(1, 1, 30, 30, 6, INK)
    c.rounded_rect(2, 2, 28, 28, 5, TEAL)
    c.rounded_rect(3, 3, 26, 26, 4, TEAL_LIGHT)
    c.rounded_rect(4, 4, 24, 24, 3, TEAL_DARK)

    # Inner sunlit meadow scene (22x22)
    ix, iy, iw, ih = 5, 5, 22, 22
    for dy in range(ih):
        for dx in range(iw):
            if dy < 7:
                col = SKY_TOP
            elif dy < 11:
                col = SKY_LOW
            elif dy < 15:
                col = MEADOW_LIGHT
            elif dy < 19:
                col = MEADOW
            else:
                col = MEADOW_DARK
            c.px(ix + dx, iy + dy, col)

    # Rolling meadow horizon bumps
    for gx in (6, 7, 13, 14, 15, 22, 23):
        c.px(gx, 15, MEADOW_LIGHT)
    for gx in (7, 12, 19, 24):
        c.px(gx, 22, MEADOW_LIGHT)
    # Soft clouds
    c.rect(7, 7, 3, 1, CREAM)
    c.rect(21, 8, 3, 1, CREAM)

    # Golden dumbbell crest centered with generous breathing room
    draw_dumbbell(c, ox=6, oy=9, compact=False)
    # Clean corner sparkles well clear of outline
    c.px(8, 9, GOLD_HI)
    c.px(23, 9, CREAM)
    return c


def build_maskable_icon():
    """512x512 maskable icon (32x32 grid scaled 16x).
    Entire crest sits strictly inside the central 60% safe circle (x: 8..23, y: 10..21).
    """
    c = PixelCanvas(32, 32, bg=TEAL)
    for y in range(32):
        for x in range(32):
            if y < 6:
                c.px(x, y, TEAL_DARK)
            elif y < 12:
                c.px(x, y, TEAL)
            elif y < 17:
                c.px(x, y, TEAL_LIGHT)
            elif y < 22:
                c.px(x, y, MEADOW)
            elif y < 27:
                c.px(x, y, MEADOW_DARK)
            else:
                c.px(x, y, TEAL_DARK)

    # Central medallion inside Android safe circle
    cx, cy = 15.5, 15.5
    for y in range(32):
        for x in range(32):
            d2 = (x - cx) ** 2 + (y - cy) ** 2
            if d2 <= 10.2 ** 2:
                c.px(x, y, TEAL_DARK)
            if d2 <= 9.2 ** 2:
                if y < 13:
                    c.px(x, y, SKY_TOP)
                elif y < 16:
                    c.px(x, y, SKY_LOW)
                elif y < 20:
                    c.px(x, y, MEADOW_LIGHT)
                else:
                    c.px(x, y, MEADOW)

    # Compact crest strictly inside safe zone
    draw_dumbbell(c, ox=8, oy=9, compact=True)
    # Tiny crisp sparkle in sky
    c.px(11, 10, CREAM)
    c.px(21, 10, GOLD_HI)
    return c


def build_apple_touch_icon():
    """180x180 opaque apple-touch-icon on a 36x36 grid scaled exactly 5x."""
    c = PixelCanvas(36, 36, bg=TEAL)
    for y in range(36):
        for x in range(36):
            if y < 3 or y >= 33 or x < 3 or x >= 33:
                c.px(x, y, TEAL)
            elif y == 3 or y == 32 or x == 3 or x == 32:
                c.px(x, y, TEAL_DARK)
            elif y < 13:
                c.px(x, y, SKY_TOP)
            elif y < 18:
                c.px(x, y, SKY_LOW)
            elif y < 23:
                c.px(x, y, MEADOW_LIGHT)
            elif y < 29:
                c.px(x, y, MEADOW)
            else:
                c.px(x, y, MEADOW_DARK)

    # Subtle bevel corner accents
    for cx, cy in [(2, 2), (33, 2), (2, 33), (33, 33)]:
        c.px(cx, cy, TEAL_LIGHT)

    c.rect(7, 8, 4, 1, CREAM)
    c.rect(24, 9, 4, 1, CREAM)
    for gx in (7, 13, 21, 27):
        c.px(gx, 17, MEADOW_LIGHT)
        c.px(gx, 29, MEADOW_LIGHT)

    draw_dumbbell(c, ox=8, oy=10, compact=False)
    draw_sparkle(c, 9, 10)
    c.px(26, 11, GOLD_HI)
    return c


def main():
    os.makedirs(OUT_DIR, exist_ok=True)

    std = build_badge_icon()
    write_png(os.path.join(OUT_DIR, 'icon-192.png'), 192, 192, std.render_scaled(192, 192, bg=TRANS))
    write_png(os.path.join(OUT_DIR, 'icon-512.png'), 512, 512, std.render_scaled(512, 512, bg=TRANS))

    maskable = build_maskable_icon()
    write_png(os.path.join(OUT_DIR, 'icon-maskable-512.png'), 512, 512, maskable.render_scaled(512, 512, bg=TEAL))

    apple = build_apple_touch_icon()
    write_png(os.path.join(OUT_DIR, 'apple-touch-icon.png'), 180, 180, apple.render_scaled(180, 180, bg=TEAL))

    print('Generated PWA icons in', OUT_DIR)
    for fname in sorted(os.listdir(OUT_DIR)):
        p = os.path.join(OUT_DIR, fname)
        print(f'  {fname}: {os.path.getsize(p)} bytes')


if __name__ == '__main__':
    main()
