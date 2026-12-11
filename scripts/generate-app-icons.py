#!/usr/bin/env python3
"""
Generate crisp pixel-art Furry Cabin app icons for 《东东的小屋》 (PWA & Android APK).

Outputs into client/public/icons/:
  - icon-192.png          (192x192)
  - icon-512.png          (512x512)
  - icon-1024.png         (1024x1024)
  - apple-touch-icon.png  (180x180)

Uses Pillow (PIL) if available, with a 100% pure Python stdlib (zlib + struct) PNG fallback.
"""

from __future__ import annotations

import os
import struct
import zlib
from pathlib import Path

try:
    from PIL import Image  # type: ignore
    HAS_PIL = True
except Exception:
    HAS_PIL = False


GRID_SIZE = 32

# Palette (R, G, B, A)
PALETTE: dict[str, tuple[int, int, int, int]] = {
    "bg_top":     (11, 14, 24, 255),    # #0b0e18 deep indigo night
    "bg_mid":     (20, 27, 51, 255),    # #141b33 starry twilight
    "bg_low":     (30, 41, 74, 255),    # #1e294a horizon glow
    "border_out": (24, 17, 13, 255),    # #18110d dark pixel outline
    "border_gld": (245, 158, 11, 255),  # #f59e0b warm amber border
    "border_hi":  (253, 224, 71, 255),  # #fde047 bright corner highlight
    "border_sh":  (180, 83, 9, 255),    # #b45309 deep amber border shade
    "star_gold":  (254, 240, 138, 255), # #fef08a twinkling star
    "star_blue":  (186, 230, 253, 255), # #bae6fd pale cyan star
    "moon":       (253, 230, 138, 255), # #fde68a crescent moon
    "smoke":      (148, 163, 184, 255), # #94a3b8 chimney smoke
    "smoke_hi":   (203, 213, 225, 255), # #cbd5e1 light smoke
    # Fox peeking over cabin roof
    "fox_out":    (61, 30, 12, 255),    # #3d1e0c espresso outline
    "fox_org":    (249, 115, 22, 255),  # #f97316 vibrant fox orange
    "fox_hi":     (251, 146, 60, 255),  # #fb923c warm highlight orange
    "fox_ear_in": (253, 230, 138, 255), # #fde68a cream inner ear
    "fox_cream":  (255, 247, 237, 255), # #fff7ed fox cheek / muzzle
    "fox_blush":  (253, 164, 175, 255), # #fda4af rosy blush
    "fox_eye":    (28, 25, 23, 255),    # #1c1917 dark eye / nose
    "white":      (255, 255, 255, 255), # #ffffff eye sparkle
    # Wooden cabin
    "chimney":    (120, 53, 15, 255),   # #78350f brick chimney
    "chim_hi":    (154, 74, 30, 255),   # #9a4a1e brick highlight
    "roof_out":   (56, 25, 10, 255),    # #38190a dark roof outline
    "roof_dark":  (124, 45, 18, 255),   # #7c2d12 deep terracotta shingle
    "roof_main":  (168, 68, 28, 255),   # #a8441c warm cabin roof
    "roof_hi":    (217, 119, 6, 255),   # #d97706 roof ridge highlight
    "wall_dark":  (88, 49, 27, 255),    # #58311b log shadow
    "wall_main":  (132, 78, 44, 255),   # #844e2c warm timber log
    "wall_hi":    (166, 104, 62, 255),  # #a6683e sunlit timber
    "win_frame":  (69, 26, 3, 255),     # #451a03 window wood frame
    "win_glow":   (250, 204, 21, 255),  # #facc15 warm amber light
    "win_core":   (254, 249, 195, 255), # #fef9c3 bright cozy lamp core
    "door_dark":  (66, 32, 14, 255),    # #42200e cabin door
    "door_main":  (102, 51, 24, 255),   # #663318 cabin door plank
    "knob":       (251, 191, 36, 255),  # #fbbf24 brass doorknob
    # Ground / lawn
    "grass_hi":   (52, 128, 86, 255),   # #348056 lush pixel grass
    "grass_mid":  (34, 92, 62, 255),    # #225c3e evening pine grass
    "grass_dark": (20, 56, 40, 255),    # #143828 deep night turf
    "path":       (180, 142, 98, 255),  # #b48e62 stone stepping path
    "path_glow":  (228, 194, 122, 255), # #e4c27a warm window spill on ground
}


