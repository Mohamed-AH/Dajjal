#!/usr/bin/env python3
"""Daily status fetcher for "The Three Questions" (Sahih Muslim 2942a): Baysan, Tabariyya & Zughar.

Writes ../data/status.json, which the frontend reads. Each site tries its
sources in order and falls back to the last good value stored in
../data/baseline.json, so the output is always complete:

  Tabariyya  data.gov.il (Water Authority of the Jewish state)  -> cached baseline
  Baysan     Sentinel-2 via Copernicus (needs key) -> NASA MODIS via ORNL -> cached baseline
  Zughar     Sentinel-2 via Copernicus (needs key) -> NASA MODIS via ORNL -> cached baseline

Usage:
  python fetcher/fetch_status.py            # fetch and write data/status.json
  python fetcher/fetch_status.py --offline  # skip the network, build from cache only
"""

from __future__ import annotations

import argparse
import calendar
import csv
import json
import logging
import math
import os
import statistics
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

try:
    from dotenv import load_dotenv
except ImportError:  # optional
    load_dotenv = None

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
STATUS_PATH = DATA / "status.json"
BASELINE_PATH = DATA / "baseline.json"
KINNERET_MONTHLY_PATH = DATA / "kinneret_monthly.csv"
KINNERET_YEARLY_PATH = DATA / "kinneret_yearly_extremes.csv"

log = logging.getLogger("fetch_status")

# --------------------------------------------------------------------------
# Thresholds (from the project brief; tune here)
# --------------------------------------------------------------------------
UPPER_RED_LINE = -208.8
LOWER_RED_LINE = -213.0

BAYSAN_NDVI_HEALTHY = 0.35        # Used only when no same-month seasonal baseline exists yet
BAYSAN_DROP_RATIO = 0.80          # "strained" when NDVI < 80% of the same-month seasonal baseline

IRRIGATED_NDVI = 0.30             # A pixel counts as irrigated farmland above this NDVI
ZUGHAR_CONTRACTION_RATIO = 0.70   # Amber if irrigated extent < 70% of the seasonal baseline
ZUGHAR_MIN_FRACTION = 0.10        # Used only when no seasonal baseline exists yet

# Lake sanity guard: readings outside this band are treated as gauge or parse errors and dropped,
# so the last known good reading is kept. The gauge record since 1966 sits well inside it.
LAKE_MIN_VALID = -216.0
LAKE_MAX_VALID = -207.0
LAKE_RECORD_LOW_M = -214.66       # November 2018, lowest monthly reading in data/kinneret_monthly.csv
LAKE_RECORD_LOW_MONTH = "2018-11"

# "As foretold" needs a full year of sustained readings, never a single scene.
FORETOLD_MONTHS = 12
BAYSAN_BARE_NDVI = 0.15           # Orchard box reads as bare soil below this
ZUGHAR_DRY_IRRIGATED = 0.02       # Under 2% of the box irrigated ...
ZUGHAR_DRY_WATER = 0.005          # ... and under 0.5% surface water

# Canonical status codes written to status.json. The page maps them to its own labels,
# so a cached snapshot with older labels still renders.
STATUS_LABELS = {
    "baysan": {"normal": "Still bearing fruit", "strained": "Bearing, under strain",
               "foretold": "Not bearing fruit"},
    "tabariyya": {"normal": "Water abundant", "strained": "Water remains, below the Lower Red Line",
                  "foretold": "Water gone"},
    "zughar": {"normal": "Still irrigating", "strained": "Irrigating, reduced",
               "foretold": "Not irrigating"},
}
STATUS_LEVEL = {"normal": "green", "strained": "amber", "foretold": "foretold", "unknown": "unknown"}

SEASONAL_YEARS = 6                # Current year + 5 previous years for comparison bars
HISTORY_START_YEAR = 2012

# --------------------------------------------------------------------------
# Site definitions
# --------------------------------------------------------------------------
SITES = {
    "baysan": {
        "name_en": "Date-Palm Trees of Baysan",
        "name_ar": "نخل بيسان",
        "modern_location": "Beit She'an Valley (Jordan Rift Valley)",
        "lat": 32.50, "lon": 35.50, "zoom": 14,
        "bbox": [35.47, 32.47, 35.53, 32.53],
        "hadith": "Tell me about the date-palm trees of Baisan... I ask you whether these trees bear fruit or not.",
    },
    "tabariyya": {
        "name_en": "Lake of Tabariyya",
        "name_ar": "بحيرة الطبرية",
        "modern_location": "Sea of Galilee (Lake Kinneret)",
        "lat": 32.82, "lon": 35.58, "zoom": 12,
        "hadith": "Inform me about the lake of Tabariyya... Is there water in it?",
    },
    "zughar": {
        "name_en": "Spring of Zughar",
        "name_ar": "عين زغر",
        "modern_location": "Zoara / Ghor al-Safi (southeastern Dead Sea basin, Jordan)",
        "lat": 31.04, "lon": 35.48, "zoom": 14,
        # Ghor al-Safi farm belt, kept east of the Dead Sea evaporation ponds and salt flats.
        "bbox": [35.46, 31.01, 35.51, 31.06],
        "hadith": "Inform me about the spring of Zughar... Is there water in it and does it irrigate (the land)?",
    },
}

