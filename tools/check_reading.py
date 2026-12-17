"""Vergleicht die Wortformen in lokalen französischen Texten mit dem Kurs."""
import argparse
import bz2
import re
import unicodedata
from collections import Counter
from pathlib import Path

from build_reading import lemma, normalize
from check_course import REFERENCE, read_table


def vocabulary():
    terms = {row["id"]: lemma(row) for row in read_table("terms") if row["lang"] == "fr"}
    known = set(terms.values())
    for row in read_table("reading"):
        if row["fr_id"] in terms:
            known.update(row["forms"].split())
    return known


def tokens(text):
    text = normalize(unicodedata.normalize("NFC", text))
    return Counter(re.findall(r"[^\W\d_]+", text))


def text_counts(path):
    # Skip the English notices in plain-text editions from Project Gutenberg.
    text = path.read_text(encoding="utf-8-sig")
    text = re.split(r"^\*{3} START OF .*?\*{3}", text, maxsplit=1, flags=re.M)[-1]
    text = re.split(r"^\*{3} END OF ", text, maxsplit=1, flags=re.M)[0]
    return tokens(text)


def tatoeba_counts(path):
    def cleaned(text):
        return " ".join(normalize(text).split())

    used = {row["Link FR / Quelle"].split("/")[-1] for row in read_table("quellen")
            if row["Inhalt"] == "Tatoeba"}
    examples = {cleaned(REFERENCE.sub(r"\1", row["fr"])) for row in read_table("sentences")}
    counts = Counter()
    sentences = 0
    with bz2.open(path, "rt", encoding="utf-8-sig") as source:
        for line in source:
            key, lang, text, *_ = line.split("\t")
            if lang != "fra" or key in used or cleaned(text) in examples:
                continue
            counts.update(tokens(text))
            sentences += 1
    return sentences, counts


def report(name, counts, known):
    size = sum(counts.values())
    hits = sum(count for word, count in counts.items() if word in known)
    if size:
        print(f"{name} · {hits} von {size} Wortvorkommen gefunden ({hits / size:.2%})")
    else:
        print(f"{name} · keine Wörter")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("texts", type=Path, nargs="*", help="Textdateien in UTF-8")
    parser.add_argument("--tatoeba", type=Path, help="fra_sentences_detailed.tsv.bz2 ohne Kurssätze auswerten")
    args = parser.parse_args()
    if not args.texts and not args.tatoeba:
        parser.error("Bitte Textdateien oder einen Tatoeba-Export angeben.")
    known = vocabulary()
    total = Counter()
    for path in args.texts:
        counts = text_counts(path)
        report(path.name, counts, known)
        total.update(counts)
    if args.tatoeba:
        sentences, counts = tatoeba_counts(args.tatoeba)
        report(f"Tatoeba · {sentences} weitere Sätze", counts, known)
        total.update(counts)
    if len(args.texts) + bool(args.tatoeba) > 1:
        report("Gesamt", total, known)
    missing = Counter({word: n for word, n in total.items() if word not in known})
    if missing:
        print("Häufigste fehlende Formen")
        for word, count in missing.most_common(20):
            print(f"{word} × {count}")


if __name__ == "__main__":
    main()
