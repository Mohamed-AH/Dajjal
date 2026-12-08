"""Hand-written spec for the events map (phase 1). tools/build_events.py turns it into data/events/*.json.

Only *locators* are written here: short needles that the build script finds in the source text.
Every quotation in the output is copied from the hadith-api dataset, never from this file.
  ar  : plain Arabic needle (diacritics optional; matched with all marks ignored)
  en  : English needle as published (matched with whitespace ignored)

English policy (plan v2, decisions 5 and 7):
  Sahih Muslim (Siddiqui): translator insertions that add meaning not in the Arabic are removed
    (listed in STRIP, per narration). Bracketed glosses that only name a referent are kept.
  Other books: as published; bracketed insertions kept. Clear errors are corrected only by hand,
    listed in CORRECT, and shown as "corrected".
"""

# ---------------------------------------------------------------- narrations
# key: (edition-book, section, number as in the dataset's arabicnumber/hadithnumber)
N = [
    # core eight
    dict(id="abudawud-4282", book="abudawud", section=38, num="4282", ref="Sunan Abi Dawud 4282", url="https://sunnah.com/abudawud:4282",
         narrator="'Abd Allah ibn Mas'ud", role="core", marfu=True, translator="Ahmad Hasan"),
    dict(id="abudawud-4284", book="abudawud", section=38, num="4284", ref="Sunan Abi Dawud 4284", url="https://sunnah.com/abudawud:4284",
         narrator="Umm Salama", role="supporting", marfu=True, translator="Ahmad Hasan"),
    dict(id="abudawud-4285", book="abudawud", section=38, num="4285", ref="Sunan Abi Dawud 4285", url="https://sunnah.com/abudawud:4285",
         narrator="Abu Sa'id al-Khudri", role="core", marfu=True, translator="Ahmad Hasan"),
    dict(id="muslim-2913a", book="muslim", section=54, num="2913.01", ref="Sahih Muslim 2913a", url="https://sunnah.com/muslim:2913a",
         narrator="Jabir ibn 'Abd Allah", role="core", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="muslim-156", book="muslim", section=1, num="156", ref="Sahih Muslim 156", url="https://sunnah.com/muslim:156",
         narrator="Jabir ibn 'Abd Allah", role="core", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="bukhari-3448", book="bukhari", section=60, num="3448", ref="Sahih al-Bukhari 3448", url="https://sunnah.com/bukhari:3448",
         narrator="Abu Hurayra", role="core", marfu=True, translator="Muhammad Muhsin Khan"),
    dict(id="muslim-155a", book="muslim", section=1, num="155.01", ref="Sahih Muslim 155a", url="https://sunnah.com/muslim:155a",
         narrator="Abu Hurayra", role="core", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="muslim-155c", book="muslim", section=1, num="155.03", ref="Sahih Muslim 155c", url="https://sunnah.com/muslim:155c",
         narrator="Abu Hurayra", role="core", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="muslim-155d", book="muslim", section=1, num="155.04", ref="Sahih Muslim 155d", url="https://sunnah.com/muslim:155d",
         narrator="Abu Hurayra", role="core", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="muslim-2937a", book="muslim", section=54, num="2937.01", ref="Sahih Muslim 2937a", url="https://sunnah.com/muslim:2937a",
         narrator="al-Nawwas ibn Sam'an", role="core", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="muslim-2937b", book="muslim", section=54, num="2937.02", ref="Sahih Muslim 2937b", url="https://sunnah.com/muslim:2937b",
         narrator="al-Nawwas ibn Sam'an", role="core", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="tirmidhi-3617", book="tirmidhi", section=49, num="3617", ref="Jami' at-Tirmidhi 3617", url="https://sunnah.com/tirmidhi:3617",
         narrator="'Abd Allah ibn Salam", role="core", marfu=False, translator="sunnah.com",
         notes=["Not a saying of the Prophet ﷺ: 'Abd Allah ibn Salam reports what is written in the Tawrah.",
                "al-Tirmidhi: «حسن غريب»."]),
    # context already on the site
    dict(id="muslim-2942a", book="muslim", section=54, num="2942.01", ref="Sahih Muslim 2942a", url="https://sunnah.com/muslim:2942a",
         narrator="Fatima bint Qays", role="context", marfu=True, translator="Abdul Hamid Siddiqui"),
    # small supporting set (plan v2, section 7)
    dict(id="muslim-2897", book="muslim", section=54, num="2897", ref="Sahih Muslim 2897", url="https://sunnah.com/muslim:2897",
         narrator="Abu Hurayra", role="supporting", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="muslim-2943a", book="muslim", section=54, num="2943.01", ref="Sahih Muslim 2943a", url="https://sunnah.com/muslim:2943a",
         narrator="Anas ibn Malik", role="supporting", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="muslim-2943b", book="muslim", section=54, num="2943.02", ref="Sahih Muslim 2943b", url="https://sunnah.com/muslim:2943b",
         narrator="Anas ibn Malik", role="supporting", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="muslim-2940a", book="muslim", section=54, num="2940.01", ref="Sahih Muslim 2940a", url="https://sunnah.com/muslim:2940a",
         narrator="'Abd Allah ibn 'Amr", role="supporting", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="muslim-2882a", book="muslim", section=54, num="2882.01", ref="Sahih Muslim 2882a", url="https://sunnah.com/muslim:2882a",
         narrator="Umm Salama", role="supporting", marfu=True, translator="Abdul Hamid Siddiqui"),
    dict(id="abudawud-4324", book="abudawud", section=39, num="4324", ref="Sunan Abi Dawud 4324", url="https://sunnah.com/abudawud:4324",
         narrator="Abu Hurayra", role="supporting", marfu=True, translator="Ahmad Hasan"),
]

