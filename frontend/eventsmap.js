// The events map: a borderless relief of al-Sham, al-Hijaz and al-'Iraq with the places the texts name.
// Everything is placed in one coordinate system: Web Mercator "world pixels" at zoom map.json.z_base.
// Places are drawn with the precision the text gives (town, area, region, two candidates); routes are
// narrative order only, drawn as soft arcs, never as paths.

const SVGNS = "http://www.w3.org/2000/svg";
const KM = 1000;

function el(name, attrs = {}, parent) {
  const n = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

const REGION_LABELS = [
  { en: "al-Sham", ar: "الشام", lon: 37.6, lat: 34.9 },
  { en: "al-Hijaz", ar: "الحجاز", lon: 38.3, lat: 25.6 },
  { en: "al-'Iraq", ar: "العراق", lon: 44.6, lat: 32.4 },
  { en: "Bilad al-Rum", ar: "بلاد الروم", lon: 32.5, lat: 39.0 },
  { en: "Jazirat al-'Arab", ar: "جزيرة العرب", lon: 44.5, lat: 24.0 },
];
const SEA_LABELS = [
  { en: "Mediterranean", lon: 31.0, lat: 33.4 },
  { en: "Red Sea", lon: 37.6, lat: 22.2, rotate: 56 },
  { en: "the Gulf", lon: 51.0, lat: 26.6, rotate: -38 },
];

export async function createMap(root, data, { onPick } = {}) {
  const meta = await fetch("data/map.json").then((r) => r.json());
  const Z = meta.z_base;
  const project = (lon, lat) => {
    const n = 256 * 2 ** Z;
    return [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n];
  };
  const kmToPx = (km, lat) => km * KM * 256 * 2 ** Z / (40075016.686 * Math.cos(lat * Math.PI / 180));
  const region = meta.layers.find((l) => l.id === "region");

  root.innerHTML = "";
  const svg = el("svg", { class: "emap-svg", role: "img", "aria-label": "Relief map of al-Sham, al-Hijaz and al-'Iraq with the places named in the narrations. No borders are drawn." }, root);
  const defs = el("defs", {}, svg);
  const grad = el("radialGradient", { id: "emap-region" }, defs);
  el("stop", { offset: "0%", "stop-color": "currentColor", "stop-opacity": ".28" }, grad);
  el("stop", { offset: "100%", "stop-color": "currentColor", "stop-opacity": "0" }, grad);
  const arrow = el("marker", { id: "emap-arrow", viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" }, defs);
  el("path", { d: "M0,0 L10,5 L0,10 z", class: "emap-arrowhead" }, arrow);

  // relief images: the region, then sharper insets
  const imgs = [];
  const dark = matchMedia("(prefers-color-scheme: dark)");
  for (const l of meta.layers) {
    imgs.push([l, el("image", { x: l.x, y: l.y, width: l.w, height: l.h, preserveAspectRatio: "none", class: `emap-img emap-img-${l.id}` }, svg)]);
  }
  const setTheme = () => imgs.forEach(([l, im]) => im.setAttribute("href", `data/map-${l.id}-${dark.matches ? "dark" : "light"}.webp`));
  setTheme();
  dark.addEventListener?.("change", setTheme);

  const gLabels = el("g", { class: "emap-labels" }, svg);
  for (const r of REGION_LABELS) {
    const [x, y] = project(r.lon, r.lat);
    const t = el("text", { x, y, class: "emap-region-label" }, gLabels);
    t.textContent = r.en;
    const a = el("text", { x, y, dy: "1.25em", class: "emap-region-label emap-ar" }, gLabels);
    a.textContent = r.ar;
  }
  for (const s of SEA_LABELS) {
    const [x, y] = project(s.lon, s.lat);
    const t = el("text", { x, y, class: "emap-sea-label", transform: s.rotate ? `rotate(${s.rotate} ${x} ${y})` : null }, gLabels);
    t.textContent = s.en;
  }

  const gRoutes = el("g", { class: "emap-routes" }, svg);
  const gPlaces = el("g", { class: "emap-places" }, svg);

  // ---- places
  const P = Object.fromEntries(data.places.map((p) => [p.id, p]));
  const placeNodes = {};
  const placePoints = {};   // id -> list of [x, y] (two for candidates)
  for (const p of data.places) {
    if (p.precision === "none") continue;
    const g = el("g", { class: `emap-place prec-${p.precision}`, "data-place": p.id, tabindex: "0", role: "button", "aria-label": `${p.name_en}: ${p.locator}` }, gPlaces);
    const label = (x, y, text, cls = "") => {
      const t = el("text", { x, y, class: `emap-label ${cls}` }, g);
      t.textContent = text;
      return t;
    };
    if (p.precision === "candidates") {
      const pts = p.candidates.map((c) => project(c.coordinates[0], c.coordinates[1]));
      placePoints[p.id] = pts;
      el("line", { x1: pts[0][0], y1: pts[0][1], x2: pts[1][0], y2: pts[1][1], class: "emap-cand-line" }, g);
      pts.forEach(([x, y], i) => {
        el("circle", { cx: x, cy: y, class: "emap-cand" }, g);
        label(x, y, `${p.candidates[i].label}?`, "emap-label-cand");
      });
    } else {
      const [lon, lat] = p.geometry.coordinates;
      const [x, y] = project(lon, lat);
      placePoints[p.id] = [[x, y]];
      if (p.precision === "region") {
        el("circle", { cx: x, cy: y, r: kmToPx(p.radius_km, lat), class: "emap-region", fill: "url(#emap-region)" }, g);
      } else if (p.precision === "area") {
        el("circle", { cx: x, cy: y, r: kmToPx(p.radius_km || 5, lat), class: "emap-area" }, g);
        el("circle", { cx: x, cy: y, class: "emap-area-min" }, g);
      } else {
        el("circle", { cx: x, cy: y, class: "emap-dot" }, g);
      }
      label(x, y, p.short || p.name_en);
    }
    placeNodes[p.id] = g;
  }

  // ---- routes (narrative movement only)
  const routeNodes = {};
  for (const e of data.events) {
    if (!e.route_from || !e.places.length) continue;
    const [from] = placePoints[e.route_from] || [];
    const targets = e.places.filter((id) => id !== e.route_from).flatMap((id) => placePoints[id] || []);
    if (!from || !targets.length) continue;
    const g = el("g", { class: "emap-route", "data-event": e.id }, gRoutes);
    for (const to of targets) {
      const [x1, y1] = from, [x2, y2] = to;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const dx = x2 - x1, dy = y2 - y1;
      const bend = 0.22;
      el("path", { d: `M${x1},${y1} Q${mx - dy * bend},${my + dx * bend} ${x2},${y2}`, "marker-end": "url(#emap-arrow)", pathLength: "100" }, g);
    }
    routeNodes[e.id] = g;
  }

  // ---- view and zoom
  const full = (() => {
    const [x0, y0] = project(28.0, 42.0), [x1, y1] = project(50.5, 20.3);
    return [x0, y0, x1 - x0, y1 - y0];
  })();
  let view = full.slice();
  let anim = 0;
  const applyView = (v) => {
    svg.setAttribute("viewBox", v.join(" "));
    const k = root.clientWidth / v[2] || 1;
    svg.style.setProperty("--k", k);
    svg.classList.toggle("is-zoomed", k > 1.4);
  };
  const fit = (box) => {
    // expand box to the container's aspect ratio
    const ar = (root.clientWidth || 1) / (root.clientHeight || 1);
    let [x, y, w, h] = box;
    if (w / h > ar) { const nh = w / ar; y -= (nh - h) / 2; h = nh; } else { const nw = h * ar; x -= (nw - w) / 2; w = nw; }
    return [x, y, w, h];
  };
  const animateTo = (target) => {
    cancelAnimationFrame(anim);
    const from = view.slice();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now(), dur = reduce ? 1 : 650;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const q = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      view = from.map((v, i) => v + (target[i] - v) * q);
      applyView(view);
      if (p < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  };
  const boxFor = (ids, extra = []) => {
    const pts = [...ids.flatMap((id) => placePoints[id] || []), ...extra];
    if (!pts.length) return null;
    let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0]));
    let y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
    // include area/region radii
    for (const id of ids) {
      const p = P[id];
      if (p?.radius_km && p.geometry) {
        const r = kmToPx(p.radius_km, p.geometry.coordinates[1]);
        const [cx, cy] = placePoints[id][0];
        x0 = Math.min(x0, cx - r); x1 = Math.max(x1, cx + r); y0 = Math.min(y0, cy - r); y1 = Math.max(y1, cy + r);
      }
    }
    const minSpan = 150; // about 1.6° of longitude
    const w = Math.max(x1 - x0, minSpan), h = Math.max(y1 - y0, minSpan * 0.6);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    // padding, with extra room on the right where labels are drawn
    const pad = 1.5;
    return fit([cx - w * pad / 2, cy - h * pad / 2, w * pad + w * 0.3, h * pad]);
  };

  applyView(fit(full));
  view = fit(full);
  new ResizeObserver(() => applyView(view)).observe(root);

  // ---- state
  let active = null;
  const setVisible = (eventIds) => {
    const used = new Set(data.events.filter((e) => eventIds.has(e.id)).flatMap((e) => [...e.places, e.route_from].filter(Boolean)));
    for (const [id, g] of Object.entries(placeNodes)) g.classList.toggle("is-unused", !used.has(id));
  };
  const setActive = (eventId, { zoom = true } = {}) => {
    if (eventId === active) return;
    active = eventId;
    const e = data.events.find((x) => x.id === eventId);
    const ids = e ? [...e.places, e.route_from].filter(Boolean) : [];
    for (const [id, g] of Object.entries(placeNodes)) g.classList.toggle("is-active", ids.includes(id));
    for (const [id, g] of Object.entries(routeNodes)) g.classList.toggle("is-active", id === eventId);
    root.classList.toggle("has-active", ids.length > 0);
    const cap = root.parentElement.querySelector(".emap-caption");
    if (cap) cap.textContent = e ? (ids.length ? e.title_en : `${e.title_en}: no place is named in this text`) : "";
    if (zoom && ids.length) {
      const b = boxFor(ids);
      if (b) animateTo(b);
    }
  };
  const showAll = () => animateTo(fit(full));

  // click a place: list its events
  gPlaces.addEventListener("click", (ev) => {
    const g = ev.target.closest("[data-place]");
    if (g) onPick?.(g.dataset.place);
  });
  gPlaces.addEventListener("keydown", (ev) => {
    const g = ev.target.closest("[data-place]");
    if (g && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); onPick?.(g.dataset.place); }
  });

  return { setActive, setVisible, showAll };
}