HTTP_TIMEOUT = 45
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0 Safari/537.36 environmental-status-monitor"
)

session = requests.Session()
session.headers.update({"User-Agent": USER_AGENT, "Accept": "application/json"})


class SourceError(Exception):
    """A source failed; the caller moves on to the next one."""


def http_json(method: str, url: str, retries: int = 3, **kw):
    kw.setdefault("timeout", HTTP_TIMEOUT)
    last = None
    for attempt in range(retries):
        try:
            r = session.request(method, url, **kw)
            if r.status_code == 429 or r.status_code >= 500:
                raise SourceError(f"HTTP {r.status_code} from {url}")
            if r.status_code >= 400:
                # Client errors won't fix themselves on retry.
                raise SourceError(f"HTTP {r.status_code} from {url}: {r.text[:300]}")
            return r.json()
        except (requests.RequestException, ValueError, SourceError) as e:
            last = e
            if isinstance(e, SourceError) and "HTTP 4" in str(e) and "HTTP 429" not in str(e):
                break
            if attempt < retries - 1:
                time.sleep(2 ** attempt * 2)
    raise SourceError(str(last))


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def iso(d) -> str | None:
    if d is None:
        return None
    if isinstance(d, datetime):
        return d.isoformat().replace("+00:00", "Z")
    return d.isoformat()


def r3(x):
    return None if x is None else round(float(x), 3)


def valid_number(x) -> bool:
    return isinstance(x, (int, float)) and not (isinstance(x, float) and math.isnan(x))


# --------------------------------------------------------------------------
# Lake Tabariyya: data.gov.il CKAN
# --------------------------------------------------------------------------
KINNERET_PACKAGE = "https-www-data-gov-il-dataset-682"
CKAN = "https://data.gov.il/api/3/action"

DATE_FORMATS = ("%Y-%m-%d", "%Y-%m-%dT%H:%M:%S", "%d/%m/%Y", "%d.%m.%Y", "%d-%m-%Y", "%m/%d/%Y", "%Y/%m/%d")


def parse_date(v) -> date | None:
    if v is None:
        return None
    s = str(v).strip()
    if not s:
        return None
    s = s.split(" ")[0] if "T" not in s else s.split(".")[0]
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


def parse_level(v) -> float | None:
    try:
        x = float(str(v).replace(",", "").strip())
    except (TypeError, ValueError):
        return None
    # Kinneret levels are reported as negative metres (e.g. -213.7). Some exports drop the sign.
    if 200 <= x <= 220:
        x = -x
    return x if LAKE_MIN_VALID <= x <= LAKE_MAX_VALID else None


def pick_fields(fields: list[dict], sample: list[dict]) -> tuple[str, str]:
    """Find the date and level columns without hard-coding names (they are Hebrew and change)."""
    names = [f["id"] for f in fields if f["id"] != "_id"]
    date_field = level_field = None
    for n in names:
        low = n.lower()
        if date_field is None and ("date" in low or "תאריך" in n):
            date_field = n
        if level_field is None and ("level" in low or "מפלס" in n):
            level_field = n
    # Fall back to sniffing values.
    if date_field is None:
        date_field = next((n for n in names if all(parse_date(r.get(n)) for r in sample[:5])), None)
    if level_field is None:
        level_field = next((n for n in names if n != date_field and all(parse_level(r.get(n)) is not None for r in sample[:5])), None)
    if not date_field or not level_field:
        raise SourceError(f"Could not identify date/level fields in {names}")
    return date_field, level_field


def fetch_kinneret_series() -> list[tuple[date, float]]:
    pkg = http_json("GET", f"{CKAN}/package_show", params={"id": KINNERET_PACKAGE})
    resources = [r for r in pkg["result"]["resources"] if r.get("datastore_active")]
    if not resources:
        raise SourceError("No datastore-backed resource in Kinneret dataset")
    errors = []
    for res in resources:
        rid = res["id"]
        try:
            first = http_json("GET", f"{CKAN}/datastore_search", params={"resource_id": rid, "limit": 5})
            res_fields = first["result"]["fields"]
            total = first["result"].get("total", 0)
            date_f, level_f = pick_fields(res_fields, first["result"]["records"])
            log.info("Kinneret resource %s: %d rows, date=%r level=%r", rid, total, date_f, level_f)
            rows = []
            offset, page = 0, 5000
            while offset < total:
                chunk = http_json("GET", f"{CKAN}/datastore_search",
                                  params={"resource_id": rid, "limit": page, "offset": offset})
                recs = chunk["result"]["records"]
                if not recs:
                    break
                for r in recs:
                    d, lv = parse_date(r.get(date_f)), parse_level(r.get(level_f))
                    if d and lv is not None:
                        rows.append((d, lv))
                offset += len(recs)
            if rows:
                rows.sort()
                return rows
            errors.append(f"{rid}: no parsable rows")
        except (SourceError, KeyError) as e:
            errors.append(f"{rid}: {e}")
    raise SourceError("; ".join(errors))


