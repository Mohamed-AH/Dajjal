"""Build frontend/data/terrain.bin: a small elevation grid of the Jordan Rift for the 3D view.

Source: Mapzen/AWS Terrain Tiles (terrarium encoding, public, no key), mostly SRTM.
Output: little-endian header (uint16 cols, uint16 rows, float32 west, south, east, north)
followed by cols*rows int16 elevations in metres, row-major from north to south.

Run once; the output is committed. Usage: python tools/build_terrain.py
"""
import io
import math
import struct
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

WEST, EAST, SOUTH, NORTH = 35.10, 36.00, 30.85, 33.05
COLS, ROWS = 120, 348
ZOOM = 10
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
OUT = Path(__file__).resolve().parent.parent / "frontend" / "data" / "terrain.bin"


def tile_xy(lon, lat, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def main():
    x0, y0 = tile_xy(WEST, NORTH, ZOOM)
    x1, y1 = tile_xy(EAST, SOUTH, ZOOM)
    tx0, ty0, tx1, ty1 = int(x0), int(y0), int(x1), int(y1)
    w, h = (tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256
    mosaic = np.zeros((h, w), dtype=np.float32)
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            with urllib.request.urlopen(URL.format(z=ZOOM, x=tx, y=ty), timeout=60) as r:
                img = np.asarray(Image.open(io.BytesIO(r.read())).convert("RGB"), dtype=np.float32)
            elev = img[..., 0] * 256 + img[..., 1] + img[..., 2] / 256 - 32768
            mosaic[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = elev
            print("tile", tx, ty, file=sys.stderr)

    out = np.zeros((ROWS, COLS), dtype=np.int16)
    for r in range(ROWS):
        lat = NORTH - (NORTH - SOUTH) * r / (ROWS - 1)
        for c in range(COLS):
            lon = WEST + (EAST - WEST) * c / (COLS - 1)
            px, py = tile_xy(lon, lat, ZOOM)
            fx, fy = (px - tx0) * 256, (py - ty0) * 256
            # 3x3 box average to smooth SRTM speckle at this coarse resolution
            ix, iy = int(fx), int(fy)
            patch = mosaic[max(iy - 1, 0):iy + 2, max(ix - 1, 0):ix + 2]
            out[r, c] = int(round(float(patch.mean())))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "wb") as f:
        f.write(struct.pack("<HHffff", COLS, ROWS, WEST, SOUTH, EAST, NORTH))
        f.write(out.astype("<i2").tobytes())
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes), min {out.min()} max {out.max()}", file=sys.stderr)


if __name__ == "__main__":
    main()
