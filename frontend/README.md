# Frontend

Static dashboard: plain HTML, CSS and ES modules. No build step.

| File | What it does |
|---|---|
| `index.html` | Page shell, header, sections, footer |
| `app.js` | Loads `status.json`, renders the site cards, the lake trend chart (SVG) and the seasonal bars |
| `terrain.js` | Three.js 3D relief of the Jordan Rift with a pin per site (coloured by status), nearby towns, rivers and a compass |
| `globe.js` | Small locator globe that shows where the relief sits on Earth |
| `styles.css` | "Salt & Brine" theme: layout, light/dark palettes, load animation |
| `fonts/` | Self-hosted woff2 fonts (Gloock, Bricolage Grotesque, Martian Mono, Reem Kufi), see `fonts/README.md` |
| `assets/contours.svg` | Real elevation contours of the rift used as the page texture, built by `tools/build_contours.py` |
| `data/terrain.bin` | 120×348 elevation grid (SRTM via AWS Terrain Tiles), built by `tools/build_terrain.py` |
| `data/globe.png` | World map texture for the globe (Natural Earth 1:50m), built by `tools/build_globe_texture.py` |
| `data/status.fallback.json` | Bundled snapshot of `data/status.json`, used only if no live copy can be reached |
| `vendor/three.bundle.min.js` | Three.js 0.187 + OrbitControls, tree-shaken from `tools/three-entry.js` |

## Where status.json comes from

`app.js` tries these in order and uses the first that loads:

1. `../data/status.json` (repository root served as the site, or local dev)
2. `data/status.json` (a deploy that copies `data/` next to `index.html`)
3. `https://raw.githubusercontent.com/mohamed-ah/dajjal/main/data/status.json` (always the latest daily commit)
4. `data/status.fallback.json` (bundled snapshot; the page shows a notice)

So the page shows fresh data after each daily fetcher commit even without a redeploy.
The Refresh button re-reads the latest published file; it does not run the fetcher.

## Run locally

```sh
python -m http.server 8000     # from the repository root
# open http://localhost:8000/frontend/
```

## Rebuild vendored assets

```sh
python tools/build_terrain.py                       # needs numpy + pillow
python tools/build_globe_texture.py ne_50m_admin_0_countries.geojson ne_50m_lakes.geojson
npx esbuild tools/three-entry.js --bundle --minify --format=esm \
  --legal-comments=inline --outfile=frontend/vendor/three.bundle.min.js   # with three@0.187.0 installed
```
