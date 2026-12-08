"""Build data/events/*.json and docs/events-review.html from tools/events_spec.py.

Every quotation is copied from the fawazahmed0 hadith-api dataset (sunnah.com numbering), located by the
needles in the spec. The script stops on any needle it cannot find, any relation to a missing event, or any
"stated" link whose source narration is not part of the event's evidence.

Run: python tools/build_events.py            (fetches the dataset)
     python tools/build_events.py --cache DIR (reuse/save the downloaded JSON in DIR)
"""
import html
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import events_spec as S  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "events"
REVIEW = ROOT / "docs" / "events-review.html"
FRONT = ROOT / "frontend" / "events-data.js"
RAW = "https://raw.githubusercontent.com/fawazahmed0/hadith-api/1/editions"
COLLECTION = {"muslim": "Sahih Muslim", "bukhari": "Sahih al-Bukhari", "abudawud": "Sunan Abi Dawud", "tirmidhi": "Jami' at-Tirmidhi"}
SAHIHAYN = {"muslim", "bukhari"}


# ------------------------------------------------------------------ fetching
def fetch(edition, section, cache):
    name = f"{edition}-{section}.json"
    if cache and (cache / name).exists():
        return json.loads((cache / name).read_text(encoding="utf-8"))
    with urllib.request.urlopen(f"{RAW}/{edition}/sections/{section}.json", timeout=60) as r:
        data = json.load(r)
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
        (cache / name).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return data


def lookup(data, num):
    for key in ("arabicnumber", "hadithnumber"):  # sunnah.com numbering is the arabicnumber
        for h in data["hadiths"]:
            if str(h[key]) == num:
                return h
    raise KeyError(num)


# ------------------------------------------------------------------ matching
AR_KEEP = re.compile(r"[ء-يٱ-ۓ]")


def ar_key(s):
    """Arabic letters only (marks, punctuation and spacing dropped), with a map back to source indices."""
    out, idx = [], []
    for i, ch in enumerate(s):
        if unicodedata.combining(ch):
            continue
        if AR_KEEP.match(ch):
            out.append(ch)
            idx.append(i)
    return "".join(out), idx


def find_ar(src, needle):
    ks, idx = ar_key(src)
    kn, _ = ar_key(needle)
    k = ks.find(kn)
    if k < 0 or not kn:
        raise ValueError(f"Arabic not found: {needle[:60]}")
    if ks.find(kn, k + 1) >= 0:
        raise ValueError(f"Arabic needle not unique: {needle[:60]}")
    start, end = idx[k], idx[k + len(kn) - 1] + 1
    while end < len(src) and unicodedata.combining(src[end]):
        end += 1
    return ar_clean(src[start:end])


def ar_clean(t):
    t = t.replace("‏", "").replace('"', "")
    t = re.sub(r"\s+\.", ".", t)
    return re.sub(r"\s+", " ", t).strip()


def find_en(src, needle):
    """Exact published span; only runs of whitespace may differ."""
    pat = r"\s+".join(re.escape(w) for w in needle.split())
    m = list(re.finditer(pat, src))
    if not m:
        raise ValueError(f"English not found: {needle[:60]}")
    if len(m) > 1:
        raise ValueError(f"English needle not unique: {needle[:60]}")
    return src[m[0].start():m[0].end()]


def tidy(t):
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"\s+([.,;:?!])", r"\1", t)
    t = re.sub(r"([.,;:?!])\1+", r"\1", t)
    return t.strip()


def clean_en(raw, nid):
    """Remove listed insertions and apply listed corrections; return (clean, removed, corrected)."""
    text, removed, corrected = raw, [], []
    for ins in S.STRIP.get(nid, []):
        if ins in text:
            text = text.replace(ins, " ")
            removed.append(ins)
    for c in S.CORRECT.get(nid, []):
        if c["published"] in text:
            text = text.replace(c["published"], c["corrected"])
            corrected.append(c)
    return tidy(text), removed, corrected


def audit(raw, clean, nid):
    """Re-derive clean from raw independently and confirm nothing else changed."""
    t = raw
    for ins in S.STRIP.get(nid, []):
        t = t.replace(ins, "")
    for c in S.CORRECT.get(nid, []):
        t = t.replace(c["published"], c["corrected"])
    assert tidy(t) == clean, f"audit failed for {nid}: {clean[:60]}"
    for ins in S.STRIP.get(nid, []):
        assert ins not in clean


