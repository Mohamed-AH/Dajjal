"""Build frontend/texts.js: the verbatim Hadith and Qur'an excerpts shown on the page.

Sources (fetched from GitHub, sunnah.com numbering):
  https://github.com/fawazahmed0/hadith-api  editions eng-muslim / ara-muslim (English: Abdul Hamid Siddiqui)
  https://github.com/fawazahmed0/quran-api   editions eng-ummmuhammad (Sahih International) / ara-quransimple

Every excerpt is located in the source text and copied from it, so nothing is retyped by hand.
Run: python tools/build_texts.py
"""
import json
import re
import unicodedata
import urllib.request
from pathlib import Path

RAW = "https://raw.githubusercontent.com/fawazahmed0"
OUT = Path(__file__).resolve().parents[1] / "frontend" / "texts.js"


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.load(r)


def by_number(edition, section):
    d = get(f"{RAW}/hadith-api/1/editions/{edition}/sections/{section}.json")
    return {str(h["arabicnumber"]): h["text"] for h in d["hadiths"]}


def norm_map(s):
    """Normalise mark order (e.g. shadda + kasra) and keep a map back to the original indices."""
    out, idx = [], []
    i = 0
    while i < len(s):
        j = i + 1
        while j < len(s) and unicodedata.combining(s[j]):
            j += 1
        base, marks = s[i], sorted(s[i + 1:j])
        for ch in [base, *marks]:
            out.append(ch)
            idx.append(i)
        i = j
    idx.append(len(s))
    return "".join(out), idx


def seg(src, needle):
    """Return the exact slice of `src` that matches `needle` (Arabic mark order ignored)."""
    ns, idx = norm_map(src)
    nn, _ = norm_map(needle)
    k = ns.find(nn)
    if k < 0:
        raise ValueError(f"not found in source: {needle[:50]}")
    start, end = idx[k], idx[k + len(nn)]
    while end < len(src) and unicodedata.combining(src[end]):
        end += 1
    return src[start:end]


def ar_clean(t):
    t = t.replace("‏", "")
    t = re.sub(r"\s+\.", ".", t)
    return re.sub(r"\s+", " ", t).strip()


