"""Build frontend/data/globe.png: a flat world map (equirectangular) for the locator globe.

Source: Natural Earth 1:50m countries and lakes (public domain).
Usage: python tools/build_globe_texture.py <ne_50m_admin_0_countries.geojson> <ne_50m_lakes.geojson>
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw

W, H = 2048, 1024
SS = 2  # supersample for smooth coastlines
OCEAN, LAND, BORDER, LAKE = (196, 222, 240), (236, 230, 214), (168, 158, 140), (150, 196, 230)
OUT = Path(__file__).resolve().parent.parent / "frontend" / "data" / "globe.png"


def rings(geom):
    if geom["type"] == "Polygon":
        yield from geom["coordinates"]
    elif geom["type"] == "MultiPolygon":
        for poly in geom["coordinates"]:
            yield from poly


def xy(lon, lat):
    return ((lon + 180) / 360 * W * SS, (90 - lat) / 180 * H * SS)


def main(countries_path, lakes_path):
    img = Image.new("RGB", (W * SS, H * SS), OCEAN)
    d = ImageDraw.Draw(img)
    countries = json.load(open(countries_path))["features"]
    for f in countries:
        for ring in rings(f["geometry"]):
            d.polygon([xy(*p[:2]) for p in ring], fill=LAND)
    for f in countries:
        for ring in rings(f["geometry"]):
            d.line([xy(*p[:2]) for p in ring], fill=BORDER, width=SS)
    for f in json.load(open(lakes_path))["features"]:
        for ring in rings(f["geometry"]):
            d.polygon([xy(*p[:2]) for p in ring], fill=LAKE)
    img = img.resize((W, H), Image.LANCZOS).quantize(colors=64)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, optimize=True)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)", file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
