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

  // Labels are HTML laid over the map (always crisp, same size at every zoom), placed each frame
  // and thinned so they never overlap: the event being read first, then towns, areas, regions, seas.
  const labelLayer = document.createElement("div");
  labelLayer.className = "emap-labels";
  labelLayer.setAttribute("aria-hidden", "true");
  root.appendChild(labelLayer);
  const labels = [];
  const addLabel = (x, y, html, cls, prio, place = null) => {
    const d = document.createElement("div");
    d.className = `emap-l ${cls}`;
    d.innerHTML = html;
    labelLayer.appendChild(d);
    labels.push({ d, x, y, prio, place, w: 0, h: 0 });
  };
  const escH = (t) => String(t).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  for (const r of REGION_LABELS) {
    const [x, y] = project(r.lon, r.lat);
    addLabel(x, y, `${escH(r.en)}<span lang="ar" dir="rtl">${r.ar}</span>`, "emap-l-region", 6);
  }
  for (const sl of SEA_LABELS) {
    const [x, y] = project(sl.lon, sl.lat);
    addLabel(x, y, escH(sl.en), "emap-l-sea", 7);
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
    const prio = { exact: 2, town: 2, area: 3, region: 4, candidates: 3, river: 4 }[p.precision] ?? 4;
    const label = (x, y, text, cls = "") => addLabel(x, y, escH(text), `emap-l-place ${cls}`, prio, p.id);
    if (p.precision === "candidates") {
      const pts = p.candidates.map((c) => project(c.coordinates[0], c.coordinates[1]));
      placePoints[p.id] = pts;
      el("line", { x1: pts[0][0], y1: pts[0][1], x2: pts[1][0], y2: pts[1][1], class: "emap-cand-line" }, g);
      pts.forEach(([x, y], i) => {
        el("circle", { cx: x, cy: y, class: "emap-cand", "data-px": 5 }, g);
        label(x, y, `${p.candidates[i].label}?`, "emap-l-cand");
      });
    } else if (p.precision === "river") {
      // A river named without a spot: draw its course; the label sits at the middle vertex.
      const pts = p.geometry.coordinates.map(([lon, lat]) => project(lon, lat));
      placePoints[p.id] = pts;
      el("polyline", { points: pts.map((q) => q.join(",")).join(" "), class: "emap-river-hit" }, g);
      el("polyline", { points: pts.map((q) => q.join(",")).join(" "), class: "emap-river" }, g);
      const [mx, my] = pts[Math.floor(pts.length / 2)];
      label(mx, my, p.short || p.name_en);
    } else {
      const [lon, lat] = p.geometry.coordinates;
      const [x, y] = project(lon, lat);
      placePoints[p.id] = [[x, y]];
      if (p.precision === "region") {
        el("circle", { cx: x, cy: y, r: kmToPx(p.radius_km, lat), class: "emap-region", fill: "url(#emap-region)" }, g);
      } else if (p.precision === "area") {
        el("circle", { cx: x, cy: y, r: kmToPx(p.radius_km || 5, lat), class: "emap-area" }, g);
        el("circle", { cx: x, cy: y, class: "emap-area-min", "data-px": 3 }, g);
      } else {
        el("circle", { cx: x, cy: y, class: "emap-dot", "data-px": 4.5 }, g);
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
    // marker sizes in screen pixels, set as attributes so every browser draws them
    for (const c of svg.querySelectorAll("circle[data-px]")) {
      const grow = c.closest(".is-active") ? 1.5 : 1;
      c.setAttribute("r", (Number(c.dataset.px) * grow) / k);
    }
    placeLabels(v, k);
  };
  const placeLabels = (v, k) => {
    const W = root.clientWidth, H = root.clientHeight;
    const taken = [];
    const order = labels.slice().sort((a, b) => rank(a) - rank(b));
    for (const L of order) {
      const sx = (L.x - v[0]) * k, sy = (L.y - v[1]) * k;
      const unusedPlace = L.place && placeNodes[L.place]?.classList.contains("is-unused");
      if (!L.w) { L.w = L.d.offsetWidth; L.h = L.d.offsetHeight; }
      const centred = !L.place;
      const x0 = centred ? sx - L.w / 2 : sx + 7, y0 = centred ? sy - L.h / 2 : sy - L.h / 2;
      const box = [x0 - 2, y0 - 1, x0 + L.w + 2, y0 + L.h + 1];
      const inside = box[0] >= 0 && box[1] >= 0 && box[2] <= W && box[3] <= H;
      const free = !taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
      const show = !unusedPlace && inside && free && L.w > 0;
      L.d.style.transform = `translate(${x0}px, ${y0}px)`;
      L.d.classList.toggle("is-on", show);
      L.d.classList.toggle("is-active", !!L.place && L.place in activePlaces);
      if (show) taken.push(box);
    }
  };
  const rank = (L) => (L.place && L.place in activePlaces ? 0 : L.prio);
  let activePlaces = {};
  const fit = (box) => {
    // expand box to the container's aspect ratio
    const ar = (root.clientWidth || 1) / (root.clientHeight || 1);
    let [x, y, w, h] = box;
    if (w / h > ar) { const nh = w / ar; y -= (nh - h) / 2; h = nh; } else { const nw = h * ar; x -= (nw - w) / 2; w = nw; }
    return [x, y, w, h];
  };
  // Keep the view on the relief image: shrink to fit inside it, then slide back in from any edge.
  const clamp = ([x, y, w, h]) => {
    const R = region;
    const s = Math.min(1, R.w / w, R.h / h);
    const cx = x + w / 2, cy = y + h / 2;
    w *= s; h *= s;
    x = Math.min(Math.max(cx - w / 2, R.x), R.x + R.w - w);
    y = Math.min(Math.max(cy - h / 2, R.y), R.y + R.h - h);
    return [x, y, w, h];
  };
  const animateTo = (target) => {
    target = clamp(target);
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
      if (p?.radius_km && p.geometry?.type === "Point") {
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

  view = clamp(fit(full));
  applyView(view);
  new ResizeObserver(() => { view = clamp(fit(view)); applyView(view); }).observe(root);
  document.fonts?.ready.then(() => { labels.forEach((L) => { L.w = 0; }); applyView(view); });

  // ---- state
  let active = null;
  let anyPlace = true;
  let emptyHint = "";
  // A note over the map says so plainly when the text being read, or every text shown, names no place.
  const note = document.createElement("p");
  note.className = "emap-note";
  note.hidden = true;
  root.appendChild(note);
  const updateNote = (hasPlace) => {
    const msg = !anyPlace ? `None of the events now shown names a place, so nothing is marked on the map.${emptyHint ? " " + emptyHint : ""}`
      : active && !hasPlace ? "No place is named in this text." : "";
    note.innerHTML = msg;
    note.hidden = !msg;
  };
  const setVisible = (eventIds, { hint = "" } = {}) => {
    const used = new Set(data.events.filter((e) => eventIds.has(e.id)).flatMap((e) => [...e.places, e.route_from].filter(Boolean)));
    for (const [id, g] of Object.entries(placeNodes)) g.classList.toggle("is-unused", !used.has(id));
    anyPlace = used.size > 0;
    emptyHint = hint;
    updateNote(root.classList.contains("has-active"));
    applyView(view);
  };
  const setActive = (eventId, { zoom = true } = {}) => {
    if (eventId === active) return;
    active = eventId;
    const e = data.events.find((x) => x.id === eventId);
    const ids = e ? [...e.places, e.route_from].filter(Boolean) : [];
    for (const [id, g] of Object.entries(placeNodes)) g.classList.toggle("is-active", ids.includes(id));
    activePlaces = Object.fromEntries(ids.map((id) => [id, true]));
    for (const [id, g] of Object.entries(routeNodes)) g.classList.toggle("is-active", id === eventId);
    root.classList.toggle("has-active", ids.length > 0);
    const cap = root.parentElement.querySelector(".emap-caption");
    if (cap) cap.textContent = e ? e.title_en : "";
    updateNote(ids.length > 0);
    applyView(view);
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
