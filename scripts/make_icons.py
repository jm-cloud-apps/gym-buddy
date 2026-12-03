"""Draw the app icons (a tilted dumbbell) as PNGs. Standard library only.

    python3 scripts/make_icons.py

Writes icons/icon-180.png (iPhone home screen), icon-192.png and icon-512.png.
The dumbbell stays inside the central 80% so a round "maskable" crop keeps it.
"""

import math
import os
import struct
import zlib

BG = (0xFF, 0x8A, 0x3D)   # --accent
FG = (0x0B, 0x0D, 0x10)   # --bg
ANGLE = math.radians(-32)
SS = 3                    # supersamples per axis, for smooth edges

# Half-extents (along the bar, across it), centre along the bar, corner radius.
# Units are fractions of the icon size, measured from the centre.
SHAPES = [
    (0.20, 0.034, 0.0, 0.015),    # handle
    (0.045, 0.17, 0.165, 0.03),   # inner plates
    (0.045, 0.17, -0.165, 0.03),
    (0.035, 0.125, 0.245, 0.025), # outer plates
    (0.035, 0.125, -0.245, 0.025),
    (0.03, 0.045, 0.30, 0.012),   # end caps
    (0.03, 0.045, -0.30, 0.012),
]


def inside(u, v):
    for a, b, cu, r in SHAPES:
        du, dv = abs(u - cu), abs(v)
        if du > a or dv > b:
            continue
        dx, dy = max(du - (a - r), 0.0), max(dv - (b - r), 0.0)
        if dx * dx + dy * dy <= r * r:
            return True
    return False


def render(size):
    cos, sin = math.cos(ANGLE), math.sin(ANGLE)
    rows = []
    for y in range(size):
        row = bytearray(b"\x00")  # PNG filter type 0
        for x in range(size):
            hits = 0
            for sy in range(SS):
                for sx in range(SS):
                    px = (x + (sx + 0.5) / SS) / size - 0.5
                    py = (y + (sy + 0.5) / SS) / size - 0.5
                    u = px * cos + py * sin
                    v = -px * sin + py * cos
                    hits += inside(u, v)
            t = hits / (SS * SS)
            row += bytes(round(BG[i] + (FG[i] - BG[i]) * t) for i in range(3))
        rows.append(bytes(row))
    return png(size, size, b"".join(rows))


def png(w, h, raw):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    header = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)  # 8-bit RGB
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


if __name__ == "__main__":
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")
    os.makedirs(out, exist_ok=True)
    for size in (180, 192, 512):
        path = os.path.join(out, f"icon-{size}.png")
        with open(path, "wb") as f:
            f.write(render(size))
        print("wrote", os.path.normpath(path))