def build_pixel_grid() -> list[list[tuple[int, int, int, int]]]:
    g = [[PALETTE["bg_top"] for _ in range(GRID_SIZE)] for _ in range(GRID_SIZE)]

    def px(x: int, y: int, color_key: str) -> None:
        if 0 <= x < GRID_SIZE and 0 <= y < GRID_SIZE:
            g[y][x] = PALETTE[color_key]

    def rect(x0: int, y0: int, w: int, h: int, color_key: str) -> None:
        for yy in range(y0, y0 + h):
            for xx in range(x0, x0 + w):
                px(xx, yy, color_key)

    # 1. Night sky gradient
    for y in range(GRID_SIZE):
        if y < 10:
            c = "bg_top"
        elif y < 19:
            c = "bg_mid"
        else:
            c = "bg_low"
        for x in range(GRID_SIZE):
            px(x, y, c)

    # 2. Crescent moon (top-left) & twinkling stars
    moon_pixels = [
        (5, 4), (6, 4),
        (4, 5), (5, 5),
        (4, 6), (5, 6),
        (5, 7), (6, 7),
    ]
    for x, y in moon_pixels:
        px(x, y, "moon")

    for x, y, c in [
        (8, 3, "star_gold"),
        (26, 4, "star_gold"),
        (27, 3, "star_blue"),
        (27, 5, "star_blue"),
        (28, 4, "star_blue"),
        (25, 4, "star_blue"),
        (27, 9, "star_gold"),
        (5, 11, "star_blue"),
        (8, 8, "star_blue"),
        (22, 3, "star_gold"),
    ]:
        px(x, y, c)

    # 3. Ground lawn at bottom (y=25..29)
    rect(2, 25, 28, 2, "grass_hi")
    rect(2, 27, 28, 2, "grass_mid")
    rect(2, 29, 28, 1, "grass_dark")
    # Cozy warm light spill on grass under window & stepping stones
    rect(19, 25, 5, 1, "path_glow")
    rect(10, 26, 4, 1, "path")
    rect(11, 27, 4, 1, "path")
    rect(12, 28, 4, 1, "path_glow")

    # 4. Chimney (right roof slope) + smoke puffs
    rect(22, 10, 3, 5, "roof_out")
    rect(22, 11, 2, 4, "chimney")
    px(22, 11, "chim_hi")
    px(23, 12, "chim_hi")
    # Smoke puffs drifting up-right (cleanly separated from star)
    px(23, 9, "smoke")
    px(24, 8, "smoke_hi")
    px(24, 7, "smoke")
    px(25, 7, "smoke_hi")

    # 5. Cute orange fox ears & head peeking above the cabin roof peak!
    # Left ear (centered around x=11..14, y=4..9)
    for x, y in [
        (10, 5), (11, 4), (12, 4), (13, 5), (14, 6),
        (10, 6), (10, 7), (10, 8),
    ]:
        px(x, y, "fox_out")
    for x, y in [
        (11, 5), (12, 5),
        (11, 6), (12, 6), (13, 6),
        (11, 7), (12, 7), (13, 7),
        (11, 8), (12, 8), (13, 8),
    ]:
        px(x, y, "fox_org")
    px(12, 6, "fox_ear_in")
    px(12, 7, "fox_ear_in")

    # Right ear (mirrored around x=17..21, y=4..9)
    for x, y in [
        (17, 6), (18, 5), (19, 4), (20, 4), (21, 5),
        (21, 6), (21, 7), (21, 8),
    ]:
        px(x, y, "fox_out")
    for x, y in [
        (19, 5), (20, 5),
        (18, 6), (19, 6), (20, 6),
        (18, 7), (19, 7), (20, 7),
        (18, 8), (19, 8), (20, 8),
    ]:
        px(x, y, "fox_org")
    px(19, 6, "fox_ear_in")
    px(19, 7, "fox_ear_in")

    # Fox forehead & peeking face (x=11..20, y=7..12)
    rect(13, 6, 6, 1, "fox_out")
    rect(11, 7, 10, 5, "fox_org")
    rect(14, 7, 4, 1, "fox_hi")
    px(10, 9, "fox_out")
    px(21, 9, "fox_out")
    px(10, 10, "fox_out")
    px(21, 10, "fox_out")
    # Cream cheeks peeking just above roof
    rect(11, 10, 3, 2, "fox_cream")
    rect(18, 10, 3, 2, "fox_cream")
    rect(14, 11, 4, 1, "fox_cream")
    # Rosy blush
    px(12, 11, "fox_blush")
    px(19, 11, "fox_blush")
    # Cute dark eyes with sparkle
    px(13, 9, "fox_eye")
    px(13, 10, "fox_eye")
    px(13, 9, "white")
    px(14, 9, "fox_eye")
    px(14, 10, "fox_eye")
    px(17, 9, "fox_eye")
    px(17, 10, "fox_eye")
    px(18, 9, "white")
    px(18, 10, "fox_eye")
    # Cute little nose
    px(15, 11, "fox_eye")
    px(16, 11, "fox_eye")

    # 6. Warm wooden cabin pitched roof (y=12..17)
    roof_rows = [
        (12, 13, 18),
        (13, 11, 20),
        (14, 9, 22),
        (15, 7, 24),
        (16, 5, 26),
        (17, 4, 27),
    ]
    for y, x0, x1 in roof_rows:
        for x in range(x0, x1 + 1):
            if x == x0 or x == x1 or y == 17:
                px(x, y, "roof_out")
            elif y == 12:
                px(x, y, "roof_hi")
            elif (x + y) % 3 == 0:
                px(x, y, "roof_dark")
            else:
                px(x, y, "roof_main")
    # Bright golden ridge trim along top edge of roof
    for x in range(13, 19):
        px(x, 12, "roof_hi")
    px(11, 13, "roof_hi")
    px(20, 13, "roof_hi")
    px(9, 14, "roof_hi")
    px(22, 14, "roof_hi")

    # 7. Cabin timber walls (x=7..24, y=18..25)
    rect(7, 18, 18, 8, "wall_main")
    # Dark vertical timber outlines
    rect(7, 18, 1, 8, "roof_out")
    rect(24, 18, 1, 8, "roof_out")
    rect(7, 25, 18, 1, "roof_out")
    # Horizontal log groove shading
    for y in (19, 21, 23):
        rect(8, y, 16, 1, "wall_dark")
    for y in (18, 20, 22, 24):
        rect(8, y, 16, 1, "wall_main")
    # Highlighted timber corners
    for y in (18, 20, 22, 24):
        px(8, y, "wall_hi")
        px(23, y, "wall_hi")

    # 8. Cozy cabin wooden door (left side, x=10..13, y=20..24)
    rect(9, 19, 6, 6, "roof_out")
    rect(10, 20, 4, 5, "door_main")
    rect(11, 20, 1, 5, "door_dark")
    px(13, 22, "knob")

    # 9. Golden glowing cabin window (right side, symmetric 7x5 frame at x=16..22, y=19..23)
    rect(16, 18, 7, 7, "wall_hi")
    rect(16, 19, 7, 5, "win_frame")
    rect(17, 20, 2, 1, "win_core")
    rect(20, 20, 2, 1, "win_glow")
    rect(17, 22, 2, 1, "win_glow")
    rect(20, 22, 2, 1, "win_core")
    # Sill highlight
    rect(16, 24, 7, 1, "knob")

    # 10. Rounded pixel border frame (outer margin keeps #0b0e18 full-bleed for adaptive icons)
    # Border sits at x/y = 1 and 30 with rounded corners at (2,2), (29,2), (2,29), (29,29)
    # Clean outer ring to bg_top first
    for i in range(GRID_SIZE):
        px(i, 0, "bg_top")
        px(i, GRID_SIZE - 1, "bg_top")
        px(0, i, "bg_top")
        px(GRID_SIZE - 1, i, "bg_top")

    # Golden rounded pixel border
    for x in range(3, GRID_SIZE - 3):
        px(x, 1, "border_gld")
        px(x, GRID_SIZE - 2, "border_sh")
    for y in range(3, GRID_SIZE - 3):
        px(1, y, "border_gld")
        px(GRID_SIZE - 2, y, "border_sh")

    # Rounded corner pixels
    for x, y, c in [
        (2, 2, "border_hi"),
        (GRID_SIZE - 3, 2, "border_hi"),
        (2, GRID_SIZE - 3, "border_gld"),
        (GRID_SIZE - 3, GRID_SIZE - 3, "border_sh"),
    ]:
        px(x, y, c)

    # Clear the 4 tiny outer corner notches to bg_top so the rounded frame is super clean
    for x, y in [
        (1, 1), (2, 1), (1, 2),
        (GRID_SIZE - 2, 1), (GRID_SIZE - 3, 1), (GRID_SIZE - 2, 2),
        (1, GRID_SIZE - 2), (2, GRID_SIZE - 2), (1, GRID_SIZE - 3),
        (GRID_SIZE - 2, GRID_SIZE - 2), (GRID_SIZE - 3, GRID_SIZE - 2), (GRID_SIZE - 2, GRID_SIZE - 3),
    ]:
        px(x, y, "bg_top")

    return g