# Siddiqui insertions removed (add meaning not in the Arabic). Glosses not listed here are kept.
STRIP = {
    "muslim-2913a": ["(he would be Imam Mahdi)"],
    "muslim-2937a": ["(his turmoil)", "(near)", "(and safeguard him against his evil)", "(to the path of Truth)",
                     "(and then observe prayer)", "(to a wrong religion)", "(with happiness)",
                     "(at Tur, and they would be so much hard pressed)"],
    "muslim-2942a": ["(of Medina)"],
    "muslim-2882a": ["(in order to kill him)"],
}

# Hand corrections of clear errors (decision 7; approved by the person, Dec 8). Shown as "corrected".
CORRECT = {
    "abudawud-4285": [dict(published="fill the earth will equity", corrected="fill the earth with equity",
                           why='"will" is a typo for "with" (Arabic «يملأ الأرض قسطا»)')],
    "abudawud-4324": [dict(published="He will descent", corrected="He will descend",
                           why='typo (Arabic «وإنه نازل»)')],
}

# Notes shown with a narration (not changes). Kept glosses were approved by the person, Dec 8.
FLAGS = {
    "muslim-2937a": ['Kept gloss "(make these pieces lie at a distance which is generally)": the Arabic is «رمية الغرض», "the distance of an arrow-shot to the target".'],
    "muslim-2882a": ['Kept gloss "(was the governor of Mecca)": the Arabic says only «في أيام ابن الزبير», "in the days of Ibn al-Zubayr".'],
    "muslim-2943a": ['"a barren place" renders «السبخة», "the salt flat".'],
}

