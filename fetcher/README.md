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
| Tabariyya | Israel Water Authority daily level (data.gov.il CKAN, keyless) | | `data/baseline.json` |
| Baysan | Sentinel-2 via Copernicus Statistical API (`CDSE_CLIENT_ID`/`SECRET`) | NASA MODIS via ORNL DAAC (keyless) | `data/baseline.json` |
| Zughar | Sentinel-2 via Copernicus | NASA MODIS via ORNL DAAC | `data/baseline.json` |

Every successful live reading is written back to `data/baseline.json`, so a failed source shows the last good value with a `"Last verified / Cached baseline"` badge and its `last_verified` timestamp.

## Status rules

Thresholds live at the top of `fetch_status.py`.

- **Tabariyya:** Green "Abundant Water" above the Lower Red Line (−213.0 m), otherwise Amber "Low / Below Lower Red Line". `capacity_pct` = position between −213.0 m (0%) and −208.8 m (100%), clamped.
- **Baysan:** Green "Bearing Fruit / Active Cultivation" when mean NDVI ≥ 0.35, or when it is within 20% of the same-month average of the previous five years (the box includes fish ponds, which pull NDVI down in some seasons). Otherwise Amber "Stressed / Low Yield".
- **Zughar:** irrigated extent = share of clear pixels with NDVI > 0.30. Green "Flowing & Irrigating" unless it falls below 70% of the same-month average of the previous five years (or below 10% when no history exists yet), then Amber "Reduced Flow / Dry Spell". NDWI mean and the share of water pixels (NDWI > 0) are reported alongside.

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
      "status": {"level": "green|amber|unknown", "label": "Abundant Water"},
      "metric": {"display": "-213.74 m BSL", "value": -213.735, "capacity_pct": 0, ...},
      "observed_on": "2026-11-24", "source": "...", "live": true,
      "badge": "Live | Last verified / Cached baseline", "last_verified": "2026-12-07T04:30:00Z",
      "seasonal_comparison": [{"year": 2025, "month": 12, "ndvi": 0.41, "irrigated_fraction": 0.32, ...}]
    }
  ],
  "trends": {"tabariyya_levels": {"monthly": [...], "yearly": [...], "upper_red_line_m": -208.8, "lower_red_line_m": -213.0}}
}
```
