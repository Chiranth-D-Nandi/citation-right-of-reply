#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -x "$ROOT/.cache/chromium" ]; then
  export LD_LIBRARY_PATH="$ROOT/.cache/al2023/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
  exec "$ROOT/.cache/chromium" --no-sandbox --headless=new --disable-dev-shm-usage --disable-gpu "$@"
fi
if command -v google-chrome >/dev/null 2>&1; then
  exec google-chrome --no-sandbox --headless=new --disable-dev-shm-usage --disable-gpu "$@"
fi
if command -v chromium >/dev/null 2>&1; then
  exec chromium --no-sandbox --headless=new --disable-dev-shm-usage --disable-gpu "$@"
fi
echo "No Chrome/Chromium binary found." >&2
exit 1