def main():
    e54, a54 = by_number("eng-muslim", 54), by_number("ara-muslim", 54)
    e05, a05 = by_number("eng-muslim", 5), by_number("ara-muslim", 5)
    e06, a06 = by_number("eng-muslim", 6), by_number("ara-muslim", 6)
    en, ar = e54["2942.01"].strip(), a54["2942.01"]
    # The translator's bracketed "(of Medina)" is not in the Arabic (أهلها = "its people",
    # the people of Zughar), so it is dropped. This is the only change to the translation;
    # the page's translation notes say so.
    assert en.count("the inhabitants (of Medina) irrigate") == 1
    en = en.replace("the inhabitants (of Medina) irrigate", "the inhabitants irrigate")
    e37, a37 = e54["2937.01"], a54["2937.01"]

    dialogue = [
        dict(id="baysan",
             q_ar=seg(ar, "أَخْبِرُونِي عَنْ نَخْلِ بَيْسَانَ") + " … " + seg(ar, "أَسْأَلُكُمْ عَنْ نَخْلِهَا هَلْ يُثْمِرُ"),
             q_en=seg(en, "Tell me about the date-palm trees of Baisan.") + " … " + seg(en, "I ask you whether these trees bear fruit or not."),
             a_ar=seg(ar, "قُلْنَا لَهُ نَعَمْ"), a_en=seg(en, "We said: yes."),
             f_ar=seg(ar, "أَمَا إِنَّهُ يُوشِكُ أَنْ لاَ تُثْمِرَ"), f_en=seg(en, "I think these would not bear fruits.")),
        dict(id="tabariyya",
             q_ar=seg(ar, "أَخْبِرُونِي عَنْ بُحَيْرَةِ الطَّبَرِيَّةِ") + " … " + seg(ar, "هَلْ فِيهَا مَاءٌ"),
             q_en=seg(en, "Inform me about the lake of Tabariyya?") + " … " + seg(en, "Is there water in it?"),
             a_ar=seg(ar, "هِيَ كَثِيرَةُ الْمَاءِ"), a_en=seg(en, "There is abundance of water in it."),
             f_ar=seg(ar, "أَمَا إِنَّ مَاءَهَا يُوشِكُ أَنْ يَذْهَبَ"), f_en=seg(en, "I think it would soon become dry.")),
        dict(id="zughar",
             q_ar=seg(ar, "أَخْبِرُونِي عَنْ عَيْنِ زُغَرَ") + " … " + seg(ar, "هَلْ فِي الْعَيْنِ مَاءٌ وَهَلْ يَزْرَعُ أَهْلُهَا بِمَاءِ الْعَيْنِ"),
             q_en=seg(en, "Inform me about the spring of Zughar.") + " … " + seg(en, "Is there water in it and does it irrigate (the land)?"),
             a_ar=seg(ar, "نَعَمْ هِيَ كَثِيرَةُ الْمَاءِ وَأَهْلُهَا يَزْرَعُونَ مِنْ مَائِهَا"),
             a_en=seg(en, "Yes, there is abundance of water in it and the inhabitants irrigate (land) with the help of it"),
             f_ar=None, f_en=None),
        dict(id="prophet",
             q_ar=seg(ar, "أَخْبِرُونِي عَنْ نَبِيِّ الأُمِّيِّينَ مَا فَعَلَ"),
             q_en=seg(en, "Inform me about the unlettered Prophet; what has he done?"),
             a_ar=seg(ar, "قَدْ خَرَجَ مِنْ مَكَّةَ وَنَزَلَ يَثْرِبَ") + " … " + seg(ar, "أَنَّهُ قَدْ ظَهَرَ عَلَى مَنْ يَلِيهِ مِنَ الْعَرَبِ وَأَطَاعُوهُ"),
             a_en=seg(en, "He has come out from Mecca and has settled In Yathrib (Medina).") + " … " + seg(en, "he had overcome those in his neighbourhood and they had submitted themselves before him."),
             f_ar=seg(ar, "أَمَا إِنَّ ذَاكَ خَيْرٌ لَهُمْ أَنْ يُطِيعُوهُ"),
             f_en=seg(en, "If it is so that is better for them that they should show obedience to him.")),
    ]
    q_ar = get(f"{RAW}/quran-api/1/editions/ara-quransimple/7/187.json")["text"]
    q_en = get(f"{RAW}/quran-api/1/editions/eng-ummmuhammad/7/187.json")["text"]
    data = dict(
        full=dict(en=en, ar=ar_clean(ar)),
        dialogue=dialogue,
        affirm=dict(
            en=seg(en, "this account narrated by Tamim Dari was liked by me for it corroborates the account which I gave to you in regard to him (Dajjal) at Medina and Mecca."),
            ar=seg(ar, "فَإِنَّهُ أَعْجَبَنِي حَدِيثُ تَمِيمٍ أَنَّهُ وَافَقَ الَّذِي كُنْتُ أُحَدِّثُكُمْ عَنْهُ وَعَنِ الْمَدِينَةِ وَمَكَّةَ")),
        m2937=dict(
            ar=seg(a37, "فَيَمُرُّ أَوَائِلُهُمْ عَلَى بُحَيْرَةِ طَبَرِيَّةَ فَيَشْرَبُونَ مَا فِيهَا وَيَمُرُّ آخِرُهُمْ فَيَقُولُونَ لَقَدْ كَانَ بِهَذِهِ مَرَّةً مَاءٌ"),
            en=seg(e37, "The first of them would pass the lake of Tiberias and drink out of it. And when the last of them would pass, he would say: There was once water there.")),
        m588=dict(
            ar=seg(a05["588.01"], "إِذَا تَشَهَّدَ أَحَدُكُمْ فَلْيَسْتَعِذْ بِاللَّهِ مِنْ أَرْبَعٍ يَقُولُ اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عَذَابِ جَهَنَّمَ وَمِنْ عَذَابِ الْقَبْرِ وَمِنْ فِتْنَةِ الْمَحْيَا وَالْمَمَاتِ وَمِنْ شَرِّ فِتْنَةِ الْمَسِيحِ الدَّجَّالِ"),
            en=seg(e05["588.01"], 'When any one of you utters tashahhud (in prayer) he must seek refuge with Allah from four (trials) and should thus say:" O Allah! I seek refuge with Thee from the torment of the Hell, from the torment of the grave, from the trial of life and death and from the evil of the trial of Masih al-Dajjal"')),
        m809=dict(
            ar=seg(a06["809.01"], "مَنْ حَفِظَ عَشْرَ آيَاتٍ مِنْ أَوَّلِ سُورَةِ الْكَهْفِ عُصِمَ مِنَ الدَّجَّالِ"),
            en=seg(e06["809.01"], "If anyone learns by heart the first ten verses of the Surah al-Kahf, he will be protected from the Dajjal")),
        q7_187=dict(
            ar=seg(q_ar, "قُلْ إِنَّمَا عِلْمُهَا عِنْدَ رَبِّي ۖ لَا يُجَلِّيهَا لِوَقْتِهَا إِلَّا هُوَ"),
            en=seg(q_en, 'Say, "Its knowledge is only with my Lord. None will reveal its time except Him.')+'"'),
    )
    OUT.write_text(
        "// Verbatim texts shown on the page, generated by tools/build_texts.py from the fawazahmed0\n"
        "// hadith-api and quran-api datasets (sunnah.com numbering; English Hadith: Abdul Hamid Siddiqui;\n"
        "// English Qur'an: Sahih International). Do not edit by hand.\n"
        "export const TEXTS = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
