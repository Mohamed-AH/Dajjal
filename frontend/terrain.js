// 3D relief of the Jordan Rift (Sea of Galilee to the Dead Sea) with markers for the three sites.
// Renders on demand only (when the camera moves or data changes) to stay light on battery.
import {
  Scene, PerspectiveCamera, WebGLRenderer, BufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial,
  MeshBasicMaterial, HemisphereLight, DirectionalLight, Color, Vector3, CylinderGeometry, SphereGeometry,
  RingGeometry, Group, SRGBColorSpace, DoubleSide, OrbitControls, Line, LineDashedMaterial, Float32BufferAttribute,
} from "three";

const EXAG = 6;            // vertical exaggeration
const KM_PER_DEG_LAT = 111.0;
const STATUS_COLORS = { green: "#0aac23", amber: "#f2a600", unknown: "#9a9a9a" };

// Hypsometric tints: [elevation m, colour]
const RAMP = [
  [-460, "#c9b48f"], [-300, "#d8c49b"], [-150, "#cdbd8e"], [0, "#b9b27f"],
  [250, "#a3a36d"], [500, "#9a8a62"], [800, "#8b7559"], [1100, "#b8aa98"], [1400, "#e6e0d6"],
];
// Nearby towns, water bodies and directions, for orientation. Sites themselves are pins.
const PLACES = [
  { text: "Tiberias", lat: 32.79, lon: 35.53, kind: "city" },
  { text: "Nazareth", lat: 32.70, lon: 35.30, kind: "city" },
  { text: "Irbid", lat: 32.55, lon: 35.85, kind: "city" },
  { text: "Amman", lat: 31.95, lon: 35.93, kind: "city" },
  { text: "Jerusalem", lat: 31.78, lon: 35.22, kind: "city" },
  { text: "Jericho", lat: 31.86, lon: 35.46, kind: "city" },
  { text: "Salt", lat: 32.04, lon: 35.73, kind: "city" },
  { text: "Karak", lat: 31.18, lon: 35.70, kind: "city" },
  { text: "Sea of Galilee", lat: 32.86, lon: 35.60, kind: "water", lift: -180 },
  { text: "Jordan River", lat: 32.22, lon: 35.56, kind: "water" },
  { text: "Dead Sea", lat: 31.55, lon: 35.49, kind: "water", lift: -380 },
  { text: "Yarmouk River", lat: 32.68, lon: 35.72, kind: "water" },
  { text: "← Mediterranean Sea, ~50 km", lat: 32.62, lon: 35.13, kind: "edge" },
  { text: "Golan Heights ↑", lat: 33.0, lon: 35.75, kind: "edge" },
  { text: "Wadi Araba & Gulf of Aqaba ↓", lat: 30.9, lon: 35.42, kind: "edge" },
];
const WATER = new Color("#2f7fc4");

