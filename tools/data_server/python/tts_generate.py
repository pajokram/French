"""Local editor server and explicitly requested Google TTS batch jobs."""
import argparse

from .csv_utils import load_rows, load_terms
from .server import run_server
from .tts_core import CHIRP, LANGUAGES, MODELS, generate_sentence_row, generate_term_row


def parse_id_range(value: str) -> list[int]:
    ids = set()
    for part in value.split(","):
        first, separator, last = part.strip().partition("-")
        start = int(first)
        end = int(last) if separator else start
        if start < 1 or end < start:
            raise argparse.ArgumentTypeError("Positive IDs oder Bereiche wie 1,3-5 angeben.")
        ids.update(range(start, end + 1))
    return sorted(ids)


def run_batch(args):
    if args.command == "terms":
        for term in load_terms(args.ids, args.lang):
            yield generate_term_row(term, args.model)
    else:
        languages = LANGUAGES if args.lang == "both" else (args.lang,)
        for row in load_rows(args.ids):
            for lang in languages:
                yield generate_sentence_row(row, lang, args.model)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    server = commands.add_parser("server", help="Lokalen Datenserver starten")
    server.add_argument("--port", type=int, default=3001)
    terms = commands.add_parser("terms", help="Audio für ausgewählte Vokabeln erzeugen")
    sentences = commands.add_parser("sentences", help="Audio für ausgewählte Sätze erzeugen")
    for command in (terms, sentences):
        command.add_argument("--ids", type=parse_id_range, required=True, help="IDs wie 1,3-5")
        command.add_argument("--model", choices=MODELS, default=CHIRP)
    terms.add_argument("--lang", choices=list(LANGUAGES))
    sentences.add_argument("--lang", choices=[*LANGUAGES, "both"], default="fr")

    args = parser.parse_args()
    if args.command == "server":
        run_server(args.port)
        return
    count = 0
    for result in run_batch(args):
        if not result["success"]:
            parser.error(result["error"])
        count += 1
    print(f"{count} Aufnahmen erzeugt.")


if __name__ == "__main__":
    main()
