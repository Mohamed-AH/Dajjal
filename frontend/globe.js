// Small locator globe: shows where the Jordan Rift relief sits on Earth.
// Drag to spin it; it eases back to the region a few seconds after you let go.
import {
  Scene, PerspectiveCamera, WebGLRenderer, Mesh, MeshBasicMaterial, SphereGeometry, TextureLoader,
  BufferGeometry, Float32BufferAttribute, LineLoop, LineBasicMaterial, Vector3, SRGBColorSpace, OrbitControls,
} from "three";

const LABELS = [
  { text: "Mediterranean Sea", lat: 34.2, lon: 20.5, kind: "sea" },
  { text: "Red Sea", lat: 21.5, lon: 38.4, kind: "sea" },
  { text: "Persian Gulf", lat: 27.0, lon: 51.0, kind: "sea" },
  { text: "Black Sea", lat: 43.3, lon: 34.5, kind: "sea" },
  { text: "Egypt", lat: 26.5, lon: 28.5, kind: "land" },
  { text: "Saudi Arabia", lat: 24.0, lon: 44.5, kind: "land" },
  { text: "Türkiye", lat: 39.0, lon: 33.5, kind: "land" },
  { text: "Iraq", lat: 33.0, lon: 43.5, kind: "land" },
  { text: "AFRICA", lat: 12.0, lon: 22.0, kind: "continent" },
  { text: "EUROPE", lat: 50.0, lon: 15.0, kind: "continent" },
  { text: "ASIA", lat: 47.0, lon: 60.0, kind: "continent" },
];

function latLon(lat, lon, r = 1) {
  const phi = ((90 - lat) * Math.PI) / 180, theta = ((lon + 180) * Math.PI) / 180;
  return new Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

export async function createLocator(host, { textureUrl, bbox, focus }) {
  const [west, south, east, north] = bbox;
  const scene = new Scene();
  const tex = await new TextureLoader().loadAsync(textureUrl);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  scene.add(new Mesh(new SphereGeometry(1, 96, 64), new MeshBasicMaterial({ map: tex })));

  // Outline of the area shown in the 3D relief.
  const pts = [];
  const r = 1.004;
  for (let t = 0; t <= 1; t += 0.1) pts.push(latLon(north, west + (east - west) * t, r));
  for (let t = 0; t <= 1; t += 0.1) pts.push(latLon(north - (north - south) * t, east, r));
  for (let t = 0; t <= 1; t += 0.1) pts.push(latLon(south, east - (east - west) * t, r));
  for (let t = 0; t <= 1; t += 0.1) pts.push(latLon(south + (north - south) * t, west, r));
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3));
  scene.add(new LineLoop(g, new LineBasicMaterial({ color: 0xdc3c3d })));
  // A ring around it so the small box is easy to spot at globe scale.
  const cLat = (north + south) / 2, cLon = (west + east) / 2, ringPts = [];
  for (let a = 0; a < 360; a += 6) {
    const rad = (a * Math.PI) / 180;
    ringPts.push(latLon(cLat + 3.2 * Math.sin(rad), cLon + (3.2 * Math.cos(rad)) / Math.cos((cLat * Math.PI) / 180), 1.004));
  }
  const rg = new BufferGeometry();
  rg.setAttribute("position", new Float32BufferAttribute(ringPts.flatMap((p) => [p.x, p.y, p.z]), 3));
  scene.add(new LineLoop(rg, new LineBasicMaterial({ color: 0xdc3c3d })));

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.append(renderer.domElement);
  renderer.domElement.setAttribute("aria-hidden", "true");

  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  const HOME_DIST = 3.6;
  const home = latLon(focus[0], focus[1], HOME_DIST);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.minDistance = 1.8;
  controls.maxDistance = 6;
  controls.rotateSpeed = 0.5;
  controls.enableDamping = true;

  // HTML labels
  const els = LABELS.map((L) => {
    const el = document.createElement("span");
    el.className = `globe-label globe-${L.kind}`;
    el.textContent = L.text;
    host.append(el);
    return { ...L, el, pos: latLon(L.lat, L.lon, 1.01) };
  });
  const v = new Vector3(), camDir = new Vector3();
  function placeLabels() {
    const w = host.clientWidth, h = host.clientHeight;
    camDir.copy(camera.position).normalize();
    const put = (el, pos, minDot) => {
      const facing = pos.clone().normalize().dot(camDir);
      v.copy(pos).project(camera);
      const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
      const show = facing > minDot && x > 8 && x < w - 8 && y > 6 && y < h - 6;
      el.style.opacity = show ? String(Math.min(1, (facing - minDot) * 4)) : "0";
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    };
    for (const L of els) put(L.el, L.pos, 0.35);
  }

  let raf = 0, idleTimer = 0, returning = false, needs = true;
  function frame() {
    raf = 0;
    if (returning) {
      // ease the camera back to the home view
      camera.position.lerp(home, 0.08);
      if (camera.position.distanceTo(home) < 0.002) { camera.position.copy(home); returning = false; }
      needs = true;
    }
    const moved = controls.update();
    if (moved || needs) {
      renderer.render(scene, camera);
      placeLabels();
      needs = false;
    }
    if (moved || returning || controls._interacting) schedule();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
  controls.addEventListener("start", () => { controls._interacting = true; returning = false; clearTimeout(idleTimer); schedule(); });
  controls.addEventListener("end", () => {
    controls._interacting = false;
    idleTimer = setTimeout(() => { returning = true; schedule(); }, 4000);
    schedule();
  });
  controls.addEventListener("change", () => { needs = true; schedule(); });

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    needs = true;
    schedule();
  }
  new ResizeObserver(resize).observe(host);

  // Intro: swing in from a wider view of the hemisphere, unless the viewer prefers reduced motion.
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  camera.position.copy(reduce ? home : latLon(20, -40, 4.6));
  controls.update();
  resize();
  if (!reduce) setTimeout(() => { returning = true; schedule(); }, 400);
}