export function distanceKm([lat1, lon1], [lat2, lon2]) {
  const R = 6371, rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const WATER_DEEP = new Color("#1f5f9c");

function rampColor(e, out) {
  for (let i = 1; i < RAMP.length; i++) {
    if (e <= RAMP[i][0] || i === RAMP.length - 1) {
      const [e0, c0] = RAMP[i - 1], [e1, c1] = RAMP[i];
      const t = Math.min(1, Math.max(0, (e - e0) / (e1 - e0)));
      return out.set(c0).lerp(new Color(c1), t);
    }
  }
  return out.set(RAMP[0][1]);
}

async function loadTerrain(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`terrain HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  const cols = dv.getUint16(0, true), rows = dv.getUint16(2, true);
  const west = dv.getFloat32(4, true), south = dv.getFloat32(8, true), east = dv.getFloat32(12, true), north = dv.getFloat32(16, true);
  const elev = new Int16Array(buf.slice(20, 20 + cols * rows * 2));
  return { cols, rows, west, south, east, north, elev };
}

function isWater(lat, lon, e) {
  // Lake Kinneret: flat surface around −210 m inside its basin.
  if (lat > 32.69 && lat < 32.92 && lon > 35.50 && lon < 35.67 && e <= -204) return true;
  // Dead Sea (north basin) and the southern evaporation ponds.
  if (lat > 30.98 && lat < 31.80 && e <= -395) return true;
  return false;
}

export async function createRelief(host, { terrainUrl, onSelect }) {
  const canvasProbe = document.createElement("canvas");
  if (!(canvasProbe.getContext("webgl2") || canvasProbe.getContext("webgl"))) throw new Error("WebGL unavailable");

  const T = await loadTerrain(terrainUrl);
  const midLat = (T.north + T.south) / 2;
  const kmPerDegLon = KM_PER_DEG_LAT * Math.cos((midLat * Math.PI) / 180);
  const cLon = (T.west + T.east) / 2, cLat = midLat;
  // World units are kilometres: x east, z south, y up.
  const toWorld = (lat, lon, eM = 0) => new Vector3((lon - cLon) * kmPerDegLon, (eM / 1000) * EXAG, -(lat - cLat) * KM_PER_DEG_LAT);
  const sample = (lat, lon) => {
    const fx = ((lon - T.west) / (T.east - T.west)) * (T.cols - 1);
    const fy = ((T.north - lat) / (T.north - T.south)) * (T.rows - 1);
    const x0 = Math.max(0, Math.min(T.cols - 2, Math.floor(fx))), y0 = Math.max(0, Math.min(T.rows - 2, Math.floor(fy)));
    const tx = fx - x0, ty = fy - y0, at = (x, y) => T.elev[y * T.cols + x];
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };

  // ---- terrain mesh
  const n = T.cols * T.rows;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const c = new Color();
  for (let r = 0; r < T.rows; r++) {
    const lat = T.north - ((T.north - T.south) * r) / (T.rows - 1);
    for (let k = 0; k < T.cols; k++) {
      const lon = T.west + ((T.east - T.west) * k) / (T.cols - 1);
      const i = r * T.cols + k;
      let e = T.elev[i];
      const water = isWater(lat, lon, e);
      if (water) {
        c.copy(lat > 32 ? WATER : WATER_DEEP);
      } else {
        rampColor(e, c);
      }
      const v = toWorld(lat, lon, e);
      pos.set([v.x, v.y, v.z], i * 3);
      col.set([c.r, c.g, c.b], i * 3);
    }
  }
  const idx = new Uint32Array((T.cols - 1) * (T.rows - 1) * 6);
  let p = 0;
  for (let r = 0; r < T.rows - 1; r++) {
    for (let k = 0; k < T.cols - 1; k++) {
      const a = r * T.cols + k, b = a + 1, d = a + T.cols, e = d + 1;
      idx.set([a, d, b, b, d, e], p);
      p += 6;
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("color", new BufferAttribute(col, 3));
  geo.setIndex(new BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const terrain = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false }));

  // ---- scene
  const scene = new Scene();
  scene.add(terrain);
  scene.add(new HemisphereLight(0xffffff, 0x6b5a45, 1.6));
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(-60, 80, -40); // from the north-west, classic shaded-relief light
  scene.add(sun);

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.querySelector(".relief-fallback")?.remove();
  host.append(renderer.domElement);
  renderer.domElement.setAttribute("tabindex", "0");
  renderer.domElement.setAttribute("aria-hidden", "true");

  const camera = new PerspectiveCamera(40, 1, 0.5, 2000);
  const isWide = () => host.clientWidth / Math.max(1, host.clientHeight) >= 1.1;
  const homeTarget = () => (isWide() ? toWorld(31.93, 35.55, -250) : toWorld(31.75, 35.52, -250));
  // Wide screens look across the rift from the west (north to the left); narrow, portrait screens
  // look up it from the south so the long valley fills the height.
  const homeOffset = () => (isWide() ? new Vector3(-150, 104, 40) : new Vector3(-22, 150, 175));
  camera.position.copy(homeTarget()).add(homeOffset());

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(homeTarget());
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 25;
  controls.maxDistance = 420;
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.update();

  // ---- markers
  const SITES = { baysan: [32.5, 35.5], tabariyya: [32.82, 35.58], zughar: [31.04, 35.48] };
  const markers = {};
  const markerGroup = new Group();
  scene.add(markerGroup);
  for (const [id, [lat, lon]] of Object.entries(SITES)) {
    const ground = toWorld(lat, lon, Math.max(sample(lat, lon), id === "tabariyya" ? -212 : -1e9));
    const g = new Group();
    g.position.copy(ground);
    const mat = new MeshStandardMaterial({ color: STATUS_COLORS.unknown, roughness: 0.4, emissive: 0x000000 });
    const stem = new Mesh(new CylinderGeometry(0.35, 0.35, 14, 12), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    stem.position.y = 7;
    const head = new Mesh(new SphereGeometry(1.8, 24, 16), mat);
    head.position.y = 15;
    const ring = new Mesh(new RingGeometry(2.2, 3.2, 40), new MeshBasicMaterial({ color: STATUS_COLORS.unknown, transparent: true, opacity: 0.85, side: DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.3;
    g.add(stem, head, ring);
    markerGroup.add(g);

    const label = document.createElement("button");
    label.type = "button";
    label.className = "relief-label";
    label.addEventListener("click", () => onSelect?.(id));
    host.append(label);
    markers[id] = { group: g, head, ring, mat, label, top: new Vector3() };
  }

  // ---- distance arcs between neighbouring sites (straight-line distance)
  const LEGS = [["tabariyya", "baysan"], ["baysan", "zughar"]];
  const legs = LEGS.map(([a, b]) => {
    const A = markers[a].group.position.clone().setY(markers[a].group.position.y + 15);
    const B = markers[b].group.position.clone().setY(markers[b].group.position.y + 15);
    const pts = [];
    const bulge = Math.max(3, A.distanceTo(B) * 0.08);
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const p = A.clone().lerp(B, t);
      p.y += Math.sin(Math.PI * t) * bulge;
      pts.push(p.x, p.y, p.z);
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(pts, 3));
    const line = new Line(geo, new LineDashedMaterial({ color: 0x1b1b1b, dashSize: 2.2, gapSize: 1.4, transparent: true, opacity: 0.85 }));
    line.computeLineDistances();
    scene.add(line);
    const km = distanceKm(SITES[a], SITES[b]);
    const el = document.createElement("span");
    el.className = "distance-label";
    el.textContent = `${Math.round(km)} km`;
    el.title = `Straight-line distance, ${a === "tabariyya" ? "Tabariyya" : "Baysan"} to ${b === "baysan" ? "Baysan" : "Zughar"}`;
    host.append(el);
    const mid = new Vector3(pts[60], pts[61], pts[62]);
    return { el, mid };
  });

  // ---- place labels
  const places = PLACES.map((P) => {
    const el = document.createElement("span");
    el.className = `place-label place-${P.kind}`;
    el.textContent = P.text;
    host.append(el);
    const e = P.lift ?? Math.max(sample(P.lat, P.lon), -420);
    return { ...P, el, pos: toWorld(P.lat, P.lon, e + 60) };
  });

  // ---- compass
  const compass = document.createElement("div");
  compass.className = "compass";
  compass.innerHTML = '<svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true"><circle cx="16" cy="16" r="15" class="compass-bg"/><path d="M16 4l4.5 12h-9z" class="compass-n"/><path d="M16 28l-4.5-12h9z" class="compass-s"/></svg><span>N</span>';
  host.append(compass);
  const northA = new Vector3(), northB = new Vector3();

  // ---- legend
  const legend = document.createElement("div");
  legend.className = "relief-legend";
  const grad = RAMP.map(([e, col]) => `${col} ${(((e - RAMP[0][0]) / (RAMP.at(-1)[0] - RAMP[0][0])) * 100).toFixed(0)}%`).join(",");
  legend.innerHTML = `<div>Elevation</div><div class="ramp" style="background:linear-gradient(90deg,${grad})"></div><div class="ramp-scale"><span>−430 m</span><span>0</span><span>1,300 m</span></div>`;
  host.append(legend);

  // ---- render loop (on demand)
  let needsRender = true, visible = true, raf = 0;
  const projected = new Vector3();
  function placeLabels(w, h) {
    // Project each pin head, then nudge overlapping labels upward so they never cover each other.
    const placed = [];
    const list = Object.values(markers).map((m) => {
      m.head.getWorldPosition(m.top);
      m.top.y += 2.4;
      projected.copy(m.top).project(camera);
      return { m, x: ((projected.x + 1) / 2) * w, y: ((1 - projected.y) / 2) * h, behind: projected.z > 1,
               lw: m.label.offsetWidth || 160, lh: m.label.offsetHeight || 26 };
    }).sort((a, b) => b.y - a.y);
    for (const L of list) {
      let y = L.y;
      for (const P of placed) {
        const overlapX = Math.abs(L.x - P.x) < (L.lw + P.lw) / 2 + 4;
        if (overlapX && y > P.y - P.lh - 4 && y - L.lh < P.y + 4) y = P.y - P.lh - 4;
      }
      const x = Math.min(Math.max(L.x, L.lw / 2 + 4), w - L.lw / 2 - 4); // keep the label inside the view
      placed.push({ ...L, x, y });
      L.m.label.style.display = L.behind ? "none" : "";
      L.m.label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    }
    // Place labels are lower priority: hide any that would collide with a site label or each other.
    const boxes = placed.map((P) => ({ x0: P.x - P.lw / 2, x1: P.x + P.lw / 2, y0: P.y - P.lh, y1: P.y }));
    for (const D of legs) {
      projected.copy(D.mid).project(camera);
      let x = ((projected.x + 1) / 2) * w, y = ((1 - projected.y) / 2) * h;
      const dw = D.el.offsetWidth || 50, dh = D.el.offsetHeight || 18;
      // Short legs sit under the site labels: slide the badge sideways until it is clear of them.
      for (let k = 0; k < 6; k++) {
        const o = boxes.find((B) => x - dw / 2 < B.x1 + 4 && x + dw / 2 > B.x0 - 4 && y - dh / 2 < B.y1 + 2 && y + dh / 2 > B.y0 - 2);
        if (!o) break;
        x = o.x1 + dw / 2 + 6;
      }
      D.el.style.visibility = projected.z > 1 ? "hidden" : "visible";
      D.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      boxes.push({ x0: x - dw / 2, x1: x + dw / 2, y0: y - dh / 2, y1: y + dh / 2 });
    }
    for (const P of places) {
      projected.copy(P.pos).project(camera);
      const x = ((projected.x + 1) / 2) * w, y = ((1 - projected.y) / 2) * h;
      const pw = P.el.offsetWidth || 60, ph = P.el.offsetHeight || 14;
      const b = { x0: x - pw / 2, x1: x + pw / 2, y0: y - ph / 2, y1: y + ph / 2 };
      const off = projected.z > 1 || b.x0 < 2 || b.x1 > w - 2 || b.y0 < 2 || b.y1 > h - 2;
      const hit = boxes.some((o) => b.x0 < o.x1 + 3 && b.x1 > o.x0 - 3 && b.y0 < o.y1 + 2 && b.y1 > o.y0 - 2);
      const show = !off && !hit;
      P.el.style.visibility = show ? "visible" : "hidden";
      P.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      if (show) boxes.push(b);
    }
    // Compass: angle of the projected north direction at the view centre.
    northA.copy(controls.target).project(camera);
    northB.copy(controls.target).add(new Vector3(0, 0, -10)).project(camera);
    const ang = Math.atan2((northB.x - northA.x) * w, (northB.y - northA.y) * h);
    compass.style.transform = `rotate(${ang}rad)`;
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    needsRender = true;
  }
  function frame() {
    raf = 0;
    const moved = controls.update();
    if (moved || needsRender) {
      renderer.render(scene, camera);
      placeLabels(host.clientWidth, host.clientHeight);
      needsRender = false;
    }
    if (visible && (moved || controls._interacting)) schedule();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
  controls.addEventListener("change", () => { needsRender = true; schedule(); });
  controls.addEventListener("start", () => { controls._interacting = true; schedule(); });
  controls.addEventListener("end", () => { controls._interacting = false; schedule(); });
  new ResizeObserver(() => { resize(); schedule(); }).observe(host);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { needsRender = true; schedule(); } }).observe(host);
  resize();
  schedule();

  return {
    update(sites) {
      for (const s of sites) {
        const m = markers[s.id];
        if (!m) continue;
        const lvl = ["green", "amber"].includes(s.status?.level) ? s.status.level : "unknown";
        const hex = STATUS_COLORS[lvl];
        m.mat.color.set(hex);
        m.mat.emissive.set(hex).multiplyScalar(0.25);
        m.ring.material.color.set(hex);
        const name = (s.name_en || s.id).replace(/^(Date-Palm Trees of|Lake of|Spring of)\s+/i, "");
        m.label.innerHTML = "";
        const dot = document.createElement("span");
        dot.className = "dot";
        dot.style.background = hex;
        const ar = document.createElement("span");
        ar.className = "ar";
        ar.lang = "ar";
        ar.textContent = s.name_ar || "";
        const metric = (s.metric?.display || s.status?.label || "").replace(/^-/, "−");
        const metricEl = document.createElement("span");
        metricEl.className = "metric-part";
        metricEl.textContent = ` · ${metric}`;
        m.label.append(dot, document.createTextNode(name), metricEl, ar);
        m.label.title = `${s.name_en}: ${s.status?.label || ""}. Click to jump to its card.`;
      }
      needsRender = true;
      schedule();
    },
    resetView() {
      controls.target.copy(homeTarget());
      camera.position.copy(controls.target).add(homeOffset());
      controls.update();
      needsRender = true;
      schedule();
    },
  };
}
