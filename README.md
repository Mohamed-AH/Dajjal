# The Three Questions: Baysan, Tabariyya & Zughar in Sahih Muslim 2942a

A single-page site built around the Hadith of Tamim al-Dari and al-Jassasa (Sahih Muslim 2942a). In it, the Dajjal, chained on an island, asks about the palms of Baysan, the lake of Tabariyya and the spring of Zughar. The page gives the narration in Arabic and English, then shows how each place answers today from public data, with a per-sign meter ("As Tamim found it", "Under strain", "As foretold") that makes no prediction: knowledge of the Hour is with Allah alone.

All quoted texts are generated verbatim from published sources by `tools/build_texts.py` (see `frontend/texts.js`). The one exception: the translator's bracketed “(of Medina)” in the answer about Zughar is removed, because the Arabic أهلها means the people of Zughar. The three places tracked:

| Site | Modern location | Coordinates | What we track |
|---|---|---|---|
| Date-palms of Baysan (نخل بيسان) | Beit She'an Valley | 32.50° N, 35.50° E | Orchard NDVI (vegetation health) |
| Lake of Tabariyya (بحيرة الطبرية) | Sea of Galilee / Lake Kinneret | 32.82° N, 35.58° E | Water level (m below sea level) vs red lines |
| Spring of Zughar (عين زغر) | Ghor al-Safi, Jordan | 31.04° N, 35.48° E | NDWI (water) and NDVI (irrigated farmland) |

## Stack

- **Fetcher:** Python (`fetcher/fetch_status.py`), run daily by GitHub Actions. Writes `data/status.json`.
- **Daily trigger:** a small Cloudflare Worker (`cron/`) starts the GitHub Action at 04:30 UTC, with GitHub's own schedule as a backup. See [cron/README.md](cron/README.md).
- **Frontend:** Static HTML + Three.js (`frontend/`). Home is the events timeline (`index.html`, data from `tools/build_events.py`); The Three Questions is `three-questions.html` and reads `status.json`.
- **Hosting:** the `dajjal` Cloudflare Worker serves `frontend/` as static assets, deployed by Workers Builds on every push. Its settings are pinned in the root `wrangler.jsonc`.

## Layout

```
fetcher/   Python data fetcher (step 2)
frontend/  Three.js dashboard (step 3), see frontend/README.md
cron/      Cloudflare cron Worker that starts the daily fetch, see cron/README.md
tools/     one-off scripts that build the vendored terrain grid and Three.js bundle
data/      status.json + cached baselines used as fallback
data/events/  events map content (narrations, places, actors, events), built by tools/build_events.py
docs/      data-sources.md (data sources and keys); events-review.html (printable check of the events data)
```

## Setup

1. Copy `.env.example` to `.env` and fill in the keys described in [docs/data-sources.md](docs/data-sources.md). Everything still works without keys, using keyless sources and cached baselines.
2. For GitHub Actions, add the same values as repository secrets.
3. Deploy the cron Worker once and give it a GitHub token, as described in [cron/README.md](cron/README.md).

## Disclaimer

This tool monitors real-world hydrology and agriculture using public remote-sensing data, for educational and geographic reference.