# ------------------------------------------------------------------ grading
def grade_status(book, grades):
    if book in SAHIHAYN:
        return "sahihayn"
    g = [x["grade"].lower() for x in grades]
    albani = next((x["grade"].lower() for x in grades if x["name"] == "Al-Albani"), "")
    if "daif" in albani or (g and all("daif" in x for x in g)):
        return "weak"
    if any("daif" in x for x in g):
        return "split"
    return "agreed"


# ------------------------------------------------------------------ commentary
PAGE = re.compile(r"PageV(\d+)P(\d+)")


def fetch_text(url, cache):
    name = url.rsplit("/", 1)[1]
    if cache and (cache / name).exists():
        return (cache / name).read_text(encoding="utf-8")
    with urllib.request.urlopen(url, timeout=120) as r:
        text = r.read().decode("utf-8")
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
        (cache / name).write_text(text, encoding="utf-8")
    return text


def page_of(text, i):
    m = None
    for m in PAGE.finditer(text, 0, i):
        pass
    return (int(m.group(1)), int(m.group(2))) if m else (None, None)


def commentary(cache):
    """Locate each commentary needle in its OpenITI text; read the volume and page from the page markers."""
    texts = {k: fetch_text(v["text"], cache) for k, v in S.SOURCES.items()}
    out = []
    for c in S.COMMENTARY:
        src = texts[c["source"]]
        ks, idx = ar_key(src)
        kn, _ = ar_key(c["ar"])
        k = ks.find(kn)
        assert k >= 0 and kn, f"commentary not found: {c['id']}"
        assert ks.find(kn, k + 1) < 0, f"commentary needle not unique: {c['id']}"
        start, end = idx[k], idx[k + len(kn) - 1] + 1
        v0, p0 = page_of(src, start)
        v1, p1 = page_of(src, end)
        span = src[start:end]
        span = PAGE.sub(" ", span)
        span = re.sub(r"ms\d+|~~|#|\d+", " ", span)
        out.append(dict(id=c["id"], source=c["source"], events=c["events"], places=c["places"],
                        ar=ar_clean(span), en=c["en"], note=c.get("note"),
                        vol=v0, page=p0 if p0 == p1 else f"{p0}–{p1}"))
    return out


# ------------------------------------------------------------------ build
def quote(x, by_id):
    """One located quotation: the Arabic and published English spans, and the cleaned English."""
    rec, raw_full, ar_full = by_id[x["narration"]]
    raw = find_en(raw_full, x["en"])
    clean, removed, corrected = clean_en(raw, x["narration"])
    audit(raw, clean, x["narration"])
    return dict(narration=x["narration"], ar=find_ar(ar_full, x["ar"]), raw_en=raw, clean_en=clean,
                insertions_removed=removed, corrections=corrected)


