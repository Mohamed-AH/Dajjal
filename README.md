# Dajjal: Baysan, Tabariyya & Zughar Environmental Status Monitor

A small single-page dashboard that tracks the live and historical environmental status of three sites referenced in Sahih Muslim 2942a:

| Site | Modern location | Coordinates | What we track |
|---|---|---|---|
| Date-palms of Baysan (نخل بيسان) | Beit She'an Valley | 32.50° N, 35.50° E | Orchard NDVI (vegetation health) |
| Lake of Tabariyya (بحيرة طبرية) | Sea of Galilee / Lake Kinneret | 32.82° N, 35.58° E | Water level (m below sea level) vs red lines |
| Spring of Zughar (عين زغر) | Ghor al-Safi, Jordan | 31.04° N, 35.48° E | NDWI (water) and NDVI (irrigated farmland) |

## Stack

- **Fetcher:** Python (`fetcher/fetch_status.py`), run daily by GitHub Actions. Writes `data/status.json`.
- **Frontend:** Static HTML + Three.js (`frontend/`), reads `status.json`.
- **Hosting:** Cloudflare Pages, deploying from this repo on every push.

## Layout

```
fetcher/   Python data fetcher (step 2)
frontend/  Three.js dashboard (step 3), see frontend/README.md
tools/     one-off scripts that build the vendored terrain grid and Three.js bundle
data/      status.json + cached baselines used as fallback
docs/      data-sources.md: where the data comes from and which keys you need
```

## Setup

1. Copy `.env.example` to `.env` and fill in the keys described in [docs/data-sources.md](docs/data-sources.md). Everything still works without keys, using keyless sources and cached baselines.
2. For GitHub Actions, add the same values as repository secrets.

## Disclaimer

This tool monitors real-world hydrology and agriculture using public remote-sensing data, for educational and geographic reference.
