// Shared pieces for the timeline and the theme pages: quotations, grading chips, translation notes,
// the full-narration dialog and the live status reading.
import { EVENTS_DATA as D } from "./events-data.js";

export const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// The ﷺ ligature has no glyph in the display face; set it in the Naskh face.
export const title = (s) => esc(s).replace(/ﷺ/g, '<span class="salawat">ﷺ</span>');

export const N = Object.fromEntries(D.narrations.map((n) => [n.id, n]));
export const CM = Object.fromEntries(D.commentary.map((c) => [c.id, c]));

// "Ibn Kathir, al-Nihaya 1:191", with the edition in the tooltip.
export function citeLabel(c) {
  const s = D.sources[c.source];
  return `<cite title="${esc(`${s.title_en} (${s.title_ar}), ${s.edition}. Text: OpenITI.`)}">${esc(s.short)} ${esc(c.vol)}:${esc(c.page)}</cite>`;
}

// One commentary passage: the Arabic as printed, our translation, the citation, and our note if any.
export function commentaryBlock(c) {
  return `<figure class="cm">
    <blockquote class="q-pair">
      <p class="q-ar" lang="ar" dir="rtl">${esc(c.ar)}</p>
      <p class="cm-en">${title(c.en)} <span class="muted small">(our translation)</span></p>
    </blockquote>
    <figcaption class="q-ref small">${citeLabel(c)}${c.note ? ` <span class="muted">· ${title(c.note)}</span>` : ""}</figcaption>
  </figure>`;
}

// All commentary attached to an event, under one heading.
export function commentaryFor(eventId) {
  const list = D.commentary.filter((c) => c.events.includes(eventId));
  if (!list.length) return "";
  return `<details class="cm-box" open><summary class="kicker">From the commentators</summary>${list.map(commentaryBlock).join("")}</details>`;
}

export const GRADER = {
  "Al-Albani": "al-Albani", "Muhammad Muhyi Al-Din Abdul Hamid": "Muhyi al-Din", "Shuaib Al Arnaut": "Shu'ayb al-Arna'ut",
  "Zubair Ali Zai": "Zubair Ali Zai", "Ahmad Muhammad Shakir": "Ahmad Shakir", "Bashar Awad Maarouf": "Bashar 'Awwad",
};

export function gradeChips(n) {
  if (n.grade_status === "sahihayn") {
    return `<span class="gr gr-sahihayn" title="In ${esc(n.collection)}">Sahih · ${esc(n.collection.replace("Sahih ", ""))}</span>`;
  }
  const cls = { agreed: "gr-agreed", split: "gr-split", weak: "gr-weak" }[n.grade_status];
  const lead = { agreed: "", split: "Graders differ: ", weak: "Weak: " }[n.grade_status];
  const list = n.grades.map((g) => `${GRADER[g.by] || g.by}: ${g.grade.replace(/Daif/g, "Da'if").replace("Isnaad", "isnad").replace("Mauquf", "mawquf").replace("Maqtu", "maqtu'")}`).join(" · ");
  return `<span class="gr ${cls}">${esc(lead + list)}</span>`;
}

export function roleChip(n) {
  if (n.role === "core") return "";
  const label = { supporting: "Supporting narration", context: "Context", guidance: "Guidance", listed: "Not on the map" }[n.role] || "Context";
  return `<span class="role">${label}</span>`;
}

export function changedNote(x) {
  if (x.raw_en === x.clean_en) return "";
  let shown = esc(x.raw_en);
  for (const ins of x.insertions_removed) shown = shown.replace(esc(ins), `<del>${esc(ins)}</del>`);
  for (const c of x.corrections) shown = shown.replace(esc(c.published), `<del>${esc(c.published)}</del> <ins>${esc(c.corrected)}</ins>`);
  const what = [
    x.insertions_removed.length ? "a translator's insertion not in the Arabic was removed" : "",
    x.corrections.length ? "a typo was corrected" : "",
  ].filter(Boolean).join("; ");
  return `<details class="tr-note"><summary>Translation note: ${esc(what)}</summary><p>As published: ${shown}</p></details>`;
}

export function quote(x) {
  const n = N[x.narration];
  return `<figure class="quote">
    <blockquote class="q-pair">
      <p class="q-ar" lang="ar" dir="rtl">${esc(x.ar)}</p>
      <p class="q-en">${esc(x.clean_en)}</p>
    </blockquote>
    <figcaption class="q-ref">
      <a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.ref)}</a>
      <span class="muted">· ${esc(n.narrator)}</span>
      ${gradeChips(n)} ${roleChip(n)}
      <button type="button" class="link-btn" data-full="${esc(n.id)}">Full narration</button>
    </figcaption>
    ${changedNote(x)}
  </figure>`;
}

export function openFull(id) {
  const n = N[id];
  $("#full-title").textContent = n.ref;
  const changes = [
    ...n.insertions_removed.map((i) => `Removed the translator's insertion “${i}”, which is not in the Arabic.`),
    ...n.corrections.map((c) => `Corrected “${c.published}” to “${c.corrected}”: ${c.why}.`),
  ];
  $("#full-body").innerHTML = `
    <p class="small">${esc(n.collection)} · narrated by ${esc(n.narrator)} · ${gradeChips(n)}</p>
    <div class="full-pair">
      <p class="full-ar" lang="ar" dir="rtl">${esc(n.ar)}</p>
      <p class="full-en">${esc(n.clean_en)}</p>
    </div>
    <p class="muted small">English: ${esc(n.translator)}${n.en_policy === "as_published" ? ", as published" : ""}.
      <a href="${esc(n.url)}" target="_blank" rel="noopener">Open on sunnah.com</a></p>
    ${changes.length ? `<ul class="small">${changes.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
    ${[...(n.notes || []), ...(n.flags || [])].map((t) => `<p class="muted small">${esc(t)}</p>`).join("")}`;
  $("#full").showModal();
}

// Wire "Full narration" buttons and the dialog's backdrop click once per page.
export function wireFullDialog() {
  document.addEventListener("click", (ev) => {
    const full = ev.target.closest("[data-full]");
    if (full) openFull(full.dataset.full);
  });
  $("#full").addEventListener("click", (ev) => { if (ev.target === ev.currentTarget) ev.currentTarget.close(); });
}

// status.json is written daily by fetcher/fetch_status.py. Same order as The Three Questions page.
const STATUS_SOURCES = [
  "../data/status.json",
  "data/status.json",
  "https://raw.githubusercontent.com/mohamed-ah/dajjal/main/data/status.json",
  "data/status.fallback.json",
];
export async function loadStatus() {
  for (const url of STATUS_SOURCES) {
    try {
      const r = await fetch(url, { cache: "no-cache" });
      if (!r.ok) continue;
      const data = await r.json();
      if (Array.isArray(data?.sites)) return { data, bundled: url.includes("fallback") };
    } catch { /* try the next source */ }
  }
  return null;
}
