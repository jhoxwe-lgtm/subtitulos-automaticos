#!/usr/bin/env bash
# Download the ONNX Runtime WebAssembly files used by the app.
# The real work is done by fetch_ort.py so the same script works on
# Windows, macOS and Linux. They are large (about 10 MB) and are not
# stored in git. The version matches the onnxruntime-web bundled in
# public/lib/transformers.js. Each file is checked against its SHA-256
# hash so a changed or corrupted download is rejected.
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"

if command -v python3 >/dev/null 2>&1; then
  exec python3 "$DIR/fetch_ort.py" "$@"
fi
if command -v python >/dev/null 2>&1; then
  exec python "$DIR/fetch_ort.py" "$@"
fi

echo "Falta Python 3. Instálalo o usa otro equipo para descargar los archivos." >&2
exit 1
