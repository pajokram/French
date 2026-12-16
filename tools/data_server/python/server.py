from http.server import HTTPServer, BaseHTTPRequestHandler
import json
import urllib.parse
from .csv_utils import (
    EDITABLE_TABLES, merge_external_edits, merge_terms, publish_csv, reconcile_audio, recording_names,
)
from .config import OUTPUT_BASE, PROJECT_ROOT
from .tts_core import CHIRP, LANGUAGES, generate_single_sentence, generate_single_term

DATA_DIR = PROJECT_ROOT / "public/data"


class EditorTables:
    """Track what the local editor last submitted, independently of disk imports."""

    def __init__(self, directory, sounds):
        self.directory = directory
        self.sounds = sounds
        self.reset()

    def reset(self):
        self.previous = {
            name: (self.directory / name).read_text(encoding="utf-8-sig")
            for name in EDITABLE_TABLES
        }

    def save(self, filename, content, baseline=None):
        path = self.directory / filename
        current = path.read_text(encoding="utf-8-sig")
        previous = self.previous[filename] if baseline is None else baseline
        if not isinstance(previous, str) or not previous:
            raise ValueError("Ungültige Ausgangstabelle.")
        merged = merge_external_edits(filename, previous, content, current)
        checked = reconcile_audio(filename, merged, self.sounds)
        if path.read_text(encoding="utf-8-sig") != current:
            raise ValueError(f"{filename} wurde während des Speicherns geändert.")
        publish_csv(path, checked)
        # A tab can continue working with its previous rows until the next reload.
        self.previous[filename] = content


class TTSHandler(BaseHTTPRequestHandler):
    """HTTP handler for TTS generation requests from the editor."""
    def _send_json(self, data: dict, status: int = 200):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())

    def do_OPTIONS(self):
        self._send_json({})

    def do_HEAD(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/sounds/"):
            filename = parsed.path[8:]
            if ".." in filename or "/" in filename or not filename.endswith(".mp3"):
                self.send_response(400)
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                return
            file_path = OUTPUT_BASE / filename
            if file_path.exists():
                self.send_response(200)
                self.send_header("Content-Type", "audio/mpeg")
                self.send_header("Content-Length", str(file_path.stat().st_size))
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
            else:
                self.send_response(404)
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
        else:
            self.send_response(404)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()

    def _serve_sound_file(self, filename: str):
        if ".." in filename or "/" in filename or not filename.endswith(".mp3"):
            self.send_response(400)
            self.end_headers()
            return
        file_path = OUTPUT_BASE / filename
        if not file_path.exists():
            self.send_response(404)
            self.end_headers()
            return
        try:
            with open(file_path, "rb") as f:
                content = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "audio/mpeg")
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(content)
        except Exception as e:
            print(f"[Sound] ❌ Fehler beim Laden von {filename}: {e}")
            self.send_response(500)
            self.end_headers()

    def _serve_csv_file(self, filename: str):
        if filename not in EDITABLE_TABLES and filename != "quellen.csv":
            self.send_response(400)
            self.end_headers()
            return
        file_path = DATA_DIR / filename
        if not file_path.exists():
            self.send_response(404)
            self.end_headers()
            return
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                content = f.read()
            content_bytes = content.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/csv; charset=utf-8")
            self.send_header("Content-Length", str(len(content_bytes)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(content_bytes)
        except Exception as e:
            print(f"[CSV] ❌ Fehler beim Laden von {filename}: {e}")
            self.send_response(500)
            self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/sounds/index.json":
            self._send_json(sorted(recording_names(OUTPUT_BASE)))
            return
        if parsed.path.startswith("/sounds/"):
            self._serve_sound_file(parsed.path[8:])
            return
        if parsed.path.startswith("/data/"):
            self._serve_csv_file(parsed.path[6:])
            return
        if parsed.path == "/health":
            self._send_json({"status": "ok", "tts_models": [CHIRP]})
            return
        self._send_json({"error": "Not found"}, 404)

    def _generate_audio(self, *, sentence: bool):
        try:
            if self.headers.get_content_type() != "application/json":
                raise ValueError("JSON erwartet.")
            payload = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            if not isinstance(payload, dict):
                raise ValueError("Ungültige Audioanfrage.")
            row_id = payload.get("id")
            lang = payload.get("lang")
            if type(row_id) is not int or row_id <= 0:
                raise ValueError("Ungültige ID.")
            # Older editor tabs may still send an explicit model. Never silently
            # replace an unsupported request with a billable Chirp recording.
            if payload.get("model", CHIRP) != CHIRP:
                raise ValueError("Nur Chirp 3 HD ist verfügbar. Bitte den Editor neu laden.")
            if sentence and (not isinstance(lang, str) or lang not in LANGUAGES):
                raise ValueError("Unbekannte Sprache.")
        except ValueError as error:
            self._send_json({"success": False, "error": str(error)}, 400)
            return
        if sentence:
            result = generate_single_sentence(row_id, lang)
        else:
            result = generate_single_term(row_id)
        self._send_json(result, 200 if result["success"] else 502)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path in ("/generate/sentence", "/generate/term"):
            self._generate_audio(sentence=parsed.path == "/generate/sentence")
            return
        if parsed.path not in ("/save/csv", "/merge/terms"):
            self._send_json({"error": "Not found"}, 404)
            return
        try:
            data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            if not isinstance(data, dict):
                raise ValueError("Ein JSON-Objekt wird erwartet.")
            if parsed.path == "/merge/terms":
                target = merge_terms(DATA_DIR, data.get("term_ids"))
                self.server.tables.reset()
                self._send_json({"success": True, "target_id": target})
                return
            filename = data.get("filename")
            content = data.get("content")
            if filename not in EDITABLE_TABLES or not isinstance(content, str) or not content:
                raise ValueError("Ungültige Kurstabelle.")
            path = DATA_DIR / filename
            self.server.tables.save(filename, content, data.get("baseline"))
            self._send_json({"success": True, "path": str(path)})
        except ValueError as error:
            self._send_json({"success": False, "error": str(error)}, 400)
        except Exception as error:
            self._send_json({"success": False, "error": str(error)}, 500)

    def log_message(self, format, *args):
        pass

def run_server(port: int = 3001):
    server = HTTPServer(("localhost", port), TTSHandler)
    server.tables = EditorTables(DATA_DIR, OUTPUT_BASE)
    print(f"TTS Server läuft auf http://localhost:{port}")
    print(f"Projekt-Root: {PROJECT_ROOT}")
    print(f"Output: {OUTPUT_BASE}")
    print()
    print("Endpoints:")
    print("  GET  /sounds/index.json             (Vorhandene Aufnahmen)")
    print(f"  GET  /sounds/<filename>.mp3         (Audio-Dateien)")
    print(f"  GET  /data/<filename>.csv           (CSV-Dateien)")
    print(f"  POST /generate/sentence             (TTS für Satz mit ID und Sprache)")
    print(f"  POST /generate/term                 (TTS für Vokabel mit ID)")
    print(f"  POST /save/csv                      (CSV speichern inkl. Audio-Status)")
    print(f"  POST /merge/terms                   (Terms mergen)")
    print(f"  GET  /health                        (Healthcheck)")
    print()
    print("Drücke Ctrl+C zum Beenden.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer beendet.")
        server.shutdown()

# Optional: Startfunktion für CLI
if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="TTS Server für Editor-Integration")
    parser.add_argument("--port", type=int, default=3001, help="Port (default: 3001)")
    args = parser.parse_args()
    run_server(args.port)
