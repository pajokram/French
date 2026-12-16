#!/usr/bin/env bash
set -euo pipefail

# Resolve project files even when launched from the tools directory.
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
VENV_DIR=".venv-data-server"
REQ_FILE="tools/data_server/requirements-tts.txt"
PORT="${1:-3001}"

echo "▶ TTS Server starten"

# Check Google credentials
if [ -z "${GOOGLE_APPLICATION_CREDENTIALS:-}" ]; then
  if [ -f "keys/google-tts-service-account.json" ]; then
    export GOOGLE_APPLICATION_CREDENTIALS="keys/google-tts-service-account.json"
    echo "ℹ️  GOOGLE_APPLICATION_CREDENTIALS automatisch gesetzt"
  else
    echo "⚠️  GOOGLE_APPLICATION_CREDENTIALS nicht gesetzt und keys/google-tts-service-account.json nicht gefunden"
    echo "   Setze die Variable oder lege die Datei an."
  fi
fi

# Check ffmpeg (required for mp3 conversion)
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "❌ ffmpeg not found."
  echo "   macOS:  brew install ffmpeg"
  echo "   Debian/Ubuntu: sudo apt-get install ffmpeg"
  exit 1
fi

# Create venv if needed
if [ ! -x "$VENV_DIR/bin/python" ]; then
  echo "ℹ️  No venv found at $VENV_DIR — creating..."
  python3 -m venv "$VENV_DIR"
fi

# An existing installation can start offline. Only fetch missing dependencies.
PYTHON="$VENV_DIR/bin/python"
"$PYTHON" -m pip install --disable-pip-version-check --quiet -r "$REQ_FILE"
exec "$PYTHON" -u -m tools.data_server.python.tts_generate server --port "$PORT"
