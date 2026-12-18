#!/usr/bin/env bash
# Download the ONNX Runtime WebAssembly files used by the app.
# They are large (about 32 MB) and are not stored in git.
# The version matches the onnxruntime-web bundled in public/lib/transformers.js.
# Each file is checked against its SHA-256 hash so a changed or corrupted
# download is rejected.
set -euo pipefail

VERSION="1.22.0-dev.20250409-89f8206ba4"
BASE="https://cdn.jsdelivr.net/npm/onnxruntime-web@${VERSION}/dist"
DIR="$(cd "$(dirname "$0")/.." && pwd)/public/ort"

mkdir -p "$DIR"

if command -v sha256sum >/dev/null 2>&1; then
  sha256() { sha256sum "$1" | awk '{print $1}'; }
elif command -v shasum >/dev/null 2>&1; then
  sha256() { shasum -a 256 "$1" | awk '{print $1}'; }
else
  echo "Falta sha256sum o shasum para verificar los archivos." >&2
  exit 1
fi

# file name, expected SHA-256
FILES="
ort-wasm-simd-threaded.mjs 43c25054b6b9ac000f786c65545ff83a45f871e0e310e8c2f4d48a363bb66db4
ort-wasm-simd-threaded.wasm f061472c6e77d6d50d079aacdc0ff9b63fee287ddd2cbf46cf62438d3891de2b
ort-wasm-simd-threaded.jsep.mjs 08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9
ort-wasm-simd-threaded.jsep.wasm c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39
"

while read -r f expected; do
  [ -n "$f" ] || continue
  echo "Descargando $f..."
  curl -fsSL --proto '=https' --tlsv1.2 "$BASE/$f" -o "$DIR/$f.tmp"
  actual="$(sha256 "$DIR/$f.tmp")"
  if [ "$actual" != "$expected" ]; then
    rm -f "$DIR/$f.tmp"
    echo "Error: $f no coincide con el hash esperado. No se guardó." >&2
    echo "  esperado: $expected" >&2
    echo "  obtenido: $actual" >&2
    exit 1
  fi
  mv "$DIR/$f.tmp" "$DIR/$f"
done <<EOF
$FILES
EOF

echo "Listo. Archivos verificados en $DIR"