def main():
    cache = Path(sys.argv[sys.argv.index("--cache") + 1]) if "--cache" in sys.argv else None
    sources = {}
    narrations, by_id = [], {}
    for n in S.N:
        en_h = lookup(sources.setdefault(("eng", n["book"], n["section"]), fetch(f"eng-{n['book']}", n["section"], cache)), n["num"])
        ar_h = lookup(sources.setdefault(("ara", n["book"], n["section"]), fetch(f"ara-{n['book']}", n["section"], cache)), n["num"])
        raw = en_h["text"].strip()
        clean, removed, corrected = clean_en(raw, n["id"])
        audit(raw, clean, n["id"])
        missing = [i for i in S.STRIP.get(n["id"], []) if i not in removed]
        missing += [c["published"] for c in S.CORRECT.get(n["id"], []) if c not in corrected]
        assert not missing, f"{n['id']}: listed insertions not found: {missing}"
        policy = "strip_insertions" if n["book"] == "muslim" else "as_published"
        if policy == "as_published":
            assert not removed, f"{n['id']}: insertions are kept outside Sahih Muslim"
        grades = [{"by": x["name"], "grade": x["grade"]} for x in en_h.get("grades") or []]
        status = grade_status(n["book"], en_h.get("grades") or [])
        if status == "sahihayn":
            grades = [{"by": COLLECTION[n["book"]], "grade": "Sahih"}]
        rec = dict(id=n["id"], collection=COLLECTION[n["book"]], ref=n["ref"], url=n["url"], narrator=n["narrator"],
                   role=n["role"], marfu=n["marfu"], grades=grades, grade_status=status,
                   translator=n["translator"], en_policy=policy,
                   insertions_removed=removed, corrections=corrected,
                   flags=S.FLAGS.get(n["id"], []), notes=n.get("notes", []),
                   ar=ar_clean(ar_h["text"]), raw_en=raw, clean_en=clean)
        narrations.append(rec)
        by_id[n["id"]] = (rec, raw, ar_h["text"])

    place_ids = {p["id"] for p in S.P}
    actor_ids = {a["id"] for a in S.A}
    event_ids = {e["id"] for e in S.E}
    events, warnings = [], []
    for e in S.E:
        ev = dict(e)
        assert set(e["places"]) <= place_ids, (e["id"], e["places"])
        assert set(e["actors"]) <= actor_ids, (e["id"], e["actors"])
        assert e["route_from"] is None or e["route_from"] in place_ids, e["id"]
        evidence = [quote(x, by_id) for x in e["evidence"]]
        ev["evidence"] = evidence
        ev_narrs = {x["narration"] for x in evidence}
        rels = []
        for r in e["relations"]:
            assert r["event"] in event_ids, (e["id"], r)
            r = dict(r)
            if r["link"] == "stated":
                target = next(t for t in S.E if t["id"] == r["event"])
                t_narrs = {x["narration"] for x in target["evidence"]}
                assert r["source"] in ev_narrs | t_narrs, f"{e['id']}: stated source {r['source']} quoted in neither event"
                if r["source"] not in ev_narrs & t_narrs:
                    warnings.append(f"{e['id']} after {r['event']}: {r['source']} is quoted in only one of the two events")
            r.setdefault("cite", None)
            assert r["cite"] is None or r["cite"] in {c["id"] for c in S.COMMENTARY}, (e["id"], r["cite"])
            r["needs_citation"] = r["link"] == "scholars" and not r["source"] and not r["cite"]
            rels.append(r)
        ev["relations"] = rels
        ev["weak"] = all(by_id[n][0]["grade_status"] == "weak" for n in ev_narrs)
        ev["grade_status"] = sorted({by_id[n][0]["grade_status"] for n in ev_narrs})
        events.append(ev)

    used = {p for e in S.E for p in e["places"]} | {e["route_from"] for e in S.E if e["route_from"]}
    unused = sorted(place_ids - used)

    for c in S.C:
        assert any(c["seqs"][0] <= e["seq"] <= c["seqs"][1] for e in events), c["id"]
    for e in events:
        e["chapter"] = next(c["id"] for c in S.C if c["seqs"][0] <= e["seq"] <= c["seqs"][1])
    excerpts = {x["id"]: quote(x, by_id) for x in getattr(S, "EXCERPTS", [])}
    notes = commentary(cache)
    for c in notes:
        assert set(c["events"]) <= event_ids and set(c["places"]) <= place_ids, c["id"]
    bundle = dict(chapters=[{k: v for k, v in c.items() if k != "seqs"} for c in S.C],
                  narrations=narrations, places=S.P, actors=S.A, events=sorted(events, key=lambda x: x["seq"]),
                  excerpts=excerpts, sources=S.SOURCES, commentary=notes)
    FRONT.write_text("// Events map content, generated by tools/build_events.py from tools/events_spec.py and the\n"
                     "// hadith-api dataset (sunnah.com numbering). Do not edit by hand.\n"
                     "export const EVENTS_DATA = " + json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + ";\n",
                     encoding="utf-8")
    OUT.mkdir(parents=True, exist_ok=True)
    header = "Generated by tools/build_events.py from tools/events_spec.py and the hadith-api dataset. Do not edit by hand."
    for name, items in [("narrations", narrations), ("places", S.P), ("actors", S.A), ("events", events), ("chapters", bundle["chapters"]), ("excerpts", excerpts), ("commentary", notes)]:
        (OUT / f"{name}.json").write_text(json.dumps({"_note": header, name: items}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    REVIEW.parent.mkdir(parents=True, exist_ok=True)
    REVIEW.write_text(review_html(narrations, events, warnings, unused), encoding="utf-8")
    print(f"{len(narrations)} narrations, {len(S.P)} places, {len(S.A)} actors, {len(events)} events")
    for w in warnings:
        print("warning:", w)
    print(f"wrote {OUT}/ and {REVIEW}")


# ------------------------------------------------------------------ review table
LINK = {"stated": "Stated", "scholars": "Joined by scholars", "not-stated": "Not stated"}
STATUS = {"sahihayn": "In the Sahihayn", "agreed": "Graders agree", "split": "Graders differ", "weak": "Weak"}


def h(t):
    return html.escape(str(t))


def en_diff(raw, clean, removed, corrected):
    if raw == clean:
        return f"<p class=en>{h(clean)}</p>"
    shown = h(raw)
    for ins in removed:
        shown = shown.replace(h(ins), f"<del title='removed: not in the Arabic'>{h(ins)}</del>")
    for c in corrected:
        shown = shown.replace(h(c["published"]), f"<del>{h(c['published'])}</del><ins>{h(c['corrected'])}</ins>")
    return f"<p class=en>{h(clean)}</p><p class=raw>As published: {shown}</p>"


def place_coords(p):
    g = p.get("geometry")
    if g and g["type"] == "LineString":
        return [g["coordinates"][0], g["coordinates"][-1]]  # a river: its two ends
    if g:
        return [g["coordinates"]]
    return [k["coordinates"] for k in p.get("candidates") or []]


def review_html(narrations, events, warnings, unused):
    nar = {n["id"]: n for n in narrations}
    names = {e["id"]: e["title_en"] for e in events}
    pl = {p["id"]: p["name_en"] for p in S.P}
    rows = []
    for e in sorted(events, key=lambda x: x["seq"]):
        ev_html = "".join(
            f"<div class=q><div class=ref><a href='{h(nar[x['narration']]['url'])}'>{h(nar[x['narration']]['ref'])}</a></div>"
            f"<p class=ar dir=rtl lang=ar>{h(x['ar'])}</p>{en_diff(x['raw_en'], x['clean_en'], x['insertions_removed'], x['corrections'])}</div>"
            for x in e["evidence"])
        rel = "".join(
            f"<li><b>{h(r['type'])}</b> {h(names[r['event']])} · <span class='lk {r['link']}'>{LINK[r['link']]}</span>"
            f"{' · ' + h(nar[r['source']]['ref']) if r['source'] else ''}"
            f"{' · commentary: ' + h(r['cite']) if r.get('cite') else ''}"
            f"{' · <span class=need>needs a citation</span>' if r['needs_citation'] else ''}</li>"
            for r in e["relations"]) or "<li class=muted>No order stated</li>"
        meta = [f"Band: {h(e['band'])}", f"Era: {h(e['era'])}"]
        if e["places"]:
            meta.append("Places: " + ", ".join(h(pl[p]) for p in e["places"]))
        if e["route_from"]:
            meta.append("Route from: " + h(pl[e["route_from"]]))
        if e["duration"]:
            meta.append("Duration: " + h(e["duration"]))
        if e["accounts"]:
            meta.append("Competing accounts: " + h(e["accounts"]))
        meta.append("Grading: " + ", ".join(STATUS[s] for s in e["grade_status"]))
        notes = "".join(f"<li>{h(n)}</li>" for n in e["notes"])
        rows.append(f"<section class='ev{' weak' if e['weak'] else ''}'><h3><span class=seq>{e['seq']}</span> {h(e['title_en'])}"
                    f"{' <span class=tag>weak · hidden by default</span>' if e['weak'] else ''}</h3>"
                    f"<p class=meta>{' · '.join(meta)}</p>{ev_html}<ul class=rel>{rel}</ul>"
                    f"{'<ul class=notes>' + notes + '</ul>' if notes else ''}<label class=check><input type=checkbox> Checked</label></section>")
    nrows = "".join(
        f"<tr><td><a href='{h(n['url'])}'>{h(n['ref'])}</a></td><td>{h(n['role'])}</td><td>{h(n['narrator'])}</td>"
        f"<td>{'<br>'.join(h(g['by'] + ': ' + g['grade']) for g in n['grades'])}</td><td>{STATUS[n['grade_status']]}</td>"
        f"<td>{h(n['translator'])}<br><span class=muted>{'insertions removed' if n['en_policy'] == 'strip_insertions' else 'as published'}</span></td>"
        f"<td>{'<br>'.join('removed ' + h(i) for i in n['insertions_removed'])}</td></tr>"
        for n in narrations)
    flags = "".join(f"<li><b>{h(nar[k]['ref'])}</b>: {h(v)}</li>" for k, vs in S.FLAGS.items() for v in vs)
    cites = "".join(f"<li>{h(e['title_en'])} ↔ {h(names[r['event']])}</li>" for e in events for r in e["relations"] if r["needs_citation"])
    prow = "".join(
        f"<tr><td>{h(p['name_en'])}<br><span dir=rtl lang=ar>{h(p['name_ar'])}</span></td><td>{h(p['precision'])}</td>"
        f"<td>{h(', '.join(f'{c[1]:.2f}° N, {c[0]:.2f}° E' for c in place_coords(p)) or '—')}</td>"
        f"<td>{'<br>'.join(h(n) for n in p.get('notes', []))}</td></tr>"
        for p in S.P)
    warn = "".join(f"<li>{h(w)}</li>" for w in warnings) or "<li>None</li>"
    return f"""<!DOCTYPE html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Events map: content review (phase 1)</title>
<style>
body{{font:15px/1.55 system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#1d1d1b}}
h1{{font-size:1.5rem}} h2{{margin-top:2.5rem;border-bottom:1px solid #ccc}} h3{{font-size:1.05rem;margin:.2rem 0}}
.ev{{border:1px solid #ddd;border-radius:8px;padding:.8rem 1rem;margin:1rem 0;break-inside:avoid}}
.ev.weak{{border-style:dashed;background:#fafafa}} .seq{{color:#888;font-variant-numeric:tabular-nums}}
.meta,.muted,.raw{{color:#666;font-size:.88rem}} .ar{{font:1.15rem/1.9 'Amiri','Noto Naskh Arabic',serif;margin:.3rem 0}}
.q{{border-left:3px solid #c9b27c;padding-left:.7rem;margin:.6rem 0}} .ref{{font-size:.85rem}}
.en{{margin:.2rem 0}} del{{color:#a33}} ins{{color:#2a6}} .tag{{font-size:.75rem;border:1px dashed #999;border-radius:4px;padding:0 .3rem;color:#666}}
.lk{{font-size:.8rem;border-radius:4px;padding:0 .35rem}} .lk.stated{{background:#e3f1e6}} .lk.scholars{{background:#fdf1d8}} .lk.not-stated{{background:#eee}}
.need{{color:#a33;font-size:.8rem}} table{{border-collapse:collapse;width:100%;font-size:.88rem}} td,th{{border:1px solid #ddd;padding:.35rem;vertical-align:top;text-align:left}}
.check{{font-size:.85rem;color:#555}} @media print{{.check{{display:none}} a{{color:inherit}}}}
</style></head><body>
<h1>Events map: content review (phase 1)</h1>
<p>Every Arabic and English quotation below is copied by <code>tools/build_events.py</code> from the hadith-api dataset (sunnah.com numbering). Where the English differs from the published text, the published wording is shown beneath it with the change marked. Please check each event's quotes, link labels and notes.</p>
<p><b>Link labels.</b> <span class='lk stated'>Stated</span> = the cited narration orders the two events itself (the order <i>within that narration</i>, not a calendar across all chains). <span class='lk scholars'>Joined by scholars</span> = two narrations put together by the commentators. <span class='lk not-stated'>Not stated</span> = the texts give no order.</p>
<h2>Needs your ruling</h2>
<h3>Translation notes (kept glosses and renderings; no change to the text)</h3><ul>{flags}</ul>
<h3>"Joined by scholars" links that still need a named source</h3><ul>{cites}</ul>
<h3>Build warnings</h3><ul>{warn}</ul>
<h2>Events ({len(events)})</h2>{''.join(rows)}
<h2>Narrations ({len(narrations)})</h2><table><tr><th>Reference</th><th>Role</th><th>Narrator</th><th>Grades</th><th>Status</th><th>English</th><th>Changes</th></tr>{nrows}</table>
<h2>Places ({len(S.P)})</h2><table><tr><th>Place</th><th>Precision</th><th>Coordinates (approx.)</th><th>Notes</th></tr>{prow}</table>
{'<p class=muted>Places not yet used by any event: ' + h(', '.join(unused)) + '</p>' if unused else ''}
</body></html>
"""


if __name__ == "__main__":
    main()
