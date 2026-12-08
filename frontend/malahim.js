// Kitab al-Malahim (Sunan Abi Dawud, Book 39): the chain of 4294, the great battle, the places the book
// names, the history, the guidance, and what is kept off the map. Quotations come from events-data.js.
import { EVENTS_DATA as D } from "./events-data.js";
import { $, esc, title, N, gradeChips, quote, wireFullDialog, commentaryFor } from "./evparts.js";
import { mapAside, mountMap } from "./mapwire.js";

const E = Object.fromEntries(D.events.map((e) => [e.id, e]));
const X = D.excerpts;
const fromBook39 = (x) => /^abudawud-43[0-5]\d$|^abudawud-429\d$/.test(x.narration);

// One card per timeline event: its quotations (all of them, or only Book 39's), its notes, a link back.
function eventCard(id, { only39 = false } = {}) {
  const e = E[id];
  const ev = only39 ? e.evidence.filter(fromBook39) : e.evidence;
  const notes = (e.notes || []).map((t) => `<li>${esc(t)}</li>`).join("");
  return `<article class="ev-card m-card${e.weak ? " is-weak" : ""}" id="m-${esc(id)}" data-event="${esc(id)}">
    <h3 class="m-card-h">${title(e.title_en)}${e.weak ? ` <span class="gr gr-weak">Weak report</span>` : ""}</h3>
    ${ev.map(quote).join("")}
    ${notes ? `<ul class="ev-notes">${notes}</ul>` : ""}
    ${only39 ? "" : commentaryFor(id)}
    <p class="ev-page-link"><a href="./#ev-${esc(id)}">See it on the timeline →</a></p>
  </article>`;
}

// The chain in Abu Dawud 4294, link by link, from the four events that quote it.
function chain() {
  const ids = ["maqdis-yathrib", "malhama", "constantinople", "dajjal-in-sham"];
  const links = ids.map((id) => E[id].evidence.find((x) => x.narration === "abudawud-4294"));
  const n = N["abudawud-4294"];
  return `<ol class="m-chain">${links.map((x, i) => `<li id="chain-${i + 1}" data-event="${esc(ids[i])}">
      <span class="m-chain-n">${i + 1}</span>
      <p class="q-ar" lang="ar" dir="rtl">${esc(x.ar)}</p>
      <p class="q-en">${esc(x.clean_en)}</p>
      <p class="small"><span class="lk lk-stated">Stated</span> <a href="./#ev-${esc(ids[i])}">On the timeline</a></p>
    </li>`).join("")}</ol>
    <p class="q-ref small"><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.ref)}</a> <span class="muted">· ${esc(n.narrator)}</span> ${gradeChips(n)}
      <button type="button" class="link-btn" data-full="${esc(n.id)}">Full narration</button></p>`;
}

function excerpt(ids, extra = "") {
  return `<article class="ev-card m-card" data-event="">${[].concat(ids).map((id) => quote(X[id])).join("")}${extra}</article>`;
}

