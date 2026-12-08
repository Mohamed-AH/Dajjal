# Fetcher

`fetch_status.py` runs daily in GitHub Actions (`.github/workflows/fetch-status.yml`) and writes `../data/status.json`, which the dashboard reads.

```bash
pip install -r fetcher/requirements.txt
python fetcher/fetch_status.py            # live fetch, falls back per site
python fetcher/fetch_status.py --offline  # no network, build from cached data only
```

## Sources, in order

| Site | 1st | 2nd | Last resort |
|---|---|---|---|
| Tabariyya | Water Authority of the Jewish state daily level (data.gov.il CKAN, keyless) | | `data/baseline.json` |
| Baysan | Sentinel-2 via Copernicus Statistical API (`CDSE_CLIENT_ID`/`SECRET`) | NASA MODIS via ORNL DAAC (keyless) | `data/baseline.json` |
| Zughar | Sentinel-2 via Copernicus | NASA MODIS via ORNL DAAC | `data/baseline.json` |

Every successful live reading is written back to `data/baseline.json`, so a failed source shows the last good value with a `"Last verified / Cached baseline"` badge and its `last_verified` timestamp.

## Status rules

Thresholds live at the top of `fetch_status.py`.

Each site gets a canonical `status.code` (`normal`, `strained`, `foretold`, or `unknown`) plus a display `label`. The page maps codes to its own labels, so older snapshots still render. `status.level` (`green`, `amber`, `foretold`, `unknown`) is kept for compatibility.

- **Tabariyya:** `normal` ("Water abundant") above the Lower Red Line (−213.0 m), otherwise `strained` ("Water remains, below the Lower Red Line"). `capacity_pct` = position between −213.0 m (0%) and −208.8 m (100%), clamped. Readings outside −216.0 m to −207.0 m are rejected as gauge or parse errors, so the last good reading stands. The lake is never set to `foretold` from the gauge: a level that low would fall outside the guard and be held for review. The record low in the data (−214.66 m, November 2018) is written to `thresholds`.
- **Baysan:** `normal` ("Still bearing fruit") while mean NDVI is at least 80% of the same-month average of the previous five years, otherwise `strained` ("Bearing, under strain"). The flat 0.35 cutoff is used only until a seasonal baseline exists.
- **Zughar:** irrigated extent = share of clear pixels with NDVI > 0.30 inside the Ghor al-Safi farm belt (35.46–35.51° E, 31.01–31.06° N, kept off the Dead Sea salt flats). `normal` ("Still irrigating") unless it falls below 70% of the same-month average of the previous five years (or below 10% when no history exists yet), then `strained` ("Irrigating, reduced"). NDWI mean and the share of water pixels (NDWI > 0) are reported alongside.
- **`foretold`:** set only when every one of the last 12 calendar months has a live reading that meets the condition: Baysan NDVI below 0.15 (bare ground), or Zughar under 2% irrigated and under 0.5% surface water. Monthly readings are kept in `baseline.json` under `sign_history`. If a site's bounding box changes, its seasonal cache and history are cleared and rebuilt on the next live run.

Sentinel-2 values are cloud-masked with the scene classification band and taken from the latest scene with at least 50% clear pixels in the last 40 days. Past-year monthly means are cached in `baseline.json` under `seasonal`, so each daily run only queries the current month, keeping Copernicus usage well under the free quota.

## Files written

- `data/status.json`: what the frontend reads (sites, statuses, metrics, seasonal comparison, lake trend).
- `data/baseline.json`: last good reading per site plus the seasonal cache.
- `data/kinneret_monthly.csv`: monthly mean/min/max lake level since 2012.
- `data/kinneret_yearly_extremes.csv`: yearly high/low, updated from the daily series.

## status.json shape

```jsonc
{
  "generated_at": "2026-12-07T04:30:00Z",
  "sites": [
    {
      "id": "tabariyya", "name_en": "...", "name_ar": "...", "coordinates": {"lat": 32.82, "lon": 35.58},
      "map_links": {"openstreetmap": "...", "google_maps": "..."}, "hadith_excerpt": "...",
      "status": {"code": "normal|strained|foretold|unknown", "level": "green|amber|foretold|unknown", "label": "Water abundant"},
      "metric": {"display": "-213.74 m BSL", "value": -213.735, "capacity_pct": 0, ...},
      "observed_on": "2026-11-24", "source": "...", "live": true,
      "badge": "Live | Last verified / Cached baseline", "last_verified": "2026-12-07T04:30:00Z",
      "seasonal_comparison": [{"year": 2025, "month": 12, "ndvi": 0.41, "irrigated_fraction": 0.32, ...}]
    }
  ],
  "trends": {"tabariyya_levels": {"monthly": [...], "yearly": [...], "upper_red_line_m": -208.8, "lower_red_line_m": -213.0}}
}
```
