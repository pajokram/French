"""Generate the offline search index from Lexique 3.83 (see public/data/quellen.csv)."""
import argparse
import csv
import json
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TERMS = ROOT / "public/data/terms.csv"
INDEX = ROOT / "src/shared/verb-forms.json"


def basic_verbs() -> set[str]:
    with TERMS.open(encoding="utf-8-sig", newline="") as terms:
        return {
            re.sub(r"{[^{}]*}", "", term["term_text"]).strip()
            for term in csv.DictReader(terms, delimiter=";")
            if term["lang"] == "fr"
            and term["category"] == "verb"
            and "Grundverben" in map(str.strip, term["tags"].split(","))
        }


def collect_forms(path: Path, verbs: set[str]) -> dict[str, list[str]]:
    forms = defaultdict(set)
    with path.open(encoding="utf-8-sig", newline="") as lexique:
        for row in csv.DictReader(lexique, delimiter="\t"):
            lemma, word = row["lemme"], row["ortho"]
            if lemma in verbs and row["cgram"] in ("VER", "AUX") and word != lemma:
                forms[lemma].add(word)

    missing = verbs - forms.keys()
    if missing:
        raise ValueError(f"Fehlende Verben: {sorted(missing)}")
    return {verb: sorted(forms[verb]) for verb in sorted(verbs)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lexique", type=Path)
    index = collect_forms(parser.parse_args().lexique, basic_verbs())
    INDEX.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