# ---------------------------------------------------------------- places
# precision: exact | town | area | region | candidates | river | none
P = [
    dict(id="khalla", short="Between al-Sham and Iraq", name_ar="خلة بين الشام والعراق", name_en="Between al-Sham and Iraq", locator="Steppe between the Euphrates and the Syrian desert",
         precision="region", geometry=dict(type="Point", coordinates=[39.5, 34.0]), radius_km=250,
         notes=["The text names a gap or route between two lands, not a town. Drawn as a soft region."]),
    dict(id="damascus-east", short="Damascus (east)", name_ar="المنارة البيضاء شرقي دمشق", name_en="The white minaret, east of Damascus", locator="Damascus, al-Sham",
         precision="area", geometry=dict(type="Point", coordinates=[36.31, 33.51]), radius_km=4,
         notes=["The text says «شرقي دمشق», east of Damascus.",
                "The eastern minaret of the Umayyad Mosque is popularly called the Minaret of 'Isa; that identification is popular, not textual."]),
    dict(id="ludd", name_ar="باب لد", name_en="The gate of Ludd", locator="al-Lidd, coastal plain of al-Sham",
         precision="town", geometry=dict(type="Point", coordinates=[34.89, 31.95]),
         notes=["The town is known; the gate itself is not located."]),
    dict(id="tur", name_ar="الطور", name_en="Al-Tur", locator="Not determined by the text",
         precision="candidates", geometry=None,
         candidates=[dict(label="Mount Sinai (al-Tur, Sinai)", coordinates=[33.98, 28.54]),
                     dict(label="Jabal al-Tur (Tabor), al-Sham", coordinates=[35.39, 32.69])],
         notes=["The text does not say which mountain is meant.",
                "«الطور» can mean \"a mountain\" in general as well as a named peak.",
                "Shown as two candidates until a verified commentary is cited."]),
    dict(id="tabariyya", name_ar="بحيرة طبرية", name_en="Lake Tabariyya", locator="Sea of Galilee",
         precision="exact", geometry=dict(type="Point", coordinates=[35.58, 32.82]),
         notes=["Live water level on The Three Questions page."]),
    dict(id="jabal-khamar", short="Jabal al-Khamar", name_ar="جبل الخمر، جبل بيت المقدس", name_en="Jabal al-Khamar, the mountain of Bayt al-Maqdis", locator="Hills of Bayt al-Maqdis",
         precision="area", geometry=dict(type="Point", coordinates=[35.23, 31.78]), radius_km=10,
         notes=["al-khamar means dense tree cover. The text identifies it as the mountain of Bayt al-Maqdis."]),
    dict(id="medina", name_ar="المدينة", name_en="Medina", locator="al-Hijaz",
         precision="town", geometry=dict(type="Point", coordinates=[39.611, 24.467])),
    dict(id="medina-hujra", short="The Prophet's house", name_ar="بيت النبي ﷺ", name_en="The Prophet's house, Medina", locator="al-Hujra, Medina",
         precision="exact", geometry=dict(type="Point", coordinates=[39.6122, 24.4672]),
         notes=["Implied by «في البيت» in a weak report (Tirmidhi 3617)."]),
    dict(id="mecca", short="Mecca", name_ar="مكة، البيت", name_en="Mecca, the House", locator="al-Hijaz",
         precision="town", geometry=dict(type="Point", coordinates=[39.8262, 21.4225])),
    dict(id="medina-sabakha", short="Salt flat (al-Juruf)", name_ar="السبخة، سبخة الجرف", name_en="The salt flat by Medina (al-Juruf)", locator="Outside Medina",
         precision="area", geometry=dict(type="Point", coordinates=[39.58, 24.52]), radius_km=6,
         notes=["Approximate. 2943b names «سبخة الجرف»; the exact extent is not fixed by the text."]),
    dict(id="bayda", short="al-Bayda'", name_ar="بيداء المدينة", name_en="Al-Bayda' of Medina", locator="Plain south-west of Medina",
         precision="area", geometry=dict(type="Point", coordinates=[39.54, 24.41]), radius_km=8,
         notes=["The hadith says «ببيداء من الأرض», a plain. «هي بيداء المدينة» is the identification of Abu Ja'far, a narrator, not the Prophet's words."]),
    dict(id="amaq-dabiq", short="al-A'maq or Dabiq", name_ar="الأعماق أو دابق", name_en="Al-A'maq or Dabiq", locator="Northern al-Sham",
         precision="candidates", geometry=None,
         candidates=[dict(label="al-A'maq (the 'Amq plain)", coordinates=[36.40, 36.33]),
                     dict(label="Dabiq", coordinates=[37.27, 36.54])],
         notes=["The text itself says «بالأعماق أو بدابق», \"at al-A'maq or Dabiq\"."]),
    dict(id="constantinople", name_ar="قسطنطينية", name_en="Constantinople", locator="On the Bosphorus",
         precision="town", geometry=dict(type="Point", coordinates=[28.98, 41.01])),
    dict(id="sham", name_ar="الشام", name_en="Al-Sham", locator="The lands of al-Sham",
         precision="region", geometry=dict(type="Point", coordinates=[36.5, 33.5]), radius_km=300),
    dict(id="the-east", name_ar="من قبل المشرق", name_en="From the east", locator="Unspecified",
         precision="none", geometry=None,
         notes=["No point is drawn; a direction arrow only (Muslim 2942a)."]),
]

# ---------------------------------------------------------------- actors
A = [
    dict(id="dajjal", name_ar="المسيح الدجال", name_en="The Dajjal"),
    dict(id="isa", name_ar="عيسى ابن مريم عليه السلام", name_en="'Isa ibn Maryam"),
    dict(id="mahdi", name_ar="المهدي", name_en="The Mahdi",
         notes=["Muslim 2913a says «خليفة», a caliph, and Muslim 156 says «أميرهم», their commander; neither text uses the word Mahdi. "
                "They are labelled the Mahdi following other narrations and the scholars."]),
    dict(id="yajuj", name_ar="يأجوج ومأجوج", name_en="Ya'juj and Ma'juj"),
    dict(id="believers", name_ar="المؤمنون", name_en="The believers"),
    dict(id="rum", name_ar="الروم", name_en="Al-Rum"),
    dict(id="prophet", name_ar="النبي ﷺ", name_en="The Prophet ﷺ"),
]

