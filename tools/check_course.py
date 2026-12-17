"""Offline checks for IDs, translations and bilingual exercise references."""
import csv
import re
from collections import Counter, defaultdict
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "public" / "data"
REFERENCE = re.compile(r"\{([^{}|]+)\|#(\d+)\}")


def read_table(name):
    with (DATA / f"{name}.csv").open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source, delimiter=";", strict=True):
            if None in row or None in row.values():
                raise ValueError(f"{name}.csv enthält eine fehlerhafte Zeile: {row}")
            yield row


def indexed(name):
    rows = {}
    for row in read_table(name):
        key = row["id"]
        if not key.isdecimal() or int(key) <= 0 or key in rows:
            raise ValueError(f"{name}.csv enthält eine doppelte oder ungültige ID: {key}")
        rows[key] = row
    return rows


def check_reading_index(terms):
    seen = set()
    for row in read_table("reading"):
        key = row["fr_id"]
        if not key.isdecimal() or int(key) <= 0 or key in seen:
            raise ValueError(f"Ungültige oder doppelte Wort-ID in reading.csv: {key}")
        if key in terms and terms[key]["lang"] != "fr":
            raise ValueError(f"Keine französische Wort-ID in reading.csv: {key}")
        seen.add(key)
        forms = row["forms"].split()
        if forms != sorted(set(forms)) or not all(word.isalpha() for word in forms):
            raise ValueError(f"Ungültige Wortformen in reading.csv für Wort {key}")
    if not seen:
        raise ValueError("Leerer Leseindex")
    # Local edits can add or remove words between index builds.
    french = {key for key, term in terms.items() if term["lang"] == "fr"}
    if french != seen:
        print(f"Leseindex aktualisieren: {len(french - seen)} neue, {len(seen - french)} alte IDs")


def check_sources(sentences):
    credited = set()
    for row in read_table("quellen"):
        if row["Inhalt"] != "Tatoeba":
            continue
        key = row["ID im Kurs"]
        if key not in sentences or key in credited:
            raise ValueError(f"Unbekannter oder doppelt belegter Satz {key}")
        credited.add(key)
        for lang, suffix in (("fr", "FR / Quelle"), ("de", "DE")):
            link = row[f"Link {suffix}"]
            if not row[f"Urheber {suffix}"].strip() or not re.fullmatch(
                rf"https://tatoeba\.org/{lang}/sentences/show/[1-9]\d*", link
            ):
                raise ValueError(f"Urheber oder Original fehlt bei Satz {key} ({lang})")
        if not row["Zuordnung / Bearbeitung"].strip() or row["Lizenz"] != "CC BY 2.0 FR":
            raise ValueError(f"Zuordnung oder Lizenz prüfen bei Satz {key}")
    if not credited:
        raise ValueError("Tatoeba-Einzelbelege fehlen")
    print(f"{len(credited)} Satzpaare mit Tatoeba-Einzelbelegen")


def check():
    terms = indexed("terms")
    sentences = indexed("sentences")
    for key, term in terms.items():
        if term["lang"] not in ("fr", "de") or not term["term_text"].strip():
            raise ValueError(f"Fehlender Text oder ungültige Sprache bei Wort {key}")

    links = defaultdict(set)
    examples = set()
    for row in read_table("term_links"):
        fr, de = row["fr_id"], row["de_id"]
        if fr not in terms or de not in terms:
            raise ValueError(f"Unbekannte Wort-ID im Übersetzungspaar {fr}/{de}")
        if terms[fr]["lang"] != "fr" or terms[de]["lang"] != "de" or de in links[fr]:
            raise ValueError(f"Ungültiges oder doppeltes Übersetzungspaar {fr}/{de}")
        links[fr].add(de)
        links[de].add(fr)

    for number, row in sentences.items():
        refs = set()
        for lang in ("fr", "de"):
            plain = REFERENCE.sub("", row[lang])
            if not row[lang].strip() or "{" in plain or "}" in plain:
                raise ValueError(f"Satz {number} ({lang}) ist leer oder enthält offene Verweise")
            for _, key in REFERENCE.findall(row[lang]):
                if key not in terms or terms[key]["lang"] != lang:
                    raise ValueError(f"Satz {number} ({lang}) verweist auf #{key}")
                refs.add(key)
        for key in refs:
            if refs.intersection(links[key]):
                examples.add(key)

    # A reading card is an explicit, bilingual alternative to a sentence pair.
    # A tag alone must never mask a missing translation or a broken sentence.
    cards = set()
    for key, term in terms.items():
        if term["lang"] != "fr" or "Lesewortschatz" not in term["tags"].split(","):
            continue
        if key in examples:
            continue
        if len(links[key]) != 1:
            raise ValueError(f"Wortkarte {key} braucht genau eine Übersetzung")
        partner = next(iter(links[key]))
        for word in (key, partner):
            if not re.fullmatch(r"[^\W\d_]+(?:-[^\W\d_]+)*", terms[word]["term_text"]):
                raise ValueError(f"Ungeeignete Wortkarte {word}")
        cards.add(key)
        if "Lesewortschatz" in terms[partner]["tags"].split(","):
            cards.add(partner)

    missing = terms.keys() - examples - cards
    if missing:
        ids = ", ".join(sorted(missing, key=int)[:20])
        raise ValueError(f"{len(missing)} Einträge ohne verknüpftes Satzpaar. Wort-IDs: {ids}")

    for row in read_table("term_relations"):
        for key in ("source", "target"):
            if row[key] not in terms:
                raise ValueError(f"Ungültige Wortbeziehung {row}")
    for row in read_table("exercise_overrides"):
        if row["sentence"] not in sentences or row["term"] not in terms:
            raise ValueError(f"Ungültige Übungsausnahme {row}")

    check_reading_index(terms)
    check_sources(sentences)

    counts = Counter(t["lang"] for t in terms.values())
    verbs = {key for key, t in terms.items() if t["lang"] == "fr" and t["category"] == "verb"}
    basic = {key for key in verbs if "Grundverben" in map(str.strip, terms[key]["tags"].split(","))}
    print(f"{counts['fr']} FR · {counts['de']} DE · {len(sentences)} Satzpaare")
    print(f"{len(verbs)} französische Verben, davon {len(basic)} Grundverben")
    print(f"{len(examples)} Einträge mit beidseitig verknüpften Beispielen")
    print(f"{sum(terms[k]['lang'] == 'fr' for k in cards)} französische Lesekarten")


if __name__ == "__main__":
    check()
