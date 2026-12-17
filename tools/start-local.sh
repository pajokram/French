#!/usr/bin/env bash
set -euo pipefail

# Intel Node can pass Rosetta on to Python, whose native extensions are ARM64.
if [[ "$OSTYPE" == darwin* && "$(/usr/sbin/sysctl -in sysctl.proc_translated 2>/dev/null)" == 1 ]]; then
  exec /usr/bin/arch -arm64 /bin/bash "$0" "$@"
fi

cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [[ ! -x node_modules/.bin/ng ]]; then
  npm ci
fi

./tools/data_server/start_server.sh &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT

npm start -- "$@"