def monthly_from_daily(rows: list[tuple[date, float]]) -> list[dict]:
    buckets: dict[str, list[float]] = {}
    for d, lv in rows:
        if d.year >= HISTORY_START_YEAR:
            buckets.setdefault(f"{d.year:04d}-{d.month:02d}", []).append(lv)
    return [
        {"month": k, "mean_m": round(statistics.fmean(v), 3), "min_m": round(min(v), 3), "max_m": round(max(v), 3)}
        for k, v in sorted(buckets.items())
    ]


def yearly_from_daily(rows: list[tuple[date, float]]) -> list[dict]:
    buckets: dict[int, list[float]] = {}
    for d, lv in rows:
        if d.year >= HISTORY_START_YEAR:
            buckets.setdefault(d.year, []).append(lv)
    return [{"year": y, "highest_m": round(max(v), 3), "lowest_m": round(min(v), 3)} for y, v in sorted(buckets.items())]


def read_monthly_csv() -> list[dict]:
    if not KINNERET_MONTHLY_PATH.exists():
        return []
    with KINNERET_MONTHLY_PATH.open() as f:
        lines = [ln for ln in f if not ln.startswith("#")]
    return [{"month": r["month"], "mean_m": float(r["mean_m"]), "min_m": float(r["min_m"]), "max_m": float(r["max_m"])}
            for r in csv.DictReader(lines)]


def write_monthly_csv(monthly: list[dict]) -> None:
    with KINNERET_MONTHLY_PATH.open("w", newline="") as f:
        f.write("# Lake Kinneret monthly water level (m, negative = below sea level). Source: Water Authority of the Jewish state via data.gov.il.\n")
        w = csv.DictWriter(f, fieldnames=["month", "mean_m", "min_m", "max_m"])
        w.writeheader()
        w.writerows(monthly)


def read_yearly_csv() -> list[dict]:
    if not KINNERET_YEARLY_PATH.exists():
        return []
    with KINNERET_YEARLY_PATH.open() as f:
        lines = [ln for ln in f if not ln.startswith("#")]
    return [{"year": int(r["year"]), "highest_m": float(r["highest_m"]), "lowest_m": float(r["lowest_m"])}
            for r in csv.DictReader(lines)]


def merge_yearly(old: list[dict], new: list[dict]) -> list[dict]:
    by_year = {r["year"]: r for r in old}
    by_year.update({r["year"]: r for r in new})
    return [by_year[y] for y in sorted(by_year)]


def write_yearly_csv(yearly: list[dict]) -> None:
    with KINNERET_YEARLY_PATH.open("w", newline="") as f:
        f.write("# Lake Kinneret yearly high/low water level, metres below sea level (negative = below sea level).\n")
        f.write("# Source: Water Authority of the Jewish state via data.gov.il. Updated by fetcher/fetch_status.py.\n")
        w = csv.DictWriter(f, fieldnames=["year", "highest_m", "lowest_m"])
        w.writeheader()
        w.writerows(yearly)


def lake_capacity_pct(level: float) -> float:
    pct = (level - LOWER_RED_LINE) / (UPPER_RED_LINE - LOWER_RED_LINE) * 100
    return round(max(0.0, min(100.0, pct)), 1)


def make_status(site_id: str, code: str) -> dict:
    label = STATUS_LABELS.get(site_id, {}).get(code, "Awaiting first reading")
    return {"code": code, "level": STATUS_LEVEL[code], "label": label}


def lake_status(level: float) -> dict:
    # The lake is never put in "foretold" from the gauge: a level low enough to mean the lakebed is
    # exposed lies far outside LAKE_MIN_VALID, so such a reading is rejected as an error and held for review.
    return make_status("tabariyya", "normal" if level > LOWER_RED_LINE else "strained")


def record_month(baseline: dict, site_id: str, month_key: str, **values) -> None:
    hist = baseline.setdefault("sign_history", {}).setdefault(site_id, {})
    hist[month_key] = {k: (r3(v) if isinstance(v, float) else v) for k, v in values.items()}
    for k in sorted(hist)[:-36]:  # keep three years
        del hist[k]


def sustained(baseline: dict, site_id: str, today: date, test) -> bool:
    """True only if each of the last FORETOLD_MONTHS calendar months has a reading and all pass `test`."""
    hist = baseline.get("sign_history", {}).get(site_id, {})
    y, m = today.year, today.month
    for _ in range(FORETOLD_MONTHS):
        rec = hist.get(f"{y}-{m:02d}")
        if not rec or not test(rec):
            return False
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)
    return True


