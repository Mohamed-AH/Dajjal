// The Three Questions (Sahih Muslim 2942a) — page logic (no build step).
// Reads status.json written by fetcher/fetch_status.py and renders the narration, the three sign cards,
// the "how close" meters, charts and the 3D relief. Quoted texts come verbatim from texts.js.
import { TEXTS } from "./texts.js";

const REPO_RAW = "https://raw.githubusercontent.com/mohamed-ah/dajjal/main/data/status.json";

// Tried in order. The first two cover serving the repo root or a deploy that copies data/ next to
// index.html; the raw GitHub URL always has the latest daily commit; the bundled copy keeps the
// page working offline or before the daily workflow has run.
const STATUS_SOURCES = [
  { url: "../data/status.json", label: "repository data" },
  { url: "data/status.json", label: "deployed data" },
  { url: REPO_RAW, label: "GitHub (main branch)" },
  { url: "data/status.fallback.json", label: "bundled snapshot", bundled: true },
];

// Where each place is today, and what the scholars said (only notes we could check in the source).
const PLACE = {
  baysan: {
    today:
      "Baysan is today's Beit She'an, in the Jordan Valley about 120 m below sea level. The valley floor is intensively " +
      "farmed, with large commercial date-palm groves beside field crops and fish ponds. The reading is the mean NDVI " +
      "(a satellite greenness index) over a ~6 km box, so it blends orchards and fields.",
    scholars: [
      { ar: "قرية بالشام", en: "a village in al-Sham", who: "al-Tibi, quoted in al-'Azimabadi's 'Awn al-Ma'bud (on Abu Dawud 4326)" },
      { ar: "قريبة من الأردن", en: "near the Jordan", who: "Ibn al-Malik, quoted in 'Awn al-Ma'bud" },
    ],
  },
  tabariyya: {
    today:
      "Lake Tabariyya is the Sea of Galilee (Lake Kinneret), the region's largest freshwater lake, fed mainly by the " +
      "Jordan River. The Upper (−208.8 m) and Lower (−213.0 m) Red Lines are operating limits set by the Water " +
      "Authority of the Jewish state. The lowest month on record here is November 2018 (−214.66 m); by 2020 the lake was back near the Upper Red Line.",
    scholars: [
      { en: "In Muslim 2937a the Prophet ﷺ himself describes the lake being drunk dry by Ya'juj and Ma'juj (Gog and Magog), after the Dajjal is killed. See “How close are we?”.", who: "Sahih Muslim 2937a" },
    ],
  },
  zughar: {
    today:
      "Zughar (Zoara) is identified with Ghor al-Safi in Jordan, at the southeastern end of the Dead Sea basin, about " +
      "350 m below sea level. Its farms are irrigated from Wadi al-Hasa and local springs. The reading is the share of " +
      "the Ghor al-Safi farm belt showing irrigated vegetation, with surface water (NDWI) alongside.",
    scholars: [
      { ar: "بلدة معروفة في الجانب القبلي من الشام", en: "a known town on the southern side of al-Sham", who: "al-Nawawi, Sharh Sahih Muslim" },
    ],
  },
};

// Display labels per canonical status code (status.json "code"); older snapshots carry only "level".
const STATUS_TEXT = {
  baysan: { normal: "Still bearing fruit", strained: "Bearing, under strain", foretold: "Not bearing fruit" },
  tabariyya: { normal: "Water abundant", strained: "Water remains, below the Lower Red Line", foretold: "Water gone" },
  zughar: { normal: "Still irrigating", strained: "Irrigating, reduced", foretold: "Not irrigating" },
};
const LEVEL_TO_CODE = { green: "normal", amber: "strained", foretold: "foretold" };
const statusCode = (s) => s.status?.code || LEVEL_TO_CODE[s.status?.level] || "unknown";
const statusLabel = (s) => STATUS_TEXT[s.id]?.[statusCode(s)] || s.status?.label || "Awaiting first reading";
const codeLevel = (code) => ({ normal: "green", strained: "amber", foretold: "foretold" }[code] || "unknown");

const TODAY_ANSWER = {
  baysan: { normal: "Yes, they bear fruit.", strained: "Yes, they still bear fruit, under strain this season.", foretold: "No fruit-bearing groves seen for a full year." },
  tabariyya: { normal: "Yes, there is abundant water.", strained: "Yes, water remains, below the Lower Red Line.", foretold: "The gauge shows the water gone." },
  zughar: { normal: "Yes, its people farm with its water.", strained: "Yes, its farms are irrigated, though less than usual.", foretold: "No irrigated farmland seen for a full year." },
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (v, d = 2) => (v == null || Number.isNaN(v) ? "—" : Number(v).toFixed(d).replace("-", "−"));
const svgEl = (tag, attrs = {}, text) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text != null) el.textContent = text;
  return el;
};

let state = { data: null, source: null };
let relief = null; // 3D module handle

// ---------------------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------------------
async function loadStatus({ bust = false } = {}) {
  const errors = [];
  for (const src of STATUS_SOURCES) {
    try {
      const url = bust ? `${src.url}${src.url.includes("?") ? "&" : "?"}t=${Date.now()}` : src.url;
      // Time-box each source so a slow host never leaves "Last updated" stuck on "Loading…".
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(url, { cache: bust ? "no-store" : "default", signal: ctrl.signal }).finally(() => clearTimeout(timer));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data?.sites)) throw new Error("unexpected format");
      return { data, source: src };
    } catch (e) {
      errors.push(`${src.label}: ${e.name === "AbortError" ? "timed out" : e.message}`);
    }
  }
  throw new Error(errors.join("; "));
}

async function refresh(bust) {
  const btn = $("#refresh");
  btn.setAttribute("aria-busy", "true");
  btn.disabled = true;
  try {
    const { data, source } = await loadStatus({ bust });
    state = { data, source };
    render();
  } catch (e) {
    showNotice(
      "Could not load status data from any source. If you opened this file directly from disk, serve the folder over HTTP " +
        "(for example <code>python -m http.server</code> from the repository root) and open <code>/frontend/</code>.",
    );
    $("#last-updated").textContent = "Unavailable";
    $("#cards").innerHTML = "";
    $("#meters").innerHTML = "";
    console.error(e);
  } finally {
    btn.removeAttribute("aria-busy");
    btn.disabled = false;
  }
}

