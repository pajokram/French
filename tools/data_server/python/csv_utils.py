"""Read and publish the editable course tables, independently of HTTP and TTS."""
import csv
import io
import re
import shutil
import tempfile
from pathlib import Path

from .config import SENTENCES_CSV_PATH, TERMS_CSV_PATH

EDITABLE_TABLES = (
    "terms.csv", "sentences.csv", "term_links.csv",
    "term_relations.csv", "exercise_overrides.csv",
)
REFERENCE = re.compile(r"\{([^}|]+)\|#(\d+)\}")


def _select(path, ids, lang=None):
    remaining = set(ids) if ids is not None else None
    with path.open(newline="", encoding="utf-8-sig") as source:
        for row in csv.DictReader(source, delimiter=";"):
            if remaining is not None:
                if not remaining:
                    break
                row_id = int(row["id"])
                if row_id not in remaining:
                    continue
                remaining.remove(row_id)
            if lang is None or row.get("lang") == lang:
                yield row


def load_rows(ids: list[int] | None):
    return list(_select(SENTENCES_CSV_PATH, ids))


def load_terms(ids: list[int] | None, lang: str | None = None):
    return list(_select(TERMS_CSV_PATH, ids, lang))


def publish_csv(path: Path, content: str):
    """Replace a complete table in one step and retain the previous version."""
    with tempfile.TemporaryDirectory(dir=path.parent) as directory:
        temporary = Path(directory) / path.name
        temporary.write_text(content, encoding="utf-8", newline="")
        if path.exists():
            shutil.copy(path, path.with_suffix(".csv.bak"))
            shutil.copymode(path, temporary)
        temporary.replace(path)


def _encode(columns, rows):
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=columns, delimiter=";", lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return output.getvalue()


def merge_external_edits(filename: str, previous: str, submitted: str, current: str) -> str:
    """Keep parallel imports when the single editor tab saves its older snapshot."""
    if current == previous or current == submitted:
        return submitted

    # Rows are identified by ID, or by the full relation excluding its priority.
    key_size = {"term_links.csv": 2, "term_relations.csv": 3, "exercise_overrides.csv": 2}
    size = key_size.get(filename, 1)
    columns = next(csv.reader(io.StringIO(current), delimiter=";"))

    def indexed(content):
        reader = csv.reader(io.StringIO(content), delimiter=";", strict=True)
        if next(reader, None) != columns:
            raise ValueError(f"Geänderte Spalten in {filename}.")
        rows = {}
        for row in reader:
            key = tuple(row[:size])
            if len(row) != len(columns) or key in rows:
                raise ValueError(f"Ungültige oder doppelte Zeile in {filename}: {key}")
            rows[key] = row
        return rows

    base = indexed(previous)
    result = indexed(current)
    incoming = indexed(submitted)
    for key in [*incoming, *(base.keys() - incoming.keys())]:
        old, edit, disk = base.get(key), incoming.get(key), result.get(key)
        if edit == old or edit == disk:
            continue
        if disk != old:
            raise ValueError(f"Parallel geänderte Zeile in {filename}: {key}")
        if edit is None:
            del result[key]
        else:
            result[key] = edit

    output = io.StringIO()
    writer = csv.writer(output, delimiter=";", lineterminator="\n")
    writer.writerow(columns)
    writer.writerows(result.values())
    return output.getvalue()


def recording_names(sounds: Path) -> set[str]:
    return {
        path.name for path in sounds.glob("*.mp3")
        if re.fullmatch(r"(?:term_)?(?:fr|de)\d+\.mp3", path.name) and path.is_file()
    }


def reconcile_audio(filename: str, content: str, sounds: Path) -> str:
    """Check all recordings in one directory scan. A stale recording stays disabled."""
    if filename not in ("terms.csv", "sentences.csv"):
        return content

    entries = recording_names(sounds)
    reader = csv.DictReader(io.StringIO(content), delimiter=";")
    fields = list(reader.fieldnames or [])
    is_term = filename == "terms.csv"
    flags = ["has_audio"] if is_term else ["has_audio_fr", "has_audio_de"]
    if not is_term and "has_audio" in fields:
        fields.remove("has_audio")
    fields.extend(flag for flag in flags if flag not in fields)

    def updated_rows():
        for row in reader:
            if not is_term:
                row.pop("has_audio", None)
            for flag in flags:
                prefix = "term_" + row["lang"] if is_term else flag[-2:]
                recording = f"{prefix}{row['id']}.mp3"
                fresh = row.get(flag) != "false" and recording in entries
                row[flag] = "true" if fresh else "false"
            yield row

    return _encode(fields, updated_rows())


def merge_terms(directory: Path, ids: list[int]) -> int:
    """Remap references, translation pairs, relations and exercise exceptions together."""
    if not isinstance(ids, list) or any(type(i) is not int or i <= 0 for i in ids):
        raise ValueError("Ungültige Vokabel-IDs.")
    selected = set(map(str, ids))
    if len(selected) < 2:
        raise ValueError("Mindestens zwei unterschiedliche Vokabeln auswählen.")
    target = str(min(ids))

    def remap(value):
        return target if value in selected else value

    def replace_reference(match):
        return "{" + match[1] + "|#" + remap(match[2]) + "}"

    # Parse and validate the entire snapshot before changing the first table.
    updated = {}
    for filename in EDITABLE_TABLES:
        path = directory / filename
        with path.open(encoding="utf-8-sig", newline="") as source:
            reader = csv.DictReader(source, delimiter=";")
            columns = reader.fieldnames
            rows = list(reader)
        if filename == "terms.csv":
            chosen = [row for row in rows if row["id"] in selected]
            if len(chosen) != len(selected) or len({row["lang"] for row in chosen}) != 1:
                raise ValueError("Nur vorhandene Vokabeln derselben Sprache zusammenführen.")
            rows = [row for row in rows if row["id"] not in selected or row["id"] == target]
            if "tags" in columns:
                primary = next(row for row in rows if row["id"] == target)
                primary["tags"] = ",".join(dict.fromkeys(
                    tag for row in chosen for tag in row["tags"].split(",") if tag
                ))
        elif filename == "sentences.csv":
            for row in rows:
                for lang in ("fr", "de"):
                    row[lang] = REFERENCE.sub(replace_reference, row[lang])
        else:
            rows = _remap_links(filename, rows, remap)
        updated[path] = _encode(columns, rows)
    for path, content in updated.items():
        publish_csv(path, content)
    return int(target)


def _remap_links(filename, rows, remap):
    keys = {
        "term_links.csv": ("fr_id", "de_id"),
        "term_relations.csv": ("source", "target", "kind"),
        "exercise_overrides.csv": ("sentence", "term"),
    }[filename]
    seen = set()
    for row in rows:
        for key in keys:
            if key not in ("sentence", "kind"):
                row[key] = remap(row[key])
        if filename == "term_relations.csv":
            if row["source"] == row["target"]:
                continue
            row["source"], row["target"] = sorted((row["source"], row["target"]), key=int)
        identity = tuple(row[key] for key in keys)
        if identity not in seen:
            seen.add(identity)
            yield row