def build_tabariyya(baseline: dict, offline: bool, now: datetime) -> tuple[dict, dict]:
    site = SITES["tabariyya"]
    live = None
    err = "offline mode" if offline else None
    if not offline:
        try:
            rows = fetch_kinneret_series()
            live = rows
        except SourceError as e:
            err = str(e)
            log.warning("Tabariyya live fetch failed: %s", e)

    if live:
        d, level = live[-1]
        monthly = monthly_from_daily(live)
        yearly = merge_yearly(read_yearly_csv(), yearly_from_daily(live))
        write_monthly_csv(monthly)
        write_yearly_csv(yearly)
        baseline["tabariyya"] = {"level_m": level, "date": iso(d), "source": "Water Authority of the Jewish state (data.gov.il)",
                                 "verified_at": iso(now)}
        source, is_live, verified = "Water Authority of the Jewish state (data.gov.il)", True, iso(now)
    else:
        b = baseline.get("tabariyya") or {}
        if b.get("level_m") is None:
            raise SystemExit("No live Kinneret level and no cached baseline: cannot build status.")
        level, d = float(b["level_m"]), parse_date(b.get("date"))
        monthly, yearly = read_monthly_csv(), read_yearly_csv()
        source = b.get("source", "cached baseline")
        is_live, verified = False, b.get("verified_at") or baseline.get("verified_at")

    status = lake_status(level)
    card = {
        **site_header("tabariyya"),
        "status": status,
        "metric": {
            "label": "Water level",
            "value": round(level, 3),
            "unit": "m",
            "display": f"{level:.2f} m BSL" if level < 0 else f"{level:.2f} m",
            "capacity_pct": lake_capacity_pct(level),
            "capacity_note": "Share of the band between the Lower (-213.0 m) and Upper (-208.8 m) Red Lines",
            "to_lower_red_line_m": round(level - LOWER_RED_LINE, 3),
            "to_upper_red_line_m": round(level - UPPER_RED_LINE, 3),
        },
        "thresholds": {"upper_red_line_m": UPPER_RED_LINE, "lower_red_line_m": LOWER_RED_LINE,
                       "record_low_m": LAKE_RECORD_LOW_M, "record_low_month": LAKE_RECORD_LOW_MONTH,
                       "valid_range_m": [LAKE_MIN_VALID, LAKE_MAX_VALID]},
        "observed_on": iso(d),
        **freshness(is_live, source, verified, err),
    }
    trend = {"monthly": monthly, "yearly": yearly,
             "upper_red_line_m": UPPER_RED_LINE, "lower_red_line_m": LOWER_RED_LINE,
             "record_low_m": LAKE_RECORD_LOW_M, "record_low_month": LAKE_RECORD_LOW_MONTH}
    return card, trend


# --------------------------------------------------------------------------
# Vegetation / water indices: Copernicus Sentinel-2 (primary)
# --------------------------------------------------------------------------
CDSE_TOKEN_URL = "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token"
CDSE_STATS_URL = "https://sh.dataspace.copernicus.eu/statistics/v1"
S2_RES_DEG = 0.0002  # ~20 m; keeps processing units low
MIN_CLEAR_FRACTION = 0.5

EVALSCRIPT = f"""//VERSION=3
function setup() {{
  return {{
    input: [{{ bands: ["B03", "B04", "B08", "SCL", "dataMask"] }}],
    output: [
      {{ id: "ndvi", bands: 1, sampleType: "FLOAT32" }},
      {{ id: "ndwi", bands: 1, sampleType: "FLOAT32" }},
      {{ id: "irrigated", bands: 1, sampleType: "FLOAT32" }},
      {{ id: "water", bands: 1, sampleType: "FLOAT32" }},
      {{ id: "dataMask", bands: 1 }}
    ]
  }};
}}
function evaluatePixel(s) {{
  // Mask no-data, saturated, cloud shadow, clouds and cirrus using the scene classification.
  var bad = [0, 1, 3, 8, 9, 10].indexOf(s.SCL) !== -1;
  var ndvi = (s.B08 + s.B04) === 0 ? 0 : (s.B08 - s.B04) / (s.B08 + s.B04);
  var ndwi = (s.B03 + s.B08) === 0 ? 0 : (s.B03 - s.B08) / (s.B03 + s.B08);
  return {{
    ndvi: [ndvi],
    ndwi: [ndwi],
    irrigated: [ndvi > {IRRIGATED_NDVI} ? 1 : 0],
    water: [ndwi > 0 ? 1 : 0],
    dataMask: [s.dataMask === 1 && !bad ? 1 : 0]
  }};
}}
"""


