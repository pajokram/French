"""Build the French reading order and offline inflection index from Lexique 3.83."""
import argparse
import csv
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data"
PARTS = {"NOM": "noun", "ADJ": "adjective", "VER": "verb", "AUX": "verb", "ADV": "other"}
# Start with concrete, useful words rather than all high-frequency function words at once.
FIRST = """
bonjour merci salut oui non bien bonsoir ami famille mère père frère sœur enfant parents
maison porte chambre table chaise fenêtre lit jardin eau pain lait café pomme manger boire aimer
jour matin soir nuit demain hier heure semaine petit grand nouveau vieux beau chaud froid bon
être avoir aller venir faire dire voir savoir lire écrire parler écouter demander répondre comprendre apprendre
ville rue école travail voiture train bus gare marcher courir arriver partir entrer sortir attendre rester
""".split()
ELISIONS = {"le": "l", "de": "d", "que": "qu", "ne": "n", "ce": "c", "je": "j", "me": "m",
            "te": "t", "se": "s", "lorsque": "lorsqu", "puisque": "puisqu", "jusqu'à": "jusqu"}


def normalize(text):
    return text.lower().replace("’", "'").replace("oeu", "œu").replace("oeil", "œil")


def lemma(term):
    return normalize(re.sub(r"{[^{}]*}", "", term["term_text"]).strip())


def order_starters(terms):
    """Keep the frequency bands intact and open each stage with a shared topic."""
    plan = json.loads((ROOT / "src/shared/reading-plan.json").read_text(encoding="utf-8"))
    groups = defaultdict(list)
    for rank, term in enumerate(terms):
        if "Lesewortschatz" in term["tags"].split(","):
            stage = "reading" if rank < plan["specialist"]["from"] else "specialist"
        elif term["level"] == "A":
            stage = "start" if rank < plan["everyday"]["from"] else "everyday"
        elif term["level"] == "B":
            stage = "conversation" if rank < plan["reports"]["from"] else "reports"
        else:
            stage = "nuance"
        groups[stage].append(term)
    for stage, group in groups.items():
        words = plan.get(stage, {}).get("first", [])
        positions = {word: i for i, word in enumerate(words)}
        yield from sorted(group, key=lambda term: positions.get(lemma(term), len(words)))


def build(lexique):
    frequency, forms = Counter(), defaultdict(set)
    with lexique.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source, delimiter="\t"):
            word = normalize(row["ortho"])
            base = normalize(row["lemme"])
            category = PARTS.get(row["cgram"])
            if not category:
                continue
            key = base, category
            frequency[key] = max(frequency[key], .75 * float(row["freqlemlivres"]) +
                                 .25 * float(row["freqlemfilms2"]))
            if word != base and word.isalpha():
                forms[key].add(word)

    with (DATA / "terms.csv").open(encoding="utf-8-sig", newline="") as source:
        terms = [t for t in csv.DictReader(source, delimiter=";") if t["lang"] == "fr"]

    def priority(term):
        text = lemma(term)
        tags = term["tags"].split(",")
        if text in FIRST and term["level"] == "A":
            return 0, FIRST.index(text), int(term["id"])
        # Keep the existing level as a guardrail, then order by written and spoken frequency.
        band = {"A": 1, "B": 2, "C": 3}.get(term["level"], 3)
        score = frequency[text, term["category"]]
        if "Lesewortschatz" in tags:
            band = 4
        if "Grundverben" in tags or "Grundwortschatz" in tags:
            score += 1
        return band, -score, int(term["id"])

    with (DATA / "reading.csv").open("w", encoding="utf-8", newline="") as output:
        writer = csv.writer(output, delimiter=";", lineterminator="\n")
        writer.writerow(["fr_id", "forms"])
        for term in order_starters(sorted(terms, key=priority)):
            text = lemma(term)
            variants = forms[text, term["category"]].copy()
            if text in ELISIONS:
                variants.add(ELISIONS[text])
            # Lexique lists the interrogative determiners as separate lemmas.
            if text == "quel":
                variants.update(("quelle", "quels", "quelles"))
            writer.writerow([term["id"], " ".join(sorted(variants))])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lexique", type=Path)
    build(parser.parse_args().lexique)
