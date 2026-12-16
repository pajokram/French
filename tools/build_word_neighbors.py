"""Derive offline French word associations from fastText (see public/data/quellen.csv).

Only this maintenance command needs NumPy and the compressed source vectors.
The browser receives a short, ranked list of words for each matching lemma.
"""
import argparse
import csv
import gzip
import re
from itertools import islice
from pathlib import Path

import numpy as np

DATA = Path(__file__).resolve().parents[1] / "public" / "data"
SOURCE_LIMIT = 135_000
NEIGHBORS = 8
MIN_SIMILARITY = 0.4


def course_words() -> set[str]:
    with (DATA / "terms.csv").open(encoding="utf-8-sig", newline="") as source:
        return {
            re.sub(r"{[^{}]*}", "", row["term_text"]).strip().lower()
            for row in csv.DictReader(source, delimiter=";")
            if row["lang"] == "fr"
        }


def load_vectors(path: Path, vocabulary: set[str]):
    vectors = {}
    with gzip.open(path, "rt", encoding="utf-8") as source:
        _, dimensions = map(int, next(source).split())
        for line in islice(source, SOURCE_LIMIT):
            word, _, values = line.partition(" ")
            if word in vocabulary and word not in vectors:
                vector = np.fromstring(values, dtype=np.float32, sep=" ")
                if len(vector) != dimensions or not np.isfinite(vector).all():
                    raise ValueError(f"Unvollständiger Vektor für {word}")
                vectors[word] = vector
    words = sorted(vectors)
    matrix = np.stack([vectors[word] for word in words])
    matrix /= np.linalg.norm(matrix, axis=1, keepdims=True)
    return words, matrix


def neighbors(words, matrix):
    # Compare one block at a time instead of retaining a quadratic similarity matrix.
    for offset in range(0, len(words), 256):
        block = matrix[offset:offset + 256] @ matrix.T
        for index, scores in enumerate(block, start=offset):
            scores[index] = -1
            candidates = np.flatnonzero(scores >= MIN_SIMILARITY)
            ranked = candidates[np.argsort(-scores[candidates], kind="stable")[:NEIGHBORS]]
            if ranked.size:
                yield words[index], " ".join(words[i] for i in ranked)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vectors", type=Path, help="cc.fr.300.vec.gz")
    args = parser.parse_args()
    words, matrix = load_vectors(args.vectors, course_words())
    output = list(neighbors(words, matrix))
    with (DATA / "word_neighbors.csv").open("w", encoding="utf-8", newline="") as target:
        writer = csv.writer(target, delimiter=";", lineterminator="\n")
        writer.writerow(["word", "neighbors"])
        writer.writerows(output)
    print(f"{len(output)} Wörter mit Nachbarn aus {len(words)} passenden Vektoren")