class Sentinel:
    name = "Copernicus Sentinel-2 L2A (10–20 m)"
    key = "sentinel2"

    def __init__(self, client_id: str, client_secret: str):
        self.client_id, self.client_secret = client_id, client_secret
        self._token = None

    def token(self) -> str:
        if self._token:
            return self._token
        try:
            r = session.post(CDSE_TOKEN_URL, timeout=HTTP_TIMEOUT, data={
                "grant_type": "client_credentials", "client_id": self.client_id, "client_secret": self.client_secret})
        except requests.RequestException as e:
            raise SourceError(f"CDSE token request failed: {e}")
        if r.status_code != 200:
            raise SourceError(f"CDSE token HTTP {r.status_code}: {r.text[:200]}")
        self._token = r.json()["access_token"]
        return self._token

    def stats(self, bbox, start: date, end: date, interval_days: int) -> list[dict]:
        body = {
            "input": {
                "bounds": {"bbox": bbox, "properties": {"crs": "http://www.opengis.net/def/crs/EPSG/0/4326"}},
                "data": [{"type": "sentinel-2-l2a", "dataFilter": {"maxCloudCoverage": 90}}],
            },
            "aggregation": {
                "timeRange": {"from": f"{start.isoformat()}T00:00:00Z", "to": f"{end.isoformat()}T23:59:59Z"},
                "aggregationInterval": {"of": f"P{interval_days}D", "lastIntervalBehavior": "SHORTEN"},
                "evalscript": EVALSCRIPT,
                "resx": S2_RES_DEG, "resy": S2_RES_DEG,
            },
            "calculations": {"default": {}},
        }
        data = http_json("POST", CDSE_STATS_URL, json=body,
                         headers={"Authorization": f"Bearer {self.token()}", "Content-Type": "application/json"})
        out = []
        for item in data.get("data", []):
            o = item.get("outputs", {})

            def st(name):
                return o.get(name, {}).get("bands", {}).get("B0", {}).get("stats", {})

            s_ndvi = st("ndvi")
            n, nodata = s_ndvi.get("sampleCount", 0), s_ndvi.get("noDataCount", 0)
            clear = (n - nodata) / n if n else 0
            vals = {k: st(k).get("mean") for k in ("ndvi", "ndwi", "irrigated", "water")}
            if clear <= 0 or not all(valid_number(v) for v in vals.values()):
                continue
            out.append({
                "date": item["interval"]["from"][:10],
                "clear_fraction": round(clear, 3),
                "ndvi": vals["ndvi"], "ndwi": vals["ndwi"],
                "irrigated_fraction": vals["irrigated"], "water_fraction": vals["water"],
            })
        return out

    def latest(self, site: dict, today: date) -> dict:
        obs = self.stats(site["bbox"], today - timedelta(days=40), today, 1)
        good = [o for o in obs if o["clear_fraction"] >= MIN_CLEAR_FRACTION]
        if not good:
            raise SourceError("No sufficiently cloud-free Sentinel-2 scene in the last 40 days")
        return good[-1]

    def month_mean(self, site: dict, year: int, month: int, until: date | None = None) -> dict | None:
        start = date(year, month, 1)
        end = date(year, month, calendar.monthrange(year, month)[1])
        if until and end > until:
            end = until
        days = (end - start).days + 1
        obs = self.stats(site["bbox"], start, end, days)
        return obs[0] if obs else None


# --------------------------------------------------------------------------
# Vegetation / water indices: NASA MODIS via ORNL DAAC (keyless fallback)
# --------------------------------------------------------------------------
ORNL = "https://modis.ornl.gov/rst/api/v1"
MODIS_KM = 3  # ±3 km box around the centre, close to the Sentinel bbox