function showNotice(html) {
  const n = $("#notice");
  if (!html) { n.hidden = true; n.innerHTML = ""; return; }
  n.innerHTML = html;
  n.hidden = false;
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
function render() {
  const { data, source } = state;
  renderHeader(data, source);
  renderCards(data);
  renderMeters(data);
  renderDistances(data);
  renderProfile(data);
  renderLakeChart(data);
  renderSeasonal(data);
  if (data.disclaimer) $("#disclaimer").textContent = data.disclaimer;
  if (relief) relief.update(data.sites);
}

function renderHeader(data, source) {
  const t = data.generated_at ? new Date(data.generated_at) : null;
  const el = $("#last-updated");
  if (t && !Number.isNaN(t)) {
    el.dateTime = data.generated_at;
    el.textContent = t.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    const hours = (Date.now() - t.getTime()) / 36e5;
    $("#data-age").textContent = hours < 1 ? "less than an hour ago" : hours < 48 ? `${Math.round(hours)} h ago` : `${Math.round(hours / 24)} days ago`;
  } else {
    el.textContent = "Not yet generated";
    $("#data-age").textContent = "";
  }
  $("#sources-note").textContent = `Status loaded from ${source.label}.`;

  const notes = [];
  if (source.bundled) {
    notes.push("Showing the bundled data snapshot because the live <code>status.json</code> could not be reached. Readings below are cached baselines.");
  }
  const cached = data.sites.filter((s) => !s.live);
  if (!source.bundled && cached.length === data.sites.length) {
    notes.push("All three sites are showing cached baselines: the daily fetcher could not reach its live sources on its last run.");
  }
  showNotice(notes.join(" "));
}

function statusIcon(level) {
  if (level === "green")
    return '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="currentColor"/><path d="M3.5 6.2l1.7 1.7 3.3-3.6" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  if (level === "foretold")
    return '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.6 6h4.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  if (level === "amber")
    return '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><path d="M6 1l5.2 9.5H.8z" fill="currentColor"/><path d="M6 4.6v2.8M6 8.9v.1" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>';
  return '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.2 1.6"/></svg>';
}

function fmtDate(d) {
  if (!d) return null;
  const t = new Date(d.length === 10 ? `${d}T00:00:00Z` : d);
  if (Number.isNaN(t)) return esc(d);
  return t.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: d.length === 10 ? "UTC" : undefined });
}

function metricBlock(site) {
  const m = site.metric || {};
  let detail = "";
  let extra = "";
  if (site.id === "tabariyya" && m.value != null) {
    const pct = Math.max(0, Math.min(100, m.capacity_pct ?? 0));
    const toLower = m.to_lower_red_line_m;
    detail =
      toLower >= 0
        ? `${fmt(toLower)} m above the Lower Red Line, ${fmt(Math.abs(m.to_upper_red_line_m))} m below the Upper.`
        : `${fmt(Math.abs(toLower))} m below the Lower Red Line.`;
    extra = `
      <div class="gauge" aria-label="Fill between red lines: ${fmt(pct, 0)} percent">
        <div class="gauge-track"><div class="gauge-fill" style="width:${pct}%"></div></div>
        <div class="gauge-scale"><span>Lower −213.0 m</span><span>${fmt(pct, 0)}% of band</span><span>Upper −208.8 m</span></div>
      </div>
      <div class="metric-detail">Lowest month on record here: ${fmt(site.thresholds?.record_low_m ?? -214.66)} m (November 2018).</div>`;
  } else if (site.id === "baysan" && m.value != null) {
    detail = m.seasonal_baseline != null
      ? `Usual for this month ${fmt(m.seasonal_baseline)} (${m.vs_baseline_pct >= 0 ? "+" : ""}${fmt(m.vs_baseline_pct, 1)}%). Under strain below ${fmt(m.strained_below ?? m.seasonal_baseline * 0.8)}.`
      : `Under strain below ${fmt(m.threshold ?? 0.35)} until a seasonal baseline exists.`;
  } else if (site.id === "zughar" && m.value != null) {
    const parts = [`${fmt(m.irrigated_pct, 1)}% of farmland irrigated`];
    if (m.seasonal_baseline_pct != null) parts.push(`usual ${fmt(m.seasonal_baseline_pct, 1)}% this month`);
    detail = parts.join(", ") + ".";
    const sub = [];
    if (m.ndvi != null) sub.push(`NDVI ${fmt(m.ndvi)}`);
    if (m.ndwi != null) sub.push(`NDWI ${fmt(m.ndwi)}`);
    if (m.water_pct != null) sub.push(`surface water ${fmt(m.water_pct, 1)}%`);
    if (sub.length) extra = `<div class="metric-detail">${sub.join(" · ")}</div>`;
  } else if (m.value == null) {
    detail = "The fetcher has not stored a satellite reading for this site yet.";
  }
  return `
    <div class="metric">
      <span class="metric-label">${esc(m.label || "Metric")}</span>
      <span class="metric-value">${esc((m.display || "—").replace(/^-/, "−"))}</span>
      ${detail ? `<span class="metric-detail">${esc(detail)}</span>` : ""}
      ${extra}
    </div>`;
}

