"""Build the relief images for the events map: frontend/data/map-*.webp and frontend/data/map.json.

Shaded relief and water only: no borders, no modern names (labels are drawn by the page).
Source: Mapzen/AWS Terrain Tiles (terrarium encoding, public, no key), mostly SRTM + bathymetry.
All images are Web Mercator. Positions in map.json are "world pixels" at zoom Z_BASE, so the page
can place every image, point and route in one coordinate system.

Run once; outputs are committed. Usage: python tools/build_region_map.py [--cache DIR]
"""
import io
import json
import math
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
OUT = Path(__file__).resolve().parent.parent / "frontend" / "data"
Z_BASE = 7
# name, (west, south, east, north), zoom
LAYERS = [
    ("region", (27.5, 20.0, 53.0, 42.0), 7),
    ("sham", (33.6, 30.6, 37.6, 34.4), 9),
    ("hijaz", (38.9, 20.9, 40.5, 25.0), 9),
]
# Inland water that sits below sea level and is not connected to the open sea (drawn as water).
LAKES = [  # (west, south, east, north, max elevation of the water surface)
    (35.30, 30.95, 35.62, 31.78, -385),  # the Dead Sea and its southern basin
    (35.50, 32.71, 35.68, 32.92, -210),  # Lake Tabariyya
]
# Points known to be open sea (lon, lat): the Mediterranean, the Red Sea, the Gulf, the Black Sea, the Caspian.
SEA_SEEDS = [(33.0, 34.0), (34.0, 32.5), (38.0, 22.0), (39.0, 21.0), (50.5, 27.0), (31.0, 41.8), (51.0, 40.0)]

PALETTES = {
    "light": dict(low=(239, 231, 214), high=(206, 190, 150), sea=(205, 222, 218), shade_dark=(70, 62, 45)),
    "dark": dict(low=(24, 35, 31), high=(52, 62, 52), sea=(12, 26, 28), shade_dark=(0, 0, 0)),
}


def world_px(lon, lat, z):
    n = 256 * 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def tile(z, x, y, cache):
    p = cache / f"{z}-{x}-{y}.png" if cache else None
    if p and p.exists():
        data = p.read_bytes()
    else:
        with urllib.request.urlopen(URL.format(z=z, x=x, y=y), timeout=60) as r:
            data = r.read()
        if p:
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
    img = np.asarray(Image.open(io.BytesIO(data)).convert("RGB"), dtype=np.float32)
    return img[..., 0] * 256 + img[..., 1] + img[..., 2] / 256 - 32768


def mosaic(bbox, z, cache):
    w, s, e, n = bbox
    x0, y0 = world_px(w, n, z)
    x1, y1 = world_px(e, s, z)
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    m = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), dtype=np.float32)
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            m[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = tile(z, tx, ty, cache)
    ox, oy = tx0 * 256, ty0 * 256
    crop = m[int(y0 - oy):int(y1 - oy), int(x0 - ox):int(x1 - ox)]
    return crop, (int(x0), int(y0))


def sea_mask(elev, seeds):
    """Below-sea-level cells connected to a known open-sea point, by iterative dilation.
    Seeding from the sea (not the image edge) keeps the Jordan Rift, which lies below sea level, dry."""
    below = elev <= 0
    m = np.zeros_like(below)
    for r, c in seeds:
        if 0 <= r < m.shape[0] and 0 <= c < m.shape[1] and below[r, c]:
            m[r, c] = True
    while True:
        grown = m.copy()
        grown[1:, :] |= m[:-1, :]
        grown[:-1, :] |= m[1:, :]
        grown[:, 1:] |= m[:, :-1]
        grown[:, :-1] |= m[:, 1:]
        grown &= below
        if (grown == m).all():
            return m
        m = grown


def render(elev, water, z, pal):
    h = np.maximum(elev, 0)
    # hillshade, light from the north-west; vertical exaggeration grows as pixels get coarser
    px_m = 156543.03 / 2 ** z * math.cos(math.radians(31))
    gy, gx = np.gradient(h, px_m)
    k = 3.0 if z >= 9 else 6.0
    slope = np.arctan(k * np.hypot(gx, gy))
    aspect = np.arctan2(-gx, gy)
    az, alt = math.radians(315), math.radians(45)
    shade = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect)
    shade = np.clip(shade, 0, 1)
    t = np.clip(np.sqrt(h / 2500.0), 0, 1)[..., None]
    land = np.array(pal["low"]) * (1 - t) + np.array(pal["high"]) * t
    dark = np.array(pal["shade_dark"])
    a = np.clip((0.78 - shade) * 0.9, 0, 0.55)[..., None]
    land = land * (1 - a) + dark * a
    rgb = np.where(water[..., None], np.array(pal["sea"]), land)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))


def main():
    cache = Path(sys.argv[sys.argv.index("--cache") + 1]) if "--cache" in sys.argv else None
    meta = dict(z_base=Z_BASE, layers=[])
    for name, bbox, z in LAYERS:
        elev, (x0, y0) = mosaic(bbox, z, cache)
        seeds = []
        for lon, lat in SEA_SEEDS:
            sx, sy = world_px(lon, lat, z)
            seeds.append((int(sy - y0), int(sx - x0)))
        water = sea_mask(elev, seeds)
        for w, s, e, n, top in LAKES:
            lx0, ly0 = world_px(w, n, z)
            lx1, ly1 = world_px(e, s, z)
            r0, r1 = max(int(ly0 - y0), 0), min(int(ly1 - y0), elev.shape[0])
            c0, c1 = max(int(lx0 - x0), 0), min(int(lx1 - x0), elev.shape[1])
            if r0 < r1 and c0 < c1:
                water[r0:r1, c0:c1] |= elev[r0:r1, c0:c1] <= top
        scale = 2 ** (z - Z_BASE)
        for theme, pal in PALETTES.items():
            img = render(elev, water, z, pal)
            if name == "region":
                img = img.filter(ImageFilter.SMOOTH)
            img.save(OUT / f"map-{name}-{theme}.webp", "WEBP", quality=78, method=6)
        meta["layers"].append(dict(id=name, bbox=bbox, zoom=z, x=x0 / scale, y=y0 / scale,
                                   w=elev.shape[1] / scale, h=elev.shape[0] / scale))
        print(name, elev.shape, file=sys.stderr)
    (OUT / "map.json").write_text(json.dumps(meta, indent=1) + "\n")
    print("wrote", OUT, file=sys.stderr)


if __name__ == "__main__":
    main()