class Modis:
    name = "NASA MODIS MOD13Q1 / MOD09A1 via ORNL DAAC (250–500 m)"
    key = "modis"

    def __init__(self):
        self._dates: dict[tuple, list[dict]] = {}

    def dates(self, product: str, site: dict) -> list[dict]:
        k = (product, site["lat"], site["lon"])
        if k not in self._dates:
            j = http_json("GET", f"{ORNL}/{product}/dates", params={"latitude": site["lat"], "longitude": site["lon"]})
            self._dates[k] = j.get("dates", [])
            if not self._dates[k]:
                raise SourceError(f"ORNL returned no dates for {product}")
        return self._dates[k]

    def subset(self, product: str, band: str, site: dict, modis_date: str) -> dict:
        j = http_json("GET", f"{ORNL}/{product}/subset", params={
            "latitude": site["lat"], "longitude": site["lon"], "band": band,
            "startDate": modis_date, "endDate": modis_date,
            "kmAboveBelow": MODIS_KM, "kmLeftRight": MODIS_KM})
        subs = [s for s in j.get("subset", []) if s.get("band") == band]
        if not subs:
            raise SourceError(f"ORNL returned no {band} data for {modis_date}")
        scale = float(j.get("scale") or 1) or 1
        return {"calendar_date": subs[0].get("calendar_date"), "data": subs[0]["data"], "scale": scale}

    def ndvi_obs(self, site: dict, modis_date: str) -> dict:
        s = self.subset("MOD13Q1", "250m_16_days_NDVI", site, modis_date)
        px = [v * s["scale"] for v in s["data"] if v is not None and -2000 <= v <= 10000]
        if len(px) < len(s["data"]) * MIN_CLEAR_FRACTION or not px:
            raise SourceError(f"Too few valid MODIS NDVI pixels on {modis_date}")
        return {
            "date": s["calendar_date"],
            "clear_fraction": round(len(px) / len(s["data"]), 3),
            "ndvi": statistics.fmean(px),
            "irrigated_fraction": sum(1 for v in px if v > IRRIGATED_NDVI) / len(px),
        }

    def ndwi_obs(self, site: dict, modis_date: str) -> dict:
        g = self.subset("MOD09A1", "sur_refl_b04", site, modis_date)
        n = self.subset("MOD09A1", "sur_refl_b02", site, modis_date)
        vals = []
        for gv, nv in zip(g["data"], n["data"]):
            if gv is None or nv is None or not (-100 <= gv <= 16000 and -100 <= nv <= 16000) or gv + nv == 0:
                continue
            vals.append((gv - nv) / (gv + nv))
        if not vals:
            raise SourceError(f"No valid MODIS reflectance pixels on {modis_date}")
        return {"ndwi": statistics.fmean(vals), "water_fraction": sum(1 for v in vals if v > 0) / len(vals)}

    def _nearest(self, product: str, site: dict, target: date) -> str | None:
        best, best_gap = None, None
        for d in self.dates(product, site):
            cd = parse_date(d.get("calendar_date"))
            if cd is None or cd > target:
                continue
            gap = (target - cd).days
            if best_gap is None or gap < best_gap:
                best, best_gap = d["modis_date"], gap
        return best if best_gap is not None and best_gap <= 31 else None

    def observe(self, site: dict, target: date, with_ndwi: bool) -> dict:
        md = self._nearest("MOD13Q1", site, target)
        if not md:
            raise SourceError(f"No MODIS NDVI composite near {target}")
        obs = self.ndvi_obs(site, md)
        if with_ndwi:
            md2 = self._nearest("MOD09A1", site, target)
            if md2:
                try:
                    obs.update(self.ndwi_obs(site, md2))
                except SourceError as e:
                    log.warning("MODIS NDWI failed for %s: %s", md2, e)
        return obs

    def latest(self, site: dict, today: date, with_ndwi: bool = False) -> dict:
        # Walk back through the most recent composites until one has enough valid pixels.
        dates = [d for d in self.dates("MOD13Q1", site) if parse_date(d.get("calendar_date"))]
        for d in reversed(dates[-4:]):
            try:
                return self.observe(site, parse_date(d["calendar_date"]), with_ndwi)
            except SourceError as e:
                log.warning("MODIS composite %s unusable: %s", d["modis_date"], e)
        raise SourceError("No usable recent MODIS composite")

    def month_mean(self, site: dict, year: int, month: int, until: date | None = None, with_ndwi: bool = False):
        # Use the latest composite that starts inside the month (or before `until` for the current month).
        end = date(year, month, calendar.monthrange(year, month)[1])
        target = min(end, until) if until else end
        return self.observe(site, target, with_ndwi)


# --------------------------------------------------------------------------
# Vegetation sites: shared logic
# --------------------------------------------------------------------------
def seasonal_series(src, site_id: str, site: dict, today: date, baseline: dict, with_ndwi: bool,
                    offline: bool) -> list[dict]:
    """Same calendar month across recent years. Past years are cached in baseline.json."""
    cache = baseline.setdefault("seasonal", {}).setdefault(site_id, {}).setdefault(src.key if src else "none", {})
    series = []
    for year in range(today.year - SEASONAL_YEARS + 1, today.year + 1):
        key = f"{year}-{today.month:02d}"
        is_current = year == today.year
        obs = None if is_current else cache.get(key)
        if obs is None and src is not None and not offline:
            try:
                kwargs = {"with_ndwi": with_ndwi} if isinstance(src, Modis) else {}
                obs = src.month_mean(site, year, today.month, until=today if is_current else None, **kwargs)
            except SourceError as e:
                log.warning("%s seasonal %s %s failed: %s", site_id, src.key, key, e)
                obs = None
            if obs and not is_current:
                cache[key] = {k: (r3(v) if isinstance(v, float) else v) for k, v in obs.items()}
        if obs is None and is_current:
            obs = cache.get(key)
        if obs:
            series.append({
                "year": year, "month": today.month,
                "ndvi": r3(obs.get("ndvi")),
                "ndwi": r3(obs.get("ndwi")),
                "irrigated_fraction": r3(obs.get("irrigated_fraction")),
                "water_fraction": r3(obs.get("water_fraction")),
            })
        if is_current and obs:
            cache[key] = {k: (r3(v) if isinstance(v, float) else v) for k, v in obs.items()}
    return series


def baseline_mean(series: list[dict], field: str, current_year: int) -> float | None:
    vals = [s[field] for s in series if s["year"] != current_year and s.get(field) is not None]
    return round(statistics.fmean(vals), 3) if vals else None


def baysan_status(ndvi: float, seasonal_baseline: float | None, foretold: bool = False) -> dict:
    if foretold:
        return make_status("baysan", "foretold")
    if seasonal_baseline:
        ok = ndvi >= seasonal_baseline * BAYSAN_DROP_RATIO
    else:
        ok = ndvi >= BAYSAN_NDVI_HEALTHY
    return make_status("baysan", "normal" if ok else "strained")