function haversineKm(a, b) {
  const R = 6371, r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function renderDistances(data) {
  const by = Object.fromEntries(data.sites.map((s) => [s.id, s.coordinates]));
  if (!by.baysan || !by.tabariyya || !by.zughar) return;
  const km = (a, b) => Math.round(haversineKm(by[a], by[b]));
  $("#distances").innerHTML =
    `<strong>Straight-line distances:</strong> Tabariyya to Baysan <strong>${km("tabariyya", "baysan")} km</strong> · ` +
    `Baysan to Zughar <strong>${km("baysan", "zughar")} km</strong> · Tabariyya to Zughar <strong>${km("tabariyya", "zughar")} km</strong>.`;
}

function dialogueFor(id) {
  return TEXTS.dialogue.find((d) => d.id === id);
}

function renderCards(data) {
  const html = data.sites
    .map((s, i) => {
      const code = statusCode(s);
      const lvl = codeLevel(code);
      const lat = s.coordinates?.lat, lon = s.coordinates?.lon;
      const observed = fmtDate(s.observed_on);
      const verified = fmtDate(s.last_verified);
      const badge = s.live
        ? `<span class="badge badge-live">Live</span>`
        : `<span class="badge" title="${esc(s.fallback_reason || "")}">${esc(s.badge || "Cached baseline")}${verified ? ` · ${verified}` : ""}</span>`;
      const d = dialogueFor(s.id) || {};
      const place = PLACE[s.id] || { today: "", scholars: [] };
      const scholars = place.scholars
        .map((n) => `<li>${n.ar ? `<bdi lang="ar" dir="rtl" class="ar-inline">«${esc(n.ar)}»</bdi> ` : ""}${n.ar ? `(${esc(n.en)})` : esc(n.en)} <span class="who">${esc(n.who)}</span></li>`)
        .join("");
      return `
      <article class="card" id="card-${esc(s.id)}" data-site="${esc(s.id)}" style="--i:${i}">
        <div class="card-top">
          <span class="card-index" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
          <h3>${esc(s.name_en)}</h3>
          <div class="name-ar" lang="ar" dir="rtl">${esc(s.name_ar)}</div>
        </div>
        <dl class="qa">
          <div class="qa-row qa-q"><dt>Asked</dt><dd>“${esc(d.q_en)}”<span class="ar-line" lang="ar" dir="rtl">${esc(d.q_ar)}</span></dd></div>
          <div class="qa-row"><dt>Then</dt><dd>“${esc(d.a_en)}”<span class="ar-line" lang="ar" dir="rtl">${esc(d.a_ar)}</span></dd></div>
          <div class="qa-row qa-f"><dt>He said</dt><dd>${d.f_en ? `“${esc(d.f_en)}”<span class="ar-line" lang="ar" dir="rtl">${esc(d.f_ar)}</span>` : `<span class="muted">No forecast is stated for the spring; only the question is asked.</span>`}</dd></div>
          <div class="qa-row qa-today"><dt>Today</dt><dd><strong>${esc(TODAY_ANSWER[s.id]?.[code] || "Awaiting the first reading.")}</strong></dd></div>
        </dl>
        <div class="status-row">
          <span class="pill pill-${lvl}">${statusIcon(lvl)}${esc(statusLabel(s))}</span>
          ${badge}
        </div>
        ${metricBlock(s)}
        ${meterHtml(s, data, { compact: true })}
        <div class="coords">
          <span class="place">${esc(s.modern_location)}</span>
          ${fmt(lat)}° N &nbsp;${fmt(lon)}° E
          <a href="${esc(s.map_links?.openstreetmap)}" target="_blank" rel="noopener">OpenStreetMap</a>
          <a href="${esc(s.map_links?.google_maps)}" target="_blank" rel="noopener">Google Maps</a>
        </div>
        <div class="source-line">${observed ? `Observed ${observed} · ` : ""}Source: ${esc(s.source)}</div>
        <details>
          <summary>The place today &amp; what scholars said</summary>
          <p class="context">${esc(place.today)}</p>
          <ul class="scholars">${scholars}</ul>
        </details>
      </article>`;
    })
    .join("");
  $("#cards").innerHTML = html;
}

// ---------------------------------------------------------------------------
// Sign meters: 0 = "As Tamim found it", 1 = "As foretold". Thirds are zones, not a linear scale.
// ---------------------------------------------------------------------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ZONE = 1 / 3;

// Position within the first two zones from a reading; "foretold" is only shown when the fetcher says so.
function signPosition(siteId, v, ref) {
  if (v == null || Number.isNaN(v)) return null;
  if (siteId === "tabariyya") {
    const up = ref.upper ?? -208.8, low = ref.lower ?? -213.0, floor = ref.floor ?? -216.0;
    if (v >= low) return clamp((up - v) / (up - low), 0, 1) * ZONE;
    return ZONE + clamp((low - v) / (low - floor), 0, 0.99) * ZONE;
  }
  // Vegetation: ref.base = usual for this month, ref.strained = strain threshold, ref.bare = bare ground.
  const top = (ref.base ?? ref.strained) * 1.2;
  if (v >= ref.strained) return clamp((top - v) / (top - ref.strained), 0, 1) * ZONE;
  return ZONE + clamp((ref.strained - v) / (ref.strained - ref.bare), 0, 0.99) * ZONE;
}

function meterModel(site, data) {
  const m = site.metric || {};
  const code = statusCode(site);
  let ref, now, trail = [], unit = "";
  if (site.id === "tabariyya") {
    ref = { upper: site.thresholds?.upper_red_line_m, lower: site.thresholds?.lower_red_line_m, floor: site.thresholds?.valid_range_m?.[0] };
    now = m.value;
    const yearly = data.trends?.tabariyya_levels?.yearly || [];
    trail = yearly.slice(-10).map((r) => ({ label: `${r.year} low ${fmt(r.lowest_m)} m`, v: r.lowest_m }));
    const rl = site.thresholds?.record_low_m ?? -214.66;
    ref.recordLow = signPosition("tabariyya", rl, ref);
  } else if (site.id === "baysan") {
    const base = m.seasonal_baseline;
    ref = { base, strained: m.strained_below ?? (base ? base * 0.8 : m.threshold ?? 0.35), bare: m.bare_ndvi ?? 0.15 };
    now = m.value;
    trail = (site.seasonal_comparison || []).filter((r) => r.ndvi != null && r.year !== new Date(site.observed_on || Date.now()).getUTCFullYear())
      .map((r) => ({ label: `${MONTHS[r.month - 1]} ${r.year}: NDVI ${fmt(r.ndvi)}`, v: r.ndvi }));
  } else {
    const base = m.seasonal_baseline_pct;
    ref = { base, strained: m.strained_below_pct ?? (base ? base * 0.7 : 10), bare: 2 };
    now = m.irrigated_pct;
    unit = "%";
    trail = (site.seasonal_comparison || []).filter((r) => r.irrigated_fraction != null && r.year !== new Date(site.observed_on || Date.now()).getUTCFullYear())
      .map((r) => ({ label: `${MONTHS[r.month - 1]} ${r.year}: ${fmt(r.irrigated_fraction * 100, 0)}% irrigated`, v: r.irrigated_fraction * 100 }));
  }
  let pos = signPosition(site.id, now, ref);
  if (code === "foretold") pos = 5 / 6;
  return { code, pos, ref, unit, trail: trail.map((t) => ({ ...t, pos: signPosition(site.id, t.v, ref) })).filter((t) => t.pos != null) };
}

function meterHtml(site, data, { compact = false } = {}) {
  const mm = meterModel(site, data);
  if (mm.pos == null) return `<div class="meter meter-empty muted small">The meter appears after the first reading.</div>`;
  const pct = (p) => `${(p * 100).toFixed(1)}%`;
  const zoneIdx = mm.code === "foretold" ? 2 : mm.pos < ZONE ? 0 : 1;
  const trail = mm.trail.map((t) => `<span class="meter-trail" style="left:${pct(t.pos)}" title="${esc(t.label)}"></span>`).join("");
  const record = mm.ref.recordLow != null
    ? `<span class="meter-record" style="left:${pct(mm.ref.recordLow)}" title="Record low −214.66 m, November 2018"><span>2018 low</span></span>` : "";
  const label = `${esc(site.name_en)}: ${["As Tamim found it", "Under strain", "As foretold"][zoneIdx]}`;
  return `
    <div class="meter ${compact ? "meter-compact" : ""}" role="img" aria-label="${label}">
      <div class="meter-track">
        <span class="zone zone-0 ${zoneIdx === 0 ? "on" : ""}"></span><span class="zone zone-1 ${zoneIdx === 1 ? "on" : ""}"></span><span class="zone zone-2 ${zoneIdx === 2 ? "on" : ""}"></span>
        ${trail}${record}
        <span class="meter-dot" style="left:${pct(mm.pos)}"></span>
      </div>
      <div class="meter-scale"><span>As Tamim found it</span><span>Under strain</span><span>As foretold</span></div>
    </div>`;
}

function renderMeters(data) {
  const sites = data.sites.filter((s) => ["baysan", "tabariyya", "zughar"].includes(s.id));
  const codes = sites.map(statusCode);
  const yes = codes.every((c) => c === "normal" || c === "strained");
  const short = { baysan: "the palms of Baysan", tabariyya: "the lake of Tabariyya", zughar: "the spring of Zughar" };
  const strained = sites.filter((s) => statusCode(s) === "strained").map((s) => short[s.id]);
  const list = (a) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
  let head;
  if (codes.some((c) => c === "unknown")) head = "Some readings are not in yet. The meters below show what is known.";
  else if (yes) {
    head = "All three still answer yes: the palms bear fruit, the lake holds water, and Zughar's farms are irrigated.";
    if (strained.length) {
      const l = list(strained);
      head += ` ${l[0].toUpperCase()}${l.slice(1)} ${strained.length === 1 ? "is" : "are"} under strain this season.`;
    }
  } else head = "At least one place no longer answers yes after a full year of readings. See its card for the data.";
  $("#close-headline").textContent = head;
  $("#meters").innerHTML = sites
    .map((s) => `
      <div class="meter-card">
        <div class="meter-head"><span class="meter-name">${esc(s.name_en)}</span><span class="name-ar" lang="ar" dir="rtl">${esc(s.name_ar)}</span></div>
        <div class="meter-q">“${esc(dialogueFor(s.id)?.q_en.split(" … ").pop() || "")}”</div>
        ${meterHtml(s, data)}
        <div class="meter-now"><span class="pill pill-${codeLevel(statusCode(s))}">${statusIcon(codeLevel(statusCode(s)))}${esc(statusLabel(s))}</span> <span class="mono-val">${esc((s.metric?.display || "—").replace(/^-/, "−"))}</span></div>
      </div>`)
    .join("");
}

// ---------------------------------------------------------------------------
// Static texts: narration, dialogue, full text, Qur'an, Muslim 2937a, section 07
// ---------------------------------------------------------------------------
const quotePair = (en, ar, cite) =>
  `<blockquote class="qp-en">“${esc(en)}”${cite ? `<footer>${esc(cite)}</footer>` : ""}</blockquote><p class="qp-ar" lang="ar" dir="rtl">${esc(ar)}</p>`;

function renderTexts() {
  const names = { baysan: "The palms of Baysan", tabariyya: "The lake of Tabariyya", zughar: "The spring of Zughar", prophet: "The unlettered Prophet ﷺ" };
  $("#dialogue").innerHTML = TEXTS.dialogue
    .map((d, i) => `
      <div class="dlg ${d.id === "prophet" ? "dlg-history" : ""}">
        <div class="dlg-num">${i + 1}</div>
        <div class="dlg-body">
          <h4>${esc(names[d.id])}</h4>
          <div class="dlg-line"><span class="who">He asked</span><span class="en">“${esc(d.q_en)}”</span><span class="ar" lang="ar" dir="rtl">${esc(d.q_ar)}</span></div>
          <div class="dlg-line"><span class="who">They said</span><span class="en">“${esc(d.a_en)}”</span><span class="ar" lang="ar" dir="rtl">${esc(d.a_ar)}</span></div>
          ${d.f_en ? `<div class="dlg-line"><span class="who">He said</span><span class="en">“${esc(d.f_en)}”</span><span class="ar" lang="ar" dir="rtl">${esc(d.f_ar)}</span></div>` : ""}
          ${d.id === "prophet" ? `<p class="dlg-tag">Fulfilled in the Prophet's ﷺ lifetime: settled history, not tracked.</p>` : `<a class="dlg-tag" href="#card-${d.id}">See today's answer ↓</a>`}
        </div>
      </div>`)
    .join("");
  $("#affirm").innerHTML = `<span class="kicker">The Prophet ﷺ on Tamim's account</span>${quotePair(TEXTS.affirm.en, TEXTS.affirm.ar, "Sahih Muslim 2942a")}`;
  $("#full-en").textContent = TEXTS.full.en;
  $("#full-ar").textContent = TEXTS.full.ar;
  $("#ayah").innerHTML = `<p class="ayah-intro">Allah, Exalted is He, says:</p><p class="ayah-ar" lang="ar" dir="rtl">${esc(TEXTS.q7_187.ar)}</p><blockquote>${esc(TEXTS.q7_187.en)}<footer>al-A'raf 7:187 · Sahih International</footer></blockquote><p class="ayah-note">Knowledge of the Hour is with Allah alone. These meters predict nothing. They show, as honestly as public data allows, how the three places the Dajjal asked about are doing today, so that the narration is known and remembered.</p>`;
  $("#m2937").innerHTML = quotePair(TEXTS.m2937.en, TEXTS.m2937.ar, "Sahih Muslim 2937a");
  $("#taught").innerHTML = [
    { t: "Seek refuge in every prayer", q: TEXTS.m588, c: "Sahih Muslim 588a · from Abu Hurayrah (may Allah be pleased with him)" },
    { t: "Memorise the opening of al-Kahf", q: TEXTS.m809, c: "Sahih Muslim 809a · from Abu al-Darda' (may Allah be pleased with him)" },
  ].map((x) => `<figure class="taught-card"><h3>${esc(x.t)}</h3>${quotePair(x.q.en, x.q.ar, x.c)}</figure>`).join("");
}

// ---------------------------------------------------------------------------
// Hero: valley-floor profile from the Sea of Galilee to the Dead Sea
// ---------------------------------------------------------------------------
let terrainPromise = null;
function loadTerrainGrid() {
  terrainPromise ??= fetch("data/terrain.bin").then((r) => {
    if (!r.ok) throw new Error(`terrain HTTP ${r.status}`);
    return r.arrayBuffer();
  }).then((buf) => {
    const dv = new DataView(buf);
    const cols = dv.getUint16(0, true), rows = dv.getUint16(2, true);
    return { cols, rows, west: dv.getFloat32(4, true), south: dv.getFloat32(8, true), east: dv.getFloat32(12, true),
      north: dv.getFloat32(16, true), elev: new Int16Array(buf.slice(20, 20 + cols * rows * 2)) };
  });
  return terrainPromise;
}

// Approximate centre line of the rift floor, by latitude.
const RIFT_AXIS = [[33.05, 35.61], [32.85, 35.59], [32.6, 35.56], [32.2, 35.56], [31.8, 35.53], [31.4, 35.48], [31.0, 35.45], [30.85, 35.40]];
function riftLon(lat) {
  for (let i = 1; i < RIFT_AXIS.length; i++) {
    const [a, la] = RIFT_AXIS[i - 1], [b, lb] = RIFT_AXIS[i];
    if (lat <= a && lat >= b) return la + ((lat - a) / (b - a)) * (lb - la);
  }
  return 35.5;
}

let profileDrawn = false;
async function renderProfile(data) {
  const box = $("#profile");
  let T;
  try { T = await loadTerrainGrid(); } catch { box.closest(".profile").hidden = true; return; }
  const floor = [];
  for (let r = 0; r < T.rows; r++) {
    const lat = T.north - ((T.north - T.south) * r) / (T.rows - 1);
    const c0 = riftLon(lat);
    let m = Infinity;
    for (let c = 0; c < T.cols; c++) {
      const lon = T.west + ((T.east - T.west) * c) / (T.cols - 1);
      if (Math.abs(lon - c0) <= 0.1) m = Math.min(m, T.elev[r * T.cols + c]);
    }
    floor.push({ lat, e: m });
  }
  // light smoothing
  const sm = floor.map((p, i) => ({ lat: p.lat, e: (floor[Math.max(0, i - 1)].e + 2 * p.e + floor[Math.min(floor.length - 1, i + 1)].e) / 4 }));

  const W = Math.max(320, box.clientWidth || 1000), H = box.clientHeight || 170;
  const narrow = W < 640;
  const m = { l: 46, r: 12, t: narrow ? 58 : 30, b: 18 };
  const top = 150, bottom = -760;
  const X = (lat) => m.l + ((T.north - lat) / (T.north - T.south)) * (W - m.l - m.r);
  const Y = (e) => m.t + ((top - e) / (top - bottom)) * (H - m.t - m.b);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Elevation profile of the Jordan Rift floor from north to south, showing the Sea of Galilee around 210 m and the Dead Sea around 430 m below sea level" });

  // water bodies drawn as bowls below their surface (max depth ~45 m and ~300 m)
  const lake = data.sites.find((s) => s.id === "tabariyya");
  const lakeLevel = lake?.metric?.value ?? -212;
  const bowl = (lat0, lat1, surface, depth) => {
    const x0 = X(lat0), x1 = X(lat1), y = Y(surface), yb = Y(surface - depth);
    return svgEl("path", { class: "water", d: `M${x0},${y}L${x1},${y}C${x1 - (x1 - x0) * 0.15},${yb} ${x0 + (x1 - x0) * 0.15},${yb} ${x0},${y}Z` });
  };
  svg.append(bowl(32.89, 32.70, lakeLevel, 45));
  const deadSea = sm.filter((p) => p.lat < 31.78 && p.lat > 31.05 && p.e < -395);
  const dsLevel = deadSea.length ? Math.max(...deadSea.map((p) => p.e)) : -430;
  svg.append(bowl(31.77, 31.25, dsLevel, 300));

  const pts = sm.map((p) => `${X(p.lat).toFixed(1)},${Y(Math.max(p.e, bottom)).toFixed(1)}`);
  svg.append(svgEl("path", { class: "ground", d: `M${m.l},${H - m.b}L${pts.join("L")}L${W - m.r},${H - m.b}Z` }));
  const line = svgEl("path", { class: "ground-line", d: `M${pts.join("L")}` });
  svg.append(line);

  // sea level
  svg.append(svgEl("line", { class: "sea", x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0) }));
  svg.append(svgEl("text", { class: "sea-label", x: X(32.12), y: Y(0) - 6, "text-anchor": "middle" }, "SEA LEVEL"));
  for (const v of [0, -200, -400]) svg.append(svgEl("text", { class: "axis", x: m.l - 8, y: Y(v) + 3, "text-anchor": "end" }, `${v === 0 ? "0" : "−" + Math.abs(v)} m`));
  for (const la of [33, 32.5, 32, 31.5, 31]) svg.append(svgEl("text", { class: "axis", x: X(la), y: H - 2, "text-anchor": "middle" }, `${la.toFixed(1)}°N`));

  // site markers
  const floorAtLat = (lat) => sm.reduce((a, b) => (Math.abs(b.lat - lat) < Math.abs(a.lat - lat) ? b : a)).e;
  const at = (lat, lon) => {
    const r = Math.round(((T.north - lat) / (T.north - T.south)) * (T.rows - 1));
    const c = Math.round(((lon - T.west) / (T.east - T.west)) * (T.cols - 1));
    return T.elev[r * T.cols + c];
  };
  const sites = [
    { id: "tabariyya", name: "Tabariyya", lat: 32.82, e: lakeLevel },
    { id: "baysan", name: "Baysan", lat: 32.5, e: at(32.5, 35.5) },
    { id: "zughar", name: "Zughar", lat: 31.04, e: at(31.04, 35.48) },
    { id: null, name: "Dead Sea", lat: 31.5, e: dsLevel, note: "lowest land" },
  ];
  let lastX = -1e9, row = 0;
  sites.forEach((s, i) => {
    const xx = X(s.lat);
    row = xx - lastX < 90 ? 1 - row : 0;
    lastX = xx;
    const g = svgEl("g", { class: "marker", style: `animation-delay:${1400 + i * 160}ms` });
    const x = X(s.lat), y = s.id === "tabariyya" ? Y(s.e) : Y(floorAtLat(s.lat));
    const ly = m.t - 12 - (narrow && row === 0 && i < sites.length - 1 && X(sites[i + 1].lat) - x < 90 ? 28 : 0);
    g.append(svgEl("line", { class: "tick", x1: x, x2: x, y1: ly + 6, y2: y - 5 }));
    g.append(svgEl("circle", { class: "site-dot", cx: x, cy: y, r: 4.5 }));
    const anchor = x > W - 120 ? "end" : x < m.l + 60 ? "start" : "middle";
    g.append(svgEl("text", { class: "site-name", x, y: ly - 4, "text-anchor": anchor }, s.name));
    g.append(svgEl("text", { class: "site-elev", x, y: ly + 8, "text-anchor": anchor }, s.note ? s.note.toUpperCase() : `${Math.round(s.e)} m`.replace("-", "−")));
    svg.append(g);
  });

  box.innerHTML = "";
  box.append(svg);
  const len = line.getTotalLength?.() || 3000;
  line.style.setProperty("--len", Math.ceil(len));
  if (profileDrawn) line.style.animation = "none", line.style.strokeDashoffset = "0";
  profileDrawn = true;
}