def write_png_stdlib(path: Path, width: int, height: int, rgba_rows: list[bytes]) -> None:
    """Write a valid RGBA PNG using pure Python stdlib (zlib + struct)."""
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = b"".join(b"\x00" + row for row in rgba_rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, level=9))
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png_bytes)


def save_scaled_icon(grid: list[list[tuple[int, int, int, int]]], out_path: Path, size: int) -> None:
    if HAS_PIL:
        base = Image.new("RGBA", (GRID_SIZE, GRID_SIZE))
        flat = [pixel for row in grid for pixel in row]
        base.putdata(flat)
        scaled = base.resize((size, size), resample=Image.Resampling.NEAREST)
        scaled.save(out_path, format="PNG", optimize=True)
        return

    # Pure Python nearest-neighbor upscale
    rgba_rows: list[bytes] = []
    for y in range(size):
        sy = (y * GRID_SIZE) // size
        src_row = grid[sy]
        buf = bytearray(size * 4)
        for x in range(size):
            sx = (x * GRID_SIZE) // size
            r, g, b, a = src_row[sx]
            idx = x * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = a
        rgba_rows.append(bytes(buf))
    write_png_stdlib(out_path, size, size, rgba_rows)


def main() -> None:
    root_dir = Path(__file__).resolve().parent.parent
    icons_dir = root_dir / "client" / "public" / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)

    grid = build_pixel_grid()
    targets = [
        ("icon-192.png", 192),
        ("icon-512.png", 512),
        ("icon-1024.png", 1024),
        ("apple-touch-icon.png", 180),
    ]

    backend = "Pillow" if HAS_PIL else "stdlib(zlib+struct)"
    print(f"[generate-app-icons] Generating pixel-art Furry Cabin icons using {backend}...")
    for filename, size in targets:
        out_path = icons_dir / filename
        save_scaled_icon(grid, out_path, size)
        file_kb = os.path.getsize(out_path) / 1024
        print(f"  - {out_path.relative_to(root_dir)} ({size}x{size}, {file_kb:.1f} KB)")
    print("[generate-app-icons] Done!")


if __name__ == "__main__":
    main()
