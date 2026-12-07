"""Build frontend/assets/contours.svg: real elevation contours of the Jordan Rift, used as a page texture.

Reads frontend/data/terrain.bin (see build_terrain.py) and traces iso-lines with marching squares.
Usage: python tools/build_contours.py
"""
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "frontend" / "data" / "terrain.bin"
OUT = ROOT / "frontend" / "assets" / "contours.svg"
STEP = 100          # metres between contour lines
INDEX_EVERY = 5     # every 5th line is drawn heavier (index contour)
SCALE = 4           # svg units per grid cell


def smooth(a, n=2):
    for _ in range(n):
        p = np.pad(a, 1, mode="edge")
        a = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + 4 * a) / 8
    return a


def segments(a, level):
    h, w = a.shape
    out = []
    for y in range(h - 1):
        for x in range(w - 1):
            v = [a[y, x], a[y, x + 1], a[y + 1, x + 1], a[y + 1, x]]
            idx = sum(1 << i for i in range(4) if v[i] > level)
            if idx in (0, 15):
                continue
            corners = [(x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)]
            pts = []
            for i in range(4):
                j = (i + 1) % 4
                if (v[i] > level) != (v[j] > level):
                    t = (level - v[i]) / (v[j] - v[i])
                    pts.append((corners[i][0] + t * (corners[j][0] - corners[i][0]),
                                corners[i][1] + t * (corners[j][1] - corners[i][1])))
            for k in range(0, len(pts) - 1, 2):
                out.append((pts[k], pts[k + 1]))
    return out


def chain(segs):
    """Join segments sharing endpoints into polylines to keep the file small."""
    key = lambda p: (round(p[0], 3), round(p[1], 3))
    ends = {}
    for i, (a, b) in enumerate(segs):
        ends.setdefault(key(a), []).append((i, 0))
        ends.setdefault(key(b), []).append((i, 1))
    used = [False] * len(segs)
    lines = []
    for i in range(len(segs)):
        if used[i]:
            continue
        used[i] = True
        line = [segs[i][0], segs[i][1]]
        for direction in (1, 0):
            while True:
                tip = line[-1] if direction else line[0]
                nxt = None
                for j, end in ends.get(key(tip), []):
                    if not used[j]:
                        nxt = (j, end)
                        break
                if nxt is None:
                    break
                j, end = nxt
                used[j] = True
                other = segs[j][1 - end]
                if direction:
                    line.append(other)
                else:
                    line.insert(0, other)
        lines.append(line)
    return lines


def main():
    b = SRC.read_bytes()
    cols, rows = struct.unpack("<HH", b[:4])
    a = smooth(np.frombuffer(b[20:], "<i2").reshape(rows, cols).astype(float))
    paths = {"minor": [], "index": []}
    lo, hi = int(a.min() // STEP * STEP), int(a.max() // STEP * STEP)
    for level in range(lo, hi + STEP, STEP):
        kind = "index" if (level // STEP) % INDEX_EVERY == 0 else "minor"
        for line in chain(segments(a, level + 0.5)):
            if len(line) < 4:
                continue
            pts = line[::2] + ([line[-1]] if len(line) % 2 == 0 else [])
            d = "M" + "L".join(f"{x * SCALE:.0f} {y * SCALE:.0f}" for x, y in pts)
            paths[kind].append(d)
    W, H = (cols - 1) * SCALE, (rows - 1) * SCALE
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">'
        f'<path d="{"".join(paths["minor"])}" fill="none" stroke="#000" stroke-width="0.8" stroke-linejoin="round"/>'
        f'<path d="{"".join(paths["index"])}" fill="none" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/>'
        "</svg>"
    )
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