# ---------------------------------------------------------------- chapters (sections of the timeline page)
C = [
    dict(id="prophet", title="In the Prophet's time ﷺ", seqs=(1, 9),
         intro="Where the texts were spoken. This part is history."),
    dict(id="beside", title="Texts whose place in the order is not stated", seqs=(10, 19),
         intro="These narrations name no time relative to the others, so they stand beside the sequence, not on it."),
    dict(id="battle", title="The great battle and Constantinople", seqs=(20, 29),
         intro="Muslim 2897 gives this order itself, ending with the Dajjal coming out in al-Sham."),
    dict(id="dajjal", title="The Dajjal's forty days", seqs=(30, 32),
         intro="From al-Nawwas ibn Sam'an's narration (Muslim 2937a), the spine of this timeline."),
    dict(id="isa", title="'Isa ibn Maryam descends", seqs=(33, 38), intro=""),
    dict(id="yajuj", title="Ya'juj and Ma'juj", seqs=(39, 43), intro=""),
    dict(id="end", title="The years after, the wind, and the Hour", seqs=(44, 49), intro=""),
]

# ---------------------------------------------------------------- events
# era: history | foretold.   band: spine | beside | dajjal-time | isa-time
# relations: type after|during|same-moment ; link stated|scholars|not-stated ; source narration id
# A "scholars" link with no source is marked needs_citation and listed in the review table.
def ev(id, seq, era, band, title, actors, places, evidence, relations=(), accounts=None, duration=None, notes=(), route_from=None):
    return dict(id=id, seq=seq, era=era, band=band, title_en=title, actors=list(actors), places=list(places),
                evidence=list(evidence), relations=list(relations), accounts=accounts, duration=duration,
                notes=list(notes), route_from=route_from)

def x(n, ar, en):
    return dict(narration=n, ar=ar, en=en)

def after(e, link, src=None):
    return dict(type="after", event=e, link=link, source=src)

def during(e, link, src=None):
    return dict(type="during", event=e, link=link, source=src)

def same(e, link, src=None):
    return dict(type="same-moment", event=e, link=link, source=src)