const SECTIONS = [
  { id: "chain", h: "The chain in Abu Dawud 4294",
    lead: "The only narration in the book that orders four events in one breath. Each link below is stated by the text. This page does not tie any link, including the flourishing of Bayt al-Maqdis, to an event of our time. Two weak narrations give durations for this chain; they are listed at the end, with the reason they are not used.",
    body: chain },
  { id: "battle", h: "The truce, the betrayal, and the great battle",
    lead: "Abu Dawud 4292 and 4293 give the truce with al-Rum and how it breaks; 4298 places the Muslims' camp at al-Ghuta beside Damascus, near where 'Isa descends. Muslim 2897's battle at al-A'maq or Dabiq is shown beside it on the timeline, since the texts do not say whether they are the same battle.",
    body: () => eventCard("truce-rum") + eventCard("malhama") },
  { id: "places", h: "Places the book names",
    lead: "Each is drawn on the timeline's map at the precision the text gives: a town, an area, or for the Euphrates the whole river, since no spot on it is named. None is ordered against the others unless the text says so.",
    body: () => ["medina-besieged", "euphrates-gold", "kaba-treasure", "basra-qantura", "basra-swallowing"].map((id) => eventCard(id)).join("") },
  { id: "frame", h: "The frame of the major signs",
    lead: "Abu Dawud 4311 is Hudhayfa ibn Asid's list of ten signs, also in Sahih Muslim (2901). 4310 says which comes first. These give the student the frame for where the other events sit.",
    body: () => ["ten-signs", "first-signs", "small-eyes"].map((id) => eventCard(id)).join("") },
  { id: "isa", h: "'Isa and the Dajjal in Book 39",
    lead: "Abu Dawud 4321 is a shorter wording of al-Nawwas ibn Sam'an's narration (Muslim 2937a): a second collection for the white minaret east of Damascus and the gate of Ludd. Abu Dawud 4324 gives 'Isa's forty years and his funeral prayer on sahih ground.",
    body: () => eventCard("isa-descends", { only39: true }) + eventCard("dajjal-killed", { only39: true }) + eventCard("isa-forty-years", { only39: true }) },
  { id: "history", h: "History: Ibn Sayyad, and al-Harra",
    lead: "What the Companions asked in their own lifetime, beside Muslim 2942a on The Three Questions page. Both accounts are shown, with no ruling of our own between them.",
    body: () => ["ibn-sayyad", "harra-lost", "hundred-years"].map((id) => eventCard(id)).join("") },
  { id: "taught", h: "What we were taught to do",
    lead: "The book's guidance for the believer, which goes on no map.",
    body: () => excerpt("kahf") + excerpt("keep-away") },
  { id: "kept-off", h: "Kept off the map, and why",
    lead: "These narrations are in the book but are not used on the timeline or the map. Each is shown with its grading and the reason.",
    body: () => `
      ${excerpt(["seven-months", "six-years"], `<p class="m-why">Both are graded da'if, and they give durations that do not agree with each other. They are not used to space the timeline.</p>`)}
      ${excerpt(["half-day", "five-hundred"], `<p class="m-why">Texts of this kind are used to set dates. The “five hundred years” is Sa'd's own explanation, and Zubair Ali Zai grades 4350 da'if. No date is drawn from them.</p>`)}
      <article class="ev-card m-card" data-event=""><p class="q-ref small"><a href="${esc(N["abudawud-4335"].url)}" target="_blank" rel="noopener">${esc(N["abudawud-4335"].ref)}</a> ${gradeChips(N["abudawud-4335"])}</p>
        <p class="m-why">A narrator's words, not the Prophet's ﷺ, and graded da'if; it names a person, which this site does not do. Not quoted here.</p></article>
      <p class="muted small">The rest of the book (among them 4291, 4297, 4301 to 4304, 4333 to 4334, 4336 to 4347) is true and important but names no place and gives no order, so it has no place on a map. Read it in full on <a href="https://sunnah.com/abudawud/39" target="_blank" rel="noopener">sunnah.com</a>.</p>` },
];

function render() {
  $("#sections").innerHTML = SECTIONS.map((s, i) => `<section class="chapter m-section" id="${esc(s.id)}" aria-labelledby="h-${esc(s.id)}">
      <div class="section-head">
        <span class="section-num">${String(i + 1).padStart(2, "0")}</span>
        <h2 id="h-${esc(s.id)}">${title(s.h)}</h2>
        <span class="rule"></span>
      </div>
      <p class="section-intro">${title(s.lead)}</p>
      <div class="m-cards">${s.body()}</div>
    </section>`).join("");
}

wireFullDialog();
render();
$("#layout").insertAdjacentHTML("beforeend", mapAside());
mountMap();
if (location.hash && $(location.hash)) $(location.hash).scrollIntoView();