// ---------------------------------------------------------------------------
// Tooltip
// ---------------------------------------------------------------------------
const tip = $("#tooltip");
function showTip(html, x, y) {
  tip.innerHTML = html;
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let left = x + 14, top = y - r.height - 10;
  if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
  if (top < 8) top = y + 16;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}
const hideTip = () => { tip.hidden = true; };

// ---------------------------------------------------------------------------
// Lake chart (hand-rolled SVG: tiny, no dependencies)
// ---------------------------------------------------------------------------
function lakeSeries(data) {
  const tr = data.trends?.tabariyya_levels || {};
  const monthly = (tr.monthly || []).filter((r) => r.month && r.mean_m != null);
  if (monthly.length >= 24) {
    return {
      kind: "monthly",
      points: monthly.map((r) => {
        const [y, m] = r.month.split("-").map(Number);
        return { t: y + (m - 0.5) / 12, label: `${MONTHS[m - 1]} ${y}`, hi: r.max_m, lo: r.min_m, mid: r.mean_m };
      }),
    };
  }
  return {
    kind: "yearly",
    points: (tr.yearly || []).map((r) => ({ t: r.year + 0.5, label: String(r.year), hi: r.highest_m, lo: r.lowest_m })),
  };
}

const animated = new Set();
function animateOnce(el) {
  el.classList.toggle("animate", !animated.has(el.id));
  animated.add(el.id);
}