def zughar_status(irrigated: float, seasonal_baseline: float | None, foretold: bool = False) -> dict:
    if foretold:
        return make_status("zughar", "foretold")
    if seasonal_baseline:
        active = irrigated >= seasonal_baseline * ZUGHAR_CONTRACTION_RATIO
    else:
        active = irrigated >= ZUGHAR_MIN_FRACTION
    return make_status("zughar", "normal" if active else "strained")


def fetch_latest(sources: list, site: dict, today: date, with_ndwi: bool) -> tuple[dict | None, object, list[str]]:
    errors = []
    for src in sources:
        try:
            if isinstance(src, Modis):
                obs = src.latest(site, today, with_ndwi=with_ndwi)
            else:
                obs = src.latest(site, today)
            return obs, src, errors
        except SourceError as e:
            log.warning("%s via %s failed: %s", site["name_en"], src.key, e)
            errors.append(f"{src.key}: {e}")
    return None, None, errors


def build_vegetation_site(site_id: str, sources: list, baseline: dict, today: date, now: datetime,
                          offline: bool) -> dict:
    site = SITES[site_id]
    with_ndwi = site_id == "zughar"
    obs, src, errors = (None, None, ["offline mode"]) if offline else fetch_latest(sources, site, today, with_ndwi)
    b = baseline.get(site_id) or {}

    if obs:
        is_live, source_name, verified = True, src.name, iso(now)
        baseline[site_id] = {
            "ndvi": r3(obs.get("ndvi")), "ndwi": r3(obs.get("ndwi")),
            "irrigated_fraction": r3(obs.get("irrigated_fraction")),
            "water_fraction": r3(obs.get("water_fraction")),
            "date": obs["date"], "source": src.name, "source_key": src.key, "verified_at": iso(now),
        }
        series = seasonal_series(src, site_id, site, today, baseline, with_ndwi, offline)
        if not any(r["year"] == today.year for r in series):
            # No clear scene yet this month: show the latest reading as this year's bar.
            series.append({"year": today.year, "month": today.month,
                           **{f: r3(obs.get(f)) for f in ("ndvi", "ndwi", "irrigated_fraction", "water_fraction")}})
    else:
        obs = b if b.get("ndvi") is not None else None
        is_live = False
        source_name = b.get("source", "cached baseline")
        verified = b.get("verified_at") or baseline.get("verified_at")
        cached_src_key = b.get("source_key")
        series = []
        if cached_src_key:
            cache = baseline.get("seasonal", {}).get(site_id, {}).get(cached_src_key, {})
            for k, v in sorted(cache.items()):
                y, m = map(int, k.split("-"))
                if m == today.month and y > today.year - SEASONAL_YEARS:
                    series.append({"year": y, "month": m, **{f: v.get(f) for f in
                                   ("ndvi", "ndwi", "irrigated_fraction", "water_fraction")}})

    card = {**site_header(site_id), **freshness(is_live, source_name, verified, "; ".join(errors) or None)}
    card["seasonal_comparison"] = series

    if obs is None:
        card.update({
            "status": make_status(site_id, "unknown"),
            "metric": {"label": "NDVI", "value": None, "display": "No data yet"},
            "observed_on": None,
        })
        return card

    ndvi = float(obs["ndvi"])
    card["observed_on"] = obs.get("date")
    obs_day = parse_date(obs.get("date")) or today
    if is_live:
        record_month(baseline, site_id, f"{obs_day.year}-{obs_day.month:02d}", ndvi=ndvi,
                     irrigated_fraction=obs.get("irrigated_fraction"), water_fraction=obs.get("water_fraction"))
    if site_id == "baysan":
        base = baseline_mean(series, "ndvi", today.year)
        foretold = sustained(baseline, "baysan", obs_day,
                             lambda r: r.get("ndvi") is not None and r["ndvi"] < BAYSAN_BARE_NDVI)
        card["status"] = baysan_status(ndvi, base, foretold)
        card["metric"] = {
            "label": "Orchard NDVI", "value": r3(ndvi), "display": f"NDVI {ndvi:.2f}",
            "seasonal_baseline": base,
            "vs_baseline_pct": round((ndvi / base - 1) * 100, 1) if base else None,
            "threshold": BAYSAN_NDVI_HEALTHY,
            "strained_below": r3(base * BAYSAN_DROP_RATIO) if base else BAYSAN_NDVI_HEALTHY,
            "bare_ndvi": BAYSAN_BARE_NDVI,
        }
    else:
        irrigated = float(obs.get("irrigated_fraction") or 0)
        base = baseline_mean(series, "irrigated_fraction", today.year)
        foretold = sustained(baseline, "zughar", obs_day,
                             lambda r: (r.get("irrigated_fraction") or 0) < ZUGHAR_DRY_IRRIGATED
                             and (r.get("water_fraction") or 0) < ZUGHAR_DRY_WATER)
        status = zughar_status(irrigated, base, foretold)
        card["status"] = status
        card["metric"] = {
            "label": "Irrigated farmland",
            "value": round(irrigated * 100, 1), "unit": "%",
            "display": f"{irrigated * 100:.1f}% irrigated",
            "irrigated_pct": round(irrigated * 100, 1),
            "seasonal_baseline_pct": round(base * 100, 1) if base else None,
            "ndvi": r3(ndvi),
            "ndwi": r3(obs.get("ndwi")),
            "water_pct": round(obs["water_fraction"] * 100, 1) if obs.get("water_fraction") is not None else None,
            "irrigated_ndvi_threshold": IRRIGATED_NDVI,
            "strained_below_pct": round(base * ZUGHAR_CONTRACTION_RATIO * 100, 1) if base else ZUGHAR_MIN_FRACTION * 100,
        }
    return card


