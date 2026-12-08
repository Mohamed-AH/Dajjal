// The Mahdi: the narrations about him, grouped by what they say, with the word each Arabic text uses.
// Quotations, gradings and translation notes come from events-data.js (tools/build_events.py).
import { EVENTS_DATA as D } from "./events-data.js";
import { $, esc, title, N, gradeChips, quote, wireFullDialog, commentaryFor } from "./evparts.js";
import { mapAside, mountMap } from "./mapwire.js";

const E = Object.fromEntries(D.events.map((e) => [e.id, e]));

// The word for him in each Arabic text. `ar` must occur in the narration's Arabic (checked below).
const WORDS = [
  { n: "abudawud-4282", ar: "رَجُلاً مِنِّي. أَوْ مِنْ أَهْلِ بَيْتِي", en: "a man from me, or from my family", mahdi: false, sec: "mahdi-raised" },
  { n: "abudawud-4284", ar: "الْمَهْدِيُّ مِنْ عِتْرَتِي مِنْ وَلَدِ فَاطِمَةَ", en: "the Mahdi is of my family, of the descendants of Fatima", mahdi: true, sec: "mahdi-raised" },
  { n: "abudawud-4285", ar: "الْمَهْدِيُّ مِنِّي", en: "the Mahdi is from me", mahdi: true, sec: "mahdi-seven-years" },
  { n: "muslim-2913a", ar: "خَلِيفَةٌ", en: "a caliph", mahdi: false, sec: "caliph-wealth" },
  { n: "muslim-156", ar: "أَمِيرُهُمْ", en: "their commander", mahdi: false, sec: "prayer-commander" },
  { n: "muslim-155d", ar: "وَإِمَامُكُمْ مِنْكُمْ", en: "and your imam is from among you", mahdi: false, sec: "prayer-commander" },
  { n: "muslim-2882a", ar: "يَعُوذُ عَائِذٌ بِالْبَيْتِ", en: "one seeking refuge will seek refuge at the House", mahdi: false, sec: "army-swallowed" },
  { n: "abudawud-4286", ar: "فَيَخْرُجُ رَجُلٌ مِنْ أَهْلِ الْمَدِينَةِ هَارِبًا إِلَى مَكَّةَ", en: "a man of the people of Medina will come out, fleeing to Mecca", mahdi: false, sec: "rukn-maqam" },
];

// One section per timeline event, in this order. Each lead restates that event's notes in full.
const SECTIONS = [
  { ev: "mahdi-raised", h: "A man of the Prophet's family ﷺ",
    lead: "Ibn Mas'ud's narration says his name will be the Prophet's name and his father's name the Prophet's father's name. Umm Salama's narration calls him the Mahdi and gives his descent through Fatima. Neither gives a place, or a time relative to the other signs." },
  { ev: "mahdi-seven-years", h: "His description, and seven years",
    lead: "Abu Sa'id's narration is the one that describes him and says how long he rules. The graders listed on sunnah.com differ on it, and each grade is shown." },
  { ev: "caliph-wealth", h: "A caliph who gives wealth without counting it",
    lead: "Jabir's narration says «خليفة», a caliph, in the last of the Ummah. It does not use the word Mahdi; the published English added it in brackets, and that insertion is removed here." },
  { ev: "prayer-commander", h: "The commander at the prayer when 'Isa descends",
    lead: "The only one of these texts that is set in the order of events. The Arabic says «أميرهم», their commander, and in 155d «إمامكم منكم», your imam from among you. The name Mahdi comes from other narrations and from the scholars." },
  { ev: "army-swallowed", h: "A text often read as being about him",
    lead: "Umm Salama's narration in Sahih Muslim does not name the one who seeks refuge at the House. Reading it as the Mahdi rests on Abu Dawud 4286, shown next." },
  { ev: "rukn-maqam", h: "A weak report: allegiance between the Corner and the Maqam",
    lead: "Abu Dawud places this narration of Umm Salama in his Kitab al-Mahdi, but the text does not use the word Mahdi. All four graders listed on sunnah.com grade it da'if. It is shown because it is widely cited, and it is hidden on the timeline unless weaker narrations are turned on." },
];

function renderWords() {
  const rows = WORDS.map((w) => {
    const n = N[w.n];
    if (!n.ar.includes(w.ar)) console.warn(`mahdi.js: wording not found in ${w.n}`);
    return `<tr>
      <th scope="row"><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.ref)}</a></th>
      <td><span class="m-ar" lang="ar" dir="rtl">«${esc(w.ar)}»</span> <span class="m-en">${esc(w.en)}</span></td>
      <td>${w.mahdi ? `<span class="m-yes">Says “the Mahdi”</span>` : `<span class="muted">Does not use the word</span>`}</td>
      <td>${gradeChips(n)}</td>
      <td><a href="#m-${esc(w.sec)}">Read</a></td>
    </tr>`;
  }).join("");
  $("#words").innerHTML = `<thead><tr><th scope="col">Narration</th><th scope="col">The words in the Arabic</th><th scope="col">The name</th><th scope="col">Grading</th><th scope="col" aria-label="Section"></th></tr></thead><tbody>${rows}</tbody>`;
}

function renderSections() {
  $("#sections").innerHTML = SECTIONS.map((s, i) => {
    const e = E[s.ev];
    return `<section class="chapter m-section" id="m-${esc(e.id)}" data-event="${esc(e.id)}" aria-labelledby="mh-${esc(e.id)}">
      <div class="section-head">
        <span class="section-num">${String(i + 1).padStart(2, "0")}</span>
        <h2 id="mh-${esc(e.id)}">${title(s.h)}</h2>
        <span class="rule"></span>
      </div>
      <p class="section-intro">${esc(s.lead)}</p>
      <article class="ev-card m-card${e.weak ? " is-weak" : ""}">
        ${e.evidence.map(quote).join("")}
        ${commentaryFor(e.id)}
        <p class="ev-page-link"><a href="./#ev-${esc(e.id)}">See it on the timeline: ${title(e.title_en)} →</a></p>
      </article>
    </section>`;
  }).join("");
}

wireFullDialog();
renderWords();
renderSections();
$("#layout").insertAdjacentHTML("beforeend", mapAside());
mountMap();
if (location.hash && $(location.hash)) $(location.hash).scrollIntoView();