E = [
    # --- prophetic era (history)
    ev("prophet-warns", 1, "history", "spine", "The Prophet ﷺ describes the Dajjal one morning", ["prophet"], [],
       [x("muslim-2937a", "ذكر رسول الله صلى الله عليه وسلم الدجال ذات غداة",
          "Allah's Messenger (ﷺ) made a mention of the Dajjal one day in the morning.")]),
    ev("tamim-report", 2, "history", "spine", "The Prophet ﷺ relates Tamim al-Dari's account from the minbar", ["prophet"], ["medina"],
       [x("muslim-2942a", "فلما قضى رسول الله صلى الله عليه وسلم صلاته جلس على المنبر وهو يضحك",
          "When Allah's Messenger (ﷺ) had finished his prayer, he sat on the pulpit smiling")],
       notes=["Tamim al-Dari accepted Islam in 9 AH. The chained man of this account says he is in «بحر الشام أو بحر اليمن»… then «من قبل المشرق»; no point is drawn for the island."]),

    # --- beside the spine: the Mahdi
    ev("mahdi-raised", 10, "foretold", "beside", "A man of the Prophet's family fills the earth with justice", ["mahdi"], [],
       [x("abudawud-4282", "يملأ الأرض قسطا وعدلا كما ملئت ظلما وجورا",
          "who will fill the earth with equity and justice as it has been filled with oppression and tyranny"),
        x("abudawud-4282", "لا تذهب أو لا تنقضي الدنيا حتى يملك العرب رجل من أهل بيتي يواطئ اسمه اسمي",
          "The world will not pass away before the Arabs are ruled by a man of my family whose name will be the same as mine."),
        x("abudawud-4284", "المهدي من عترتي من ولد فاطمة", "The Mahdi will be of my family, of the descendants of Fatimah.")],
       notes=["No place is named in these narrations.", "Its position relative to the Dajjal and 'Isa is not stated in these texts; see the Muslim 156 card."]),
    ev("mahdi-seven-years", 11, "foretold", "beside", "The Mahdi rules seven years", ["mahdi"], [],
       [x("abudawud-4285", "المهدي مني أجلى الجبهة أقنى الأنف", "The Mahdi will be of my stock, and will have a broad forehead a prominent nose."),
        x("abudawud-4285", "يملك سبع سنين", "he will rule for seven years")],
       duration="7 years (Abu Dawud 4285)",
       notes=["Graders differ on 4285; the card shows each grade."]),
    ev("caliph-wealth", 12, "foretold", "beside", "A caliph in the last of the Ummah scatters wealth uncounted", ["mahdi"], [],
       [x("muslim-2913a", "يكون في آخر أمتي خليفة يحثي المال حثيا لا يعده عددا",
          "there would be a caliph in the last (period) of my Ummah who would freely give handfuls of wealth to the people without counting it.")],
       notes=["Siddiqui's \"(he would be Imam Mahdi)\" is not in the Arabic and is removed; the students only answered «لا» when asked if it was 'Umar ibn 'Abd al-'Aziz."]),

    # --- beside: the army swallowed (no link to the Mahdi in a sahih text)
    ev("army-swallowed", 13, "foretold", "beside", "One seeks refuge at the House; the army sent against him is swallowed", [], ["mecca", "bayda"],
       [x("muslim-2882a", "يعوذ عائذ بالبيت فيبعث إليه بعث فإذا كانوا ببيداء من الأرض خسف بهم",
          "a seeker of refuge would seek refuge in the Sacred House and an army would be sent to him (in order to kill him) and when it would enter a plain ground, it would be made to sink."),
        x("muslim-2882a", "هي بيداء المدينة", "This plain, ground means the plain ground of Medina")],
       notes=["The text does not name the one who seeks refuge. Linking him to the Mahdi rests on Abu Dawud 4286, graded da'if."]),

    # --- the great battle (Muslim 2897)
    ev("rum-land", 20, "foretold", "beside", "Al-Rum land at al-A'maq or Dabiq; an army comes from Medina", ["rum", "believers"], ["amaq-dabiq", "medina"],
       [x("muslim-2897", "لا تقوم الساعة حتى ينزل الروم بالأعماق أو بدابق فيخرج إليهم جيش من المدينة",
          "The Last Hour would not come until the Romans would land at al-A'maq or in Dabiq. An army consisting of the best (soldiers) of the people of the earth at that time will come from Medina")],
       route_from="medina"),
    ev("battle-thirds", 21, "foretold", "beside", "The battle: a third flee, a third are martyred, a third win", ["rum", "believers"], ["amaq-dabiq"],
       [x("muslim-2897", "فينهزم ثلث لا يتوب الله عليهم أبدا ويقتل ثلثهم أفضل الشهداء عند الله ويفتتح الثلث",
          "a third (part) of the army would run away, whom Allah will never forgive. A third (part of the army) which would be constituted of excellent martyrs in Allah's eye, would be killed and the third who would never be put to trial would win")],
       relations=[after("rum-land", "stated", "muslim-2897")]),
    ev("constantinople", 22, "foretold", "beside", "Constantinople is conquered; a false cry that the Dajjal has come", ["believers"], ["constantinople"],
       [x("muslim-2897", "فيفتتحون قسطنطينية", "they would be conquerors of Constantinople."),
        x("muslim-2897", "إذ صاح فيهم الشيطان إن المسيح قد خلفكم في أهليكم فيخرجون وذلك باطل",
          "the Satan would cry: The Dajjal has taken your place among your family. They would then come out, but it would be of no avail.")],
       relations=[after("battle-thirds", "stated", "muslim-2897")]),
    ev("dajjal-in-sham", 23, "foretold", "beside", "When they reach al-Sham, he comes out", ["dajjal", "believers"], ["sham"],
       [x("muslim-2897", "فإذا جاءوا الشأم خرج", "And when they would come to Syria, he would come out")],
       relations=[after("constantinople", "stated", "muslim-2897"), same("dajjal-emerges", "scholars")],
       route_from="constantinople"),

    # --- the spine (Muslim 2937a)
    ev("dajjal-emerges", 30, "foretold", "spine", "The Dajjal emerges between al-Sham and Iraq", ["dajjal"], ["khalla"],
       [x("muslim-2937a", "إنه خارج خلة بين الشأم والعراق فعاث يمينا وعاث شمالا",
          "He would appear on the way between Syria and Iraq and would spread mischief right and left."),
        x("muslim-2937a", "أربعون يوما يوم كسنة ويوم كشهر ويوم كجمعة وسائر أيامه كأيامكم",
          "For forty days, one day like a year and one day like a month and one day like a week and the rest of the days would be like your days.")],
       duration="40 days: a day like a year, a day like a month, a day like a week, the rest like your days (Muslim 2937a)"),
    ev("dajjal-trials", 31, "foretold", "dajjal-time", "His trials: rain for those who follow him, drought for those who refuse", ["dajjal"], [],
       [x("muslim-2937a", "فيأمر السماء فتمطر والأرض فتنبت",
          "He would then give command to the sky and there would be rainfall upon the earth and it would grow crops."),
        x("muslim-2937a", "فيصبحون ممحلين ليس بأيديهم شىء من أموالهم",
          "there would be drought for them and nothing would be left with them in the form of wealth."),
        x("muslim-2937a", "ثم يدعو رجلا ممتلئا شبابا فيضربه بالسيف فيقطعه جزلتين",
          "He would then call a person brimming with youth and strike him with the sword and cut him into two pieces")],
       relations=[after("dajjal-emerges", "stated", "muslim-2937a")]),
    ev("dajjal-mecca-medina", 32, "foretold", "dajjal-time", "Every land but Mecca and Medina; Medina shakes three times", ["dajjal"], ["mecca", "medina", "medina-sabakha"],
       [x("muslim-2943a", "ليس من بلد إلا سيطؤه الدجال إلا مكة والمدينة",
          "There will be no land which would not be covered by the Dajjal but Mecca and Medina"),
        x("muslim-2943a", "فترجف المدينة ثلاث رجفات يخرج إليه منها كل كافر ومنافق",
          "it would rock three times that every unbeliever and hypocrite would get out of it towards him"),
        x("muslim-2943b", "فيأتي سبخة الجرف فيضرب رواقه", "pitch his tent in the waste-land of Juruf")],
       relations=[during("dajjal-emerges", "not-stated")],
       notes=["Within his forty days; the point in that period is not stated."]),
    ev("isa-descends", 33, "foretold", "spine", "'Isa descends at the white minaret east of Damascus", ["isa"], ["damascus-east"],
       [x("muslim-2937a", "إذ بعث الله المسيح ابن مريم فينزل عند المنارة البيضاء شرقي دمشق بين مهرودتين واضعا كفيه على أجنحة ملكين",
          "Allah would send Jesus, son of Mary, and he will descend at the white minaret in the eastern side of Damascus wearing two garments lightly dyed with saffron and placing his hands on the wings of two Angels.")],
       relations=[after("dajjal-trials", "stated", "muslim-2937a")]),
    ev("prayer-commander", 34, "foretold", "spine", "The Mahdi asks 'Isa to lead the prayer; he declines", ["isa", "mahdi", "believers"], [],
       [x("muslim-156", "لا تزال طائفة من أمتي يقاتلون على الحق ظاهرين إلى يوم القيامة",
          "A section of my people will not cease fighting for the Truth and will prevail till the Day of Resurrection."),
        x("muslim-156", "فينزل عيسى ابن مريم صلى الله عليه وسلم فيقول أميرهم تعال صل لنا فيقول لا إن بعضكم على بعض أمراء تكرمة الله هذه الأمة",
          "Jesus son of Mary would then descend and their (Muslims') commander would invite him to come and lead them in prayer, but he would say: No, some amongst you are commanders over some (amongst you). This is the honour from Allah for this Ummah"),
        x("muslim-155d", "كيف أنتم إذا نزل ابن مريم فيكم وإمامكم منكم",
          "What will be your state when the son of Mary descends amongst you and there will be an Imam amongst you?")],
       relations=[same("isa-descends", "scholars")], accounts="who-leads-prayer",
       notes=["The Arabic says «أميرهم», their commander; the name Mahdi comes from other narrations and the scholars."]),
    ev("isa-leads-them", 35, "foretold", "beside", "In al-Sham, at prayer time, 'Isa descends and leads them", ["isa", "believers", "dajjal"], ["sham"],
       [x("muslim-2897", "إذ أقيمت الصلاة فينزل عيسى ابن مريم فأمهم",
          "the time of prayer shall come and then Jesus (peace be upon him) son of Mary would descend and would lead them."),
        x("muslim-2897", "فإذا رآه عدو الله ذاب كما يذوب الملح في الماء",
          "When the enemy of Allah would see him, it would (disappear) just as the salt dissolves itself in water")],
       relations=[after("dajjal-in-sham", "stated", "muslim-2897"), same("isa-descends", "scholars")], accounts="who-leads-prayer",
       notes=["«فأمهم»: here he leads them; in Muslim 156 he declines. Both accounts are shown, with no reconciliation of our own."]),
    ev("dajjal-killed", 36, "foretold", "spine", "'Isa pursues the Dajjal and kills him at the gate of Ludd", ["isa", "dajjal"], ["ludd"],
       [x("muslim-2937a", "فيطلبه حتى يدركه بباب لد فيقتله",
          "He would then search for him (Dajjal) until he would catch hold of him at the gate of Ludd and would kill him."),
        x("muslim-2897", "ولكن يقتله الله بيده فيريهم دمه في حربته",
          "Allah would kill them by his hand and he would show them their blood on his lance"),
        x("muslim-2940a", "فيبعث الله عيسى ابن مريم كأنه عروة بن مسعود فيطلبه فيهلكه",
          "And Allah would then send Jesus son of Mary who would resemble 'Urwa b Mas'ud. He (Jesus Christ) would chase him and kill him."),
        x("abudawud-4324", "ويهلك المسيح الدجال", "He will destroy the Antichrist")],
       relations=[after("isa-descends", "stated", "muslim-2937a"), after("isa-leads-them", "stated", "muslim-2897")],
       route_from="damascus-east"),
    ev("protected-people", 37, "foretold", "spine", "'Isa wipes the faces of those Allah protected", ["isa", "believers"], [],
       [x("muslim-2937a", "ثم يأتي عيسى ابن مريم قوم قد عصمهم الله منه فيمسح عن وجوههم ويحدثهم بدرجاتهم في الجنة",
          "Then a people whom Allah had protected would come to Jesus, son of Mary, and he would wipe their faces and would inform them of their ranks in Paradise")],
       relations=[after("dajjal-killed", "stated", "muslim-2937a")]),
    ev("isa-rule", 38, "foretold", "isa-time", "'Isa judges justly: the cross broken, the jizya removed, wealth refused", ["isa"], [],
       [x("bukhari-3448", "ليوشكن أن ينزل فيكم ابن مريم حكما عدلا فيكسر الصليب ويقتل الخنزير ويضع الجزية ويفيض المال حتى لا يقبله أحد",
          "surely (Jesus,) the son of Mary will soon descend amongst you and will judge mankind justly (as a Just Ruler); he will break the Cross and kill the pigs and there will be no Jizya (i.e. taxation taken from non Muslims). Money will be in abundance so that nobody will accept it"),
        x("muslim-155c", "ولتذهبن الشحناء والتباغض والتحاسد", "Spite, mutual hatred and jealousy against one another will certainly disappear"),
        x("abudawud-4324", "ويهلك الله في زمانه الملل كلها إلا الإسلام ويهلك المسيح الدجال",
          "Allah will perish all religions except Islam. He will destroy the Antichrist")],
       relations=[during("isa-descends", "not-stated")],
       notes=["Placed within his descent and rule. Its order relative to Ya'juj and Ma'juj is not stated, so it is drawn as a band across his time, not a point."]),
    ev("tur-withdrawal", 39, "foretold", "spine", "Revelation: take My servants to al-Tur; Ya'juj and Ma'juj are released", ["isa", "believers", "yajuj"], ["tur"],
       [x("muslim-2937a", "إني قد أخرجت عبادا لي لا يدان لأحد بقتالهم فحرز عبادي إلى الطور",
          "I have brought forth from amongst My servants such people against whom none would be able to fight; you take these people safely to Tur."),
        x("muslim-2937a", "ويبعث الله يأجوج ومأجوج وهم من كل حدب ينسلون",
          "And then Allah would send Gog and Magog and they would swarm down from every slope.")],
       relations=[after("protected-people", "stated", "muslim-2937a")], route_from="ludd"),
    ev("lake-drunk", 40, "foretold", "spine", "Lake Tabariyya is drunk dry", ["yajuj"], ["tabariyya"],
       [x("muslim-2937a", "فيمر أوائلهم على بحيرة طبرية فيشربون ما فيها ويمر آخرهم فيقولون لقد كان بهذه مرة ماء",
          "The first of them would pass the lake of Tiberias and drink out of it. And when the last of them would pass, he would say: There was once water there.")],
       relations=[after("tur-withdrawal", "stated", "muslim-2937a")],
       notes=["The reading above is today's level, from The Three Questions page. A low lake today is a reminder, not a sign that these events are near."]),
    ev("jabal-khamar", 41, "foretold", "spine", "They reach Jabal al-Khamar and shoot at the sky", ["yajuj"], ["jabal-khamar"],
       [x("muslim-2937b", "ثم يسيرون حتى ينتهوا إلى جبل الخمر وهو جبل بيت المقدس فيقولون لقد قتلنا من في الأرض هلم فلنقتل من في السماء",
          "Gog and Magog would walk until they would reach the mountain of al-Khamar and it is a mountain of Bait-ul-Maqdis and they would say:We have killed those who are upon the earth. Let us now kill those who are In the sky")],
       relations=[after("lake-drunk", "stated", "muslim-2937b")], route_from="tabariyya"),
    ev("yajuj-perish", 42, "foretold", "spine", "'Isa and his companions are besieged; Ya'juj and Ma'juj perish", ["isa", "believers", "yajuj"], ["tur"],
       [x("muslim-2937a", "ويحصر نبي الله عيسى وأصحابه حتى يكون رأس الثور لأحدهم خيرا من مائة دينار",
          "Jesus and his companions would then be besieged here (at Tur, and they would be so much hard pressed) that the head of the ox would be dearer to them than one hundred dinars"),
        x("muslim-2937a", "فيرسل الله عليهم النغف في رقابهم فيصبحون فرسى كموت نفس واحدة",
          "Who would send to them insects (which would attack their necks) and in the morning they would perish like one single person.")],
       relations=[after("jabal-khamar", "stated", "muslim-2937b")],
       notes=["2937b gives Jabal al-Khamar as an addition after the words about the lake, and says the rest is as in 2937a."]),
    ev("earth-blessed", 43, "foretold", "spine", "Birds carry them away; rain washes the earth; blessing returns", ["isa", "believers"], [],
       [x("muslim-2937a", "فيرسل الله طيرا كأعناق البخت فتحملهم فتطرحهم حيث شاء الله",
          "Who would send birds whose necks would be like those of Bactrian camels and they would carry them and throw them where God would will."),
        x("muslim-2937a", "ثم يقال للأرض أنبتي ثمرتك وردي بركتك",
          "Then the earth would be told to bring forth its fruit and restore its blessing")],
       relations=[after("yajuj-perish", "stated", "muslim-2937a")]),
    ev("seven-years", 44, "foretold", "isa-time", "People live seven years with no rancour between two", ["believers"], [],
       [x("muslim-2940a", "ثم يمكث الناس سبع سنين ليس بين اثنين عداوة",
          "Then people would live for seven years that there would be no rancour between two persons.")],
       relations=[after("dajjal-killed", "stated", "muslim-2940a")], accounts="isa-duration",
       duration="7 years (Muslim 2940a)",
       notes=["In 2940a the Dajjal stays «أربعين», and the narrator adds «لا أدري أربعين يوما أو أربعين شهرا أو أربعين عاما», \"I do not know whether forty days, forty months or forty years\"; Muslim 2937a says forty days."]),
    ev("isa-forty-years", 45, "foretold", "isa-time", "'Isa stays forty years, dies, and the Muslims pray over him", ["isa"], [],
       [x("abudawud-4324", "فيمكث في الأرض أربعين سنة ثم يتوفى فيصلي عليه المسلمون",
          "will live on the earth for forty years and then he will die. The Muslims will pray over him")],
       relations=[after("dajjal-killed", "stated", "abudawud-4324")], accounts="isa-duration",
       duration="40 years (Abu Dawud 4324)",
       notes=["Muslim 2940a gives seven years without rancour; a different measure. Both are shown, with no reconciliation of our own."]),
    ev("isa-burial", 46, "foretold", "isa-time", "'Isa buried beside the Prophet ﷺ (weak report)", ["isa", "prophet"], ["medina-hujra"],
       [x("tirmidhi-3617", "مكتوب في التوراة صفة محمد وعيسى ابن مريم يدفن معه",
          "The description of Muhammad is written in the Tawrah, [and the description that] 'Eisa will be buried next to him.")],
       relations=[after("isa-forty-years", "not-stated")],
       notes=["'Abd Allah ibn Salam's report of the Tawrah, not the Prophet's words. Graded da'if by al-Albani and Ahmad Shakir; hidden by default."]),
    ev("pleasant-wind", 47, "foretold", "spine", "A pleasant wind takes the soul of every believer", ["believers"], ["sham"],
       [x("muslim-2937a", "إذ بعث الله ريحا طيبة فتأخذهم تحت آباطهم فتقبض روح كل مؤمن وكل مسلم",
          "Allah would send a pleasant wind which would soothe (people) even under their armpits, and would take the life of every Muslim"),
        x("muslim-2940a", "ثم يرسل الله ريحا باردة من قبل الشأم",
          "Then Allah would send cold wind from the side of Syria")],
       relations=[after("earth-blessed", "stated", "muslim-2937a"), after("seven-years", "stated", "muslim-2940a")],
       notes=["2940a gives its direction: «من قبل الشأم», from the side of al-Sham. Drawn as a direction, not a place."]),
    ev("the-hour", 48, "foretold", "spine", "The worst of people remain, and on them the Hour is established", [], [],
       [x("muslim-2937a", "ويبقى شرار الناس يتهارجون فيها تهارج الحمر فعليهم تقوم الساعة",
          "only the wicked would survive who would commit adultery like asses and the Last Hour would come to them")],
       relations=[after("pleasant-wind", "stated", "muslim-2937a")]),
]