# --------------------------------------------------------------------------
# Output helpers
# --------------------------------------------------------------------------
def site_header(site_id: str) -> dict:
    s = SITES[site_id]
    out = {
        "id": site_id,
        "name_en": s["name_en"],
        "name_ar": s["name_ar"],
        "modern_location": s["modern_location"],
        "coordinates": {"lat": s["lat"], "lon": s["lon"]},
        "map_links": {
            "openstreetmap": f"https://www.openstreetmap.org/?mlat={s['lat']}&mlon={s['lon']}#map={s['zoom']}/{s['lat']}/{s['lon']}",
            # Centre a satellite view on the watched area with no pin. A "?q=" pin snaps to the
            # nearest named place (for Baysan, the national park ruins), which is not what we watch.
            "google_maps": f"https://www.google.com/maps/@{s['lat']},{s['lon']},{s['zoom']}z/data=!3m1!1e3",
        },
        "hadith_excerpt": s["hadith"],
    }
    if "bbox" in s:
        out["bbox"] = s["bbox"]
    return out


def freshness(is_live: bool, source: str, verified_at, error: str | None) -> dict:
    out = {
        "source": source,
        "live": is_live,
        "badge": "Live" if is_live else "Last verified / Cached baseline",
        "last_verified": verified_at,
    }
    if not is_live and error:
        out["fallback_reason"] = error[:500]
    return out


def load_baseline() -> dict:
    baseline = json.loads(BASELINE_PATH.read_text()) if BASELINE_PATH.exists() else {}
    # Seasonal caches and sign history are only comparable for the same bounding box.
    # When a site's box changes, drop them so the next live run rebuilds the baseline.
    boxes = baseline.setdefault("bbox", {})
    for site_id, site in SITES.items():
        if "bbox" not in site:
            continue
        if boxes.get(site_id) not in (None, site["bbox"]):
            log.info("%s bounding box changed: clearing its cached seasonal baseline", site_id)
            baseline.get("seasonal", {}).pop(site_id, None)
            baseline.get("sign_history", {}).pop(site_id, None)
        boxes[site_id] = site["bbox"]
    return baseline


def save_json(path: Path, obj: dict) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n")
    tmp.replace(path)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--offline", action="store_true", help="skip all network calls and build from cached data")
    ap.add_argument("--out", type=Path, default=STATUS_PATH, help="output path (default: data/status.json)")
    ap.add_argument("-v", "--verbose", action="store_true")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO,
                        format="%(levelname)s %(message)s", stream=sys.stderr)
    if load_dotenv:
        load_dotenv(ROOT / ".env")

    now = utc_now()
    today = now.date()
    baseline = load_baseline()

    sources: list = []
    cid, csec = os.getenv("CDSE_CLIENT_ID", "").strip(), os.getenv("CDSE_CLIENT_SECRET", "").strip()
    if cid and csec:
        sources.append(Sentinel(cid, csec))
    else:
        log.info("CDSE_CLIENT_ID/SECRET not set: skipping Sentinel-2, using MODIS")
    sources.append(Modis())

    tabariyya, lake_trend = build_tabariyya(baseline, args.offline, now)
    baysan = build_vegetation_site("baysan", sources, baseline, today, now, args.offline)
    zughar = build_vegetation_site("zughar", sources, baseline, today, now, args.offline)

    status = {
        "title": "The Three Questions — Baysan, Tabariyya & Zughar in Sahih Muslim 2942a",
        "reference": "Sahih Muslim 2942a",
        "schema_version": 2,
        "status_codes": {"normal": "As Tamim found it", "strained": "Under strain",
                         "foretold": "As foretold (sustained for a full year)"},
        "generated_at": iso(now),
        "sites": [baysan, tabariyya, zughar],
        "trends": {"tabariyya_levels": lake_trend},
        "disclaimer": ("This site helps Muslims and readers learn the Hadith of Tamim al-Dari and follow the three "
                       "places it names, using public data. It makes no prediction: knowledge of the Hour is with "
                       "Allah alone."),
    }

    if any(s["live"] for s in status["sites"]):
        baseline["verified_at"] = iso(now)
    baseline["_note"] = ("Last good reading per site, written by fetcher/fetch_status.py. "
                         "Used as the cached baseline when a live source fails.")
    save_json(BASELINE_PATH, baseline)
    save_json(args.out, status)

    for s in status["sites"]:
        log.info("%-10s %-6s %-30s %s (%s)", s["id"], s["status"]["level"], s["metric"].get("display"),
                 s["badge"], s["source"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
