# Data sources

Researched 2026-12-07. Every site has a keyless path, so the app works without any sign-up. The one free account worth creating is **Copernicus Data Space**, which gives sharper (10 m) Sentinel-2 imagery for the two farmland sites.

## Summary

| Site | Primary source | Key needed? | Keyless fallback | Last resort |
|---|---|---|---|---|
| Tabariyya (Lake Kinneret) | Water Authority of the Jewish state daily level on data.gov.il (CKAN API) | No | Yearly extremes in `data/kinneret_yearly_extremes.csv` | `data/baseline.json` |
| Baysan (date palms) | Sentinel-2 NDVI via Copernicus Statistical API | Yes (free) | NASA MODIS MOD13Q1 NDVI via ORNL DAAC web service | `data/baseline.json` |
| Zughar (Ghor al-Safi) | Sentinel-2 NDVI + NDWI via Copernicus Statistical API | Yes (free) | MODIS MOD13Q1 NDVI + MOD09A1 NDWI via ORNL DAAC | `data/baseline.json` |

## 1. Lake Tabariyya: water level

**Source:** Water Authority of the Jewish state, published on the Jewish state's open-data portal: dataset "מפלס הכנרת" ([data.gov.il dataset 682](https://data.gov.il/he/datasets/water_authority/https-www-data-gov-il-dataset-682)). Daily readings in metres below sea level.

- **API:** CKAN, no key. `GET https://data.gov.il/api/3/action/package_show?id=https-www-data-gov-il-dataset-682` lists the resources; then `GET https://data.gov.il/api/3/action/datastore_search?resource_id=<id>&sort=<date_field> desc&limit=1` for the latest reading (or a larger `limit` for history back to 2012).
- The fetcher should discover the resource id via `package_show` at runtime rather than hard-coding it, since ids can change when the ministry republishes.
- data.gov.il sometimes blocks non-browser clients and cloud IPs. Send a normal `User-Agent`, cache daily, and fall back cleanly if it fails.
- **Red lines:** Upper −208.8 m, Lower −213.0 m (Water Authority, [winter 2026-27 report](https://www.gov.il/he/pages/report_water_2026_winter001)).
- **Capacity %:** `(level − (−213.0)) / (−208.8 − (−213.0)) × 100`, clamped to 0–100.
- **Latest known reading:** −213.735 m on 2026-11-24, 74 cm below the lower red line, so the status today would be Amber ([Bizportal summary](https://www.bizportal.co.il/additives/2819/kinneret-level.html)).
- **Seed history:** yearly highs and lows for 2015–2026 are in `data/kinneret_yearly_extremes.csv`. 2012–2014 will be backfilled from the full daily series on the first successful fetch.
- **Optional extra:** [DAHITI](https://dahiti.dgfi.tum.de) (TU Munich) has satellite-altimetry levels for many lakes. Free, but needs registration. Not needed unless data.gov.il proves unreliable.

## 2. Baysan and Zughar: NDVI and NDWI

### Primary: Copernicus Data Space (Sentinel-2, 10 m)

- **API:** Sentinel Hub Statistical API at `https://sh.dataspace.copernicus.eu/statistics/v1` ([docs](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Statistical.html)). Returns the mean NDVI/NDWI over a bounding box per time interval, with clouds masked using the scene classification (SCL) band.
- **Auth:** OAuth2 client credentials. Token URL: `https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token`.
- **Free quota (general users):** 10,000 processing units and 10,000 requests per month, 300 per minute ([quotas](https://documentation.dataspace.copernicus.eu/Quotas.html)). Our daily job uses a handful of small requests, far below this.
- **Indices:** NDVI = (B08 − B04) / (B08 + B04). NDWI (McFeeters) = (B03 − B08) / (B03 + B08).

### Keyless fallback: NASA MODIS via ORNL DAAC web service (250–500 m)

- **API:** `https://modis.ornl.gov/rst/api/v1/` ([docs](https://modis.ornl.gov/data/modis_webservice.html)). No key or registration. Endpoints: `/{product}/dates`, `/{product}/subset?latitude=&longitude=&startDate=AYYYYDDD&endDate=AYYYYDDD&kmAboveBelow=&kmLeftRight=` (up to 10 dates per call, up to 100 km each way).
- **NDVI:** product `MOD13Q1`, band `250m_16_days_NDVI` (scale factor 0.0001), 16-day composites. Coarser than Sentinel-2 but reliable and cloud-screened.
- **NDWI:** product `MOD09A1` (8-day surface reflectance), bands 4 (green) and 2 (NIR).

### Bounding boxes

Small boxes centred on the farmland so desert and lake pixels don't dilute the mean. To be tuned visually in step 2.

| Site | Centre | Box (lon_min, lat_min, lon_max, lat_max) |
|---|---|---|
| Baysan | 32.50 N, 35.50 E | 35.47, 32.47, 35.53, 32.53 |
| Zughar / Ghor al-Safi | 31.04 N, 35.48 E | 35.46, 31.01, 35.51, 31.06 (farm belt, off the salt flats) |

### Status thresholds

- **Baysan:** "Still bearing fruit" while NDVI is at least 80% of the same-month seasonal baseline; "Bearing, under strain" below it.
- **Zughar:** "Still irrigating" while irrigated extent is at least 70% of the same-month seasonal baseline; "Irrigating, reduced" below it.
- **"As foretold"** needs 12 consecutive months of readings meeting the condition. See [fetcher/README.md](../fetcher/README.md) for the exact rules.

## 3. Keys you need, and how to get them

### Copernicus Data Space (recommended, free)

1. Go to [dataspace.copernicus.eu](https://dataspace.copernicus.eu) and click **Register**. Confirm your email.
2. Open the [Sentinel Hub dashboard](https://shapps.dataspace.copernicus.eu/dashboard/#/) and sign in with the same account.
3. Go to **User settings → OAuth clients → Create**. Give it a name (e.g. `btz-monitor`) and create it.
4. Copy the **client ID** and **client secret** right away (the secret is shown once).
5. Put them in `.env` as `CDSE_CLIENT_ID` and `CDSE_CLIENT_SECRET`, and add the same two as GitHub repository secrets (Settings → Secrets and variables → Actions).

### NASA Earthdata (optional)

Not needed: the ORNL MODIS service is keyless. Only create an [Earthdata login](https://urs.earthdata.nasa.gov/users/new) if we later switch to AppEEARS for larger MODIS pulls.

### Cloudflare (for hosting)

1. Create a free account at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up).
2. Easiest path: **Workers & Pages → Create → Pages → Connect to Git**, pick this repo, set the build output directory to `frontend`. No API token needed; every push (including the daily data commit) redeploys.
3. Only if we deploy from GitHub Actions instead: create an API token with the "Cloudflare Pages: Edit" permission and copy your account ID into `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## 4. Daily pipeline (built in steps 2–4)

The `dajjal-cron` Cloudflare Worker (`cron/`) starts the GitHub Action every day at 04:30 UTC. GitHub's own schedule is kept as a backup, and whichever runs second skips if today's data is already committed. The Action runs `fetcher/fetch_status.py`, commits the new `data/status.json`, and Cloudflare Pages redeploys automatically. If any source fails, that site keeps its last good value with a "Cached baseline" badge and timestamp.