function renderLakeChart(data) {
  const box = $("#lake-chart");
  box.innerHTML = "";
  animateOnce(box);
  const { kind, points } = lakeSeries(data);
  const lake = data.sites.find((s) => s.id === "tabariyya");
  const UPPER = data.trends?.tabariyya_levels?.upper_red_line_m ?? -208.8;
  const LOWER = data.trends?.tabariyya_levels?.lower_red_line_m ?? -213.0;
  const showUpper = $("#t-upper").checked, showLower = $("#t-lower").checked;

  if (!points.length) {
    box.innerHTML = `<div class="empty">No lake history yet.</div>`;
    return;
  }
  $("#lake-sub").textContent =
    kind === "monthly"
      ? "Monthly mean level, metres relative to sea level. Shaded band spans each month's lowest to highest daily reading."
      : "Each year's highest and lowest level, metres relative to sea level. Shaded band spans the range in between.";

  const W = Math.max(320, box.clientWidth || 800), H = W < 560 ? 300 : 340;
  const m = { l: 54, r: W < 560 ? 16 : 96, t: 16, b: 30 };
  const nowYear = new Date().getUTCFullYear();
  const x0 = 2012, x1 = Math.max(nowYear + 1, Math.ceil(points.at(-1).t));
  let lo = Math.min(...points.map((p) => p.lo)), hi = Math.max(...points.map((p) => p.hi));
  if (showUpper) hi = Math.max(hi, UPPER);
  if (showLower) lo = Math.min(lo, LOWER);
  if (lake?.metric?.value != null) { lo = Math.min(lo, lake.metric.value); hi = Math.max(hi, lake.metric.value); }
  lo = Math.floor(lo - 0.3); hi = Math.ceil(hi + 0.3);
  const X = (t) => m.l + ((t - x0) / (x1 - x0)) * (W - m.l - m.r);
  const Y = (v) => m.t + ((hi - v) / (hi - lo)) * (H - m.t - m.b);

  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Lake Tabariyya water level over time" });
  // grid + y axis
  const step = hi - lo > 8 ? 2 : 1;
  for (let v = Math.ceil(lo); v <= hi; v += step) {
    svg.append(svgEl("line", { class: "grid", x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }));
    svg.append(svgEl("text", { x: m.l - 8, y: Y(v) + 4, "text-anchor": "end" }, `${fmt(v, 0)} m`));
  }
  // x axis
  svg.append(svgEl("line", { class: "axis-line", x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b }));
  const xStep = W < 560 ? 3 : 2;
  for (let y = x0; y <= x1 - 1; y += xStep) {
    svg.append(svgEl("text", { x: X(y + 0.5), y: H - m.b + 18, "text-anchor": "middle" }, String(y)));
  }
  // missing early years note
  const first = points[0].t;
  if (first - x0 > 1 && W >= 560) {
    const cx = (X(x0) + X(Math.floor(first))) / 2;
    svg.append(svgEl("text", { class: "gap-note", x: cx, y: Y((hi + lo) / 2), "text-anchor": "middle" }, `${x0}–${Math.floor(first) - 1}`));
    svg.append(svgEl("text", { class: "gap-note", x: cx, y: Y((hi + lo) / 2) + 14, "text-anchor": "middle" }, "not yet loaded"));
  }
  // band
  const bandD =
    points.map((p, i) => `${i ? "L" : "M"}${X(p.t)},${Y(p.hi)}`).join("") +
    points.slice().reverse().map((p) => `L${X(p.t)},${Y(p.lo)}`).join("") + "Z";
  svg.append(svgEl("path", { class: "band", d: bandD }));
  // lines
  const line = (key, cls) => svgEl("path", { class: `line ${cls}`, d: points.map((p, i) => `${i ? "L" : "M"}${X(p.t)},${Y(p[key])}`).join("") });
  if (kind === "monthly") {
    svg.append(line("mid", ""));
  } else {
    svg.append(line("hi", ""));
    svg.append(line("lo", "line-lo"));
  }
  // reference lines
  const ref = (v, which, text) => {
    svg.append(svgEl("line", { class: `ref ref-${which}`, x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }));
    svg.append(svgEl("text", { class: `ref-label ref-label-${which}`, x: m.l + 6, y: Y(v) + (which === "upper" ? -6 : 14), "text-anchor": "start" }, text));
  };
  if (showUpper) ref(UPPER, "upper", "Upper Red Line −208.8");
  if (showLower) ref(LOWER, "lower", "Lower Red Line −213.0");

  // latest reading
  let nowPt = null;
  if (lake?.metric?.value != null && lake.observed_on) {
    const d = new Date(`${lake.observed_on}T00:00:00Z`);
    const t = d.getUTCFullYear() + (d - Date.UTC(d.getUTCFullYear(), 0, 1)) / (365.25 * 864e5);
    nowPt = { t, v: lake.metric.value, date: lake.observed_on };
    svg.append(svgEl("circle", { class: "now", cx: X(t), cy: Y(nowPt.v), r: 5 }));
  }

  if (kind === "yearly" && W >= 560) {
    const last = points.at(-1);
    const lx = Math.max(X(last.t), nowPt ? X(nowPt.t) + 4 : 0) + 10;
    svg.append(svgEl("text", { class: "series-label", x: lx, y: Y(last.hi) + 4 }, "Yearly high"));
    svg.append(svgEl("text", { class: "series-label", x: lx, y: Math.max(Y(last.lo), Y(last.hi) + 14) + 4 }, "Yearly low"));
  }

  // hover layer
  const cross = svgEl("line", { class: "crosshair", y1: m.t, y2: H - m.b, visibility: "hidden" });
  const dHi = svgEl("circle", { class: "dot", r: 4.5, visibility: "hidden" });
  const dLo = svgEl("circle", { class: "dot", r: 4.5, visibility: "hidden" });
  svg.append(cross, dHi, dLo);
  const hit = svgEl("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: "transparent" });
  svg.append(hit);
  const onMove = (ev) => {
    const rect = svg.getBoundingClientRect();
    const sx = ((ev.clientX - rect.left) / rect.width) * W;
    let best = points[0];
    for (const p of points) if (Math.abs(X(p.t) - sx) < Math.abs(X(best.t) - sx)) best = p;
    const px = X(best.t);
    cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.setAttribute("visibility", "visible");
    const a = kind === "monthly" ? "mid" : "hi";
    dHi.setAttribute("cx", px); dHi.setAttribute("cy", Y(best[a])); dHi.setAttribute("visibility", "visible");
    dLo.setAttribute("cx", px); dLo.setAttribute("cy", Y(best.lo)); dLo.setAttribute("visibility", kind === "monthly" ? "hidden" : "visible");
    let html = `<b>${esc(best.label)}</b><br>`;
    html += kind === "monthly"
      ? `Mean ${fmt(best.mid)} m<br>Range ${fmt(best.lo)} to ${fmt(best.hi)} m`
      : `Highest ${fmt(best.hi)} m<br>Lowest ${fmt(best.lo)} m`;
    if (nowPt && Math.floor(nowPt.t) === Math.floor(best.t)) html += `<br>Latest ${fmt(nowPt.v)} m (${esc(fmtDate(nowPt.date))})`;
    showTip(html, ev.clientX, ev.clientY);
  };
  const onLeave = () => {
    cross.setAttribute("visibility", "hidden"); dHi.setAttribute("visibility", "hidden"); dLo.setAttribute("visibility", "hidden");
    hideTip();
  };
  hit.addEventListener("pointermove", onMove);
  hit.addEventListener("pointerleave", onLeave);
  box.append(svg);

  const legend = document.createElement("div");
  legend.className = "chart-legend";
  legend.innerHTML =
    (kind === "monthly"
      ? `<span><i style="background:var(--lake)"></i>Monthly mean</span>`
      : `<span><i style="background:var(--lake)"></i>Yearly high and low</span>`) +
    `<span><i style="background:var(--lake-band)"></i>Range</span>` +
    (nowPt ? `<span><i style="border:2px solid var(--lake);border-radius:50%;width:10px"></i>Latest reading ${fmt(nowPt.v)} m</span>` : "");
  box.append(legend);

  // table view
  $("#lake-table").innerHTML =
    `<table><thead><tr><th>${kind === "monthly" ? "Month" : "Year"}</th>${kind === "monthly" ? "<th>Mean (m)</th>" : ""}<th>Highest (m)</th><th>Lowest (m)</th></tr></thead><tbody>` +
    points.map((p) => `<tr><td>${esc(p.label)}</td>${kind === "monthly" ? `<td>${fmt(p.mid)}</td>` : ""}<td>${fmt(p.hi)}</td><td>${fmt(p.lo)}</td></tr>`).join("") +
    `</tbody></table>`;
}

// ---------------------------------------------------------------------------
// Seasonal comparison bars
// ---------------------------------------------------------------------------
function renderSeasonal(data) {
  const byId = Object.fromEntries(data.sites.map((s) => [s.id, s]));
  const monthIdx = (() => {
    for (const s of data.sites) for (const r of s.seasonal_comparison || []) return r.month - 1;
    const g = data.generated_at ? new Date(data.generated_at) : new Date();
    return g.getUTCMonth();
  })();
  $("#season-sub").textContent = `${MONTHS[monthIdx]} readings for each recent year, so this year's value is compared with the same season.`;

  barChart($("#bars-baysan"), byId.baysan, {
    title: "Do the palms of Baysan bear fruit?",
    sub: `Orchard greenness (mean NDVI) in ${MONTHS[monthIdx]}. Dashed line: under strain below this, 80% of the usual for the month.`,
    value: (r) => r.ndvi,
    format: (v) => fmt(v),
    ref: byId.baysan?.metric?.strained_below ?? byId.baysan?.metric?.threshold ?? 0.35,
    max: 0.8,
  });
  barChart($("#bars-zughar"), byId.zughar, {
    title: "Do the people of Zughar farm with its water?",
    sub: `Share of the Ghor al-Safi farm belt with irrigated vegetation in ${MONTHS[monthIdx]}.`,
    value: (r) => (r.irrigated_fraction == null ? null : r.irrigated_fraction * 100),
    format: (v) => `${fmt(v, 0)}%`,
    extra: (r) => [r.ndvi != null ? `NDVI ${fmt(r.ndvi)}` : null, r.ndwi != null ? `NDWI ${fmt(r.ndwi)}` : null].filter(Boolean).join(" · "),
    max: 100,
  });
}

function barChart(fig, site, opt) {
  fig.innerHTML = `<figcaption>${esc(opt.title)}<span class="muted">${esc(opt.sub)}</span></figcaption>`;
  animateOnce(fig);
  const rows = (site?.seasonal_comparison || []).filter((r) => opt.value(r) != null).sort((a, b) => a.year - b.year);
  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "Seasonal bars appear after the fetcher stores its first satellite readings for this site.";
    fig.append(empty);
    return;
  }
  const W = Math.max(280, fig.clientWidth || 480), H = 200;
  const m = { l: 8, r: 8, t: 22, b: 26 };
  const vmax = Math.max(opt.max ? Math.min(opt.max, Math.max(...rows.map(opt.value)) * 1.25) : 0, ...rows.map(opt.value), opt.ref ?? 0) || 1;
  const n = rows.length;
  const slot = (W - m.l - m.r) / n;
  const bw = Math.min(56, slot - 2 - slot * 0.25);
  const Y = (v) => H - m.b - (v / vmax) * (H - m.t - m.b);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${opt.title} by year` });
  svg.append(svgEl("line", { class: "axis-line", x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b }));
  const thisYear = Math.max(...rows.map((r) => r.year));
  rows.forEach((r, i) => {
    const v = opt.value(r);
    const cx = m.l + slot * i + slot / 2;
    const y = Y(v), h = Math.max(2, H - m.b - y);
    const rad = Math.min(4, bw / 2, h);
    // bar with rounded top, square baseline
    const x = cx - bw / 2, yb = H - m.b;
    const d = `M${x},${yb}V${yb - h + rad}Q${x},${yb - h} ${x + rad},${yb - h}H${x + bw - rad}Q${x + bw},${yb - h} ${x + bw},${yb - h + rad}V${yb}Z`;
    const bar = svgEl("path", { class: `bar ${r.year === thisYear ? "bar-now" : ""}`, d, style: `animation-delay:${i * 70}ms` });
    svg.append(bar);
    if (r.year === thisYear || n <= 6) svg.append(svgEl("text", { class: "value", x: cx, y: y - 6, "text-anchor": "middle" }, opt.format(v)));
    svg.append(svgEl("text", { x: cx, y: H - m.b + 17, "text-anchor": "middle" }, String(r.year)));
    const hit = svgEl("rect", { class: "bar-hit", x: cx - slot / 2, y: m.t - 10, width: slot, height: H - m.t - m.b + 10 });
    hit.addEventListener("pointermove", (ev) => {
      bar.classList.add("hover");
      const ex = opt.extra ? opt.extra(r) : "";
      showTip(`<b>${MONTHS[r.month - 1]} ${r.year}</b><br>${esc(opt.format(v))}${ex ? `<br>${esc(ex)}` : ""}`, ev.clientX, ev.clientY);
    });
    hit.addEventListener("pointerleave", () => { bar.classList.remove("hover"); hideTip(); });
    svg.append(hit);
  });
  if (opt.ref != null && opt.ref <= vmax) {
    svg.append(svgEl("line", { class: "ref", x1: m.l, x2: W - m.r, y1: Y(opt.ref), y2: Y(opt.ref) }));
  }
  fig.append(svg);
}

// ---------------------------------------------------------------------------
// 3D relief (loaded lazily so cards and charts paint first)
// ---------------------------------------------------------------------------
async function initRelief() {
  const host = $("#relief");
  try {
    const mod = await import("./terrain.js");
    relief = await mod.createRelief(host, {
      terrainUrl: "data/terrain.bin",
      onSelect: (id) => {
        const card = document.getElementById(`card-${id}`);
        if (!card) return;
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.classList.add("highlight");
        setTimeout(() => card.classList.remove("highlight"), 1600);
      },
    });
    if (state.data) relief.update(state.data.sites);
    $("#reset-view").addEventListener("click", () => relief.resetView());
  } catch (e) {
    console.error(e);
    host.querySelector(".relief-fallback").textContent =
      "The 3D view needs WebGL, which is not available in this browser. All site data is still shown in the cards above.";
    $("#reset-view").hidden = true;
  }
}

async function initLocator() {
  const box = $("#locator");
  try {
    const mod = await import("./globe.js");
    await mod.createLocator(box, { textureUrl: "data/globe.png", bbox: [35.1, 30.85, 36.0, 33.05], focus: [31.9, 35.5] });
  } catch (e) {
    console.error(e);
    box.remove();
  }
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
$("#refresh").addEventListener("click", () => refresh(true));
$("#t-upper").addEventListener("change", () => state.data && renderLakeChart(state.data));
$("#t-lower").addEventListener("change", () => state.data && renderLakeChart(state.data));
let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (state.data) { renderLakeChart(state.data); renderSeasonal(state.data); renderProfile(state.data); } }, 150);
});

renderTexts();
$("#cards").innerHTML = '<div class="card skeleton"></div><div class="card skeleton"></div><div class="card skeleton"></div>';
refresh(false);
initRelief();
initLocator();
