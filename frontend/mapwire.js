// The events map beside a theme page (the Mahdi, Kitab al-Malahim): the same map as the timeline,
// limited to the events the page shows, following the block being read.
// Each block that stands for an event carries data-event="<event id>"; anchors use its id attribute.
import { EVENTS_DATA as D } from "./events-data.js";
import { createMap } from "./eventsmap.js";
import { $, esc, title, commentaryBlock } from "./evparts.js";

export function mapAside() {
  return `<aside class="ev-map" aria-label="Map of the places named in these narrations">
    <div class="emap-frame">
      <div class="emap-head">
        <p class="emap-caption" aria-live="polite"></p>
        <button type="button" class="chip emap-all" id="emap-all">Whole map</button>
        <button type="button" class="chip emap-collapse" id="emap-collapse" aria-expanded="true">Hide map</button>
      </div>
      <div id="emap" class="emap"></div>
      <div id="emap-pick" class="emap-pick" hidden></div>
      <p class="emap-legend"><span><b class="lg-dot">●</b> town</span> <span><b class="lg-area">◌</b> area</span> <span><b class="lg-cand">⁂</b> two candidates</span> <span><b class="lg-river">〰</b> river</span> <span><b class="lg-route">⤳</b> order of movement in the narration, not a path</span> <span class="muted">No borders are drawn. Relief: SRTM via AWS Terrain Tiles.</span></p>
    </div>
  </aside>`;
}

export async function mountMap() {
  const blocks = () => [...document.querySelectorAll("[data-event]")];
  const ids = new Set(blocks().map((b) => b.dataset.event));
  let map;
  try {
    map = await createMap($("#emap"), D, { onPick: pick });
  } catch (err) {
    $("#emap").innerHTML = `<p class="muted small">The map could not be loaded.</p>`;
    console.warn(err);
    return;
  }
  map.setVisible(ids);

  // The active block is the one crossing a reading line a third of the way down the screen (below the map band on phones).
  let ticking = false;
  const pickActive = () => {
    ticking = false;
    const band = matchMedia("(max-width: 980px)").matches ? ($(".ev-map")?.getBoundingClientRect().bottom || 0) : 0;
    const line = band + (innerHeight - band) * 0.3;
    let best = null;
    for (const b of blocks()) {
      const r = b.getBoundingClientRect();
      if (r.top <= line && r.bottom >= line) { best = b; break; }
      if (r.top > line) { best = best || b; break; }
      best = b;
    }
    if (best) map.setActive(best.dataset.event);
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(pickActive); } }, { passive: true });
  document.addEventListener("pointerover", (ev) => {
    const b = ev.target.closest("[data-event]");
    if (b && ev.pointerType === "mouse") map.setActive(b.dataset.event);
  });
  pickActive();

  $("#emap-all").addEventListener("click", () => map.showAll());
  $("#emap-collapse").addEventListener("click", (ev) => {
    const collapsed = $(".ev-map").classList.toggle("is-collapsed");
    ev.currentTarget.setAttribute("aria-expanded", String(!collapsed));
    ev.currentTarget.textContent = collapsed ? "Show map" : "Hide map";
  });
  $("#emap-pick").addEventListener("click", (ev) => {
    if (ev.target.closest(".emap-pick-close") || ev.target.closest("a")) $("#emap-pick").hidden = true;
  });

  // A place's popover lists the events on this page that name it, then links to the timeline for the rest.
  function pick(id) {
    const p = D.places.find((x) => x.id === id);
    const here = blocks().filter((b) => {
      const e = D.events.find((x) => x.id === b.dataset.event);
      return e && (e.places.includes(id) || e.route_from === id);
    });
    const seen = new Set();
    const items = here.filter((b) => !seen.has(b.dataset.event) && seen.add(b.dataset.event)).map((b) => {
      const e = D.events.find((x) => x.id === b.dataset.event);
      return `<li><a href="#${esc(b.id)}">${title(e.title_en)}</a></li>`;
    }).join("");
    const box = $("#emap-pick");
    box.innerHTML = `<button type="button" class="emap-pick-close" aria-label="Close">×</button>
      <h3>${title(p.name_en)} <span class="place-ar" lang="ar" dir="rtl">${esc(p.name_ar)}</span></h3>
      <p class="muted small">${esc(p.locator)}</p>
      ${(p.notes || []).map((n) => `<p class="small">${esc(n)}</p>`).join("")}
      ${D.commentary.filter((c) => c.places.includes(id)).map(commentaryBlock).join("")}
      <ul>${items || "<li class=muted>Not named on this page.</li>"}</ul>
      <p class="small"><a href="./">Every event at this place, on the timeline →</a></p>`;
    box.hidden = false;
  }
}
