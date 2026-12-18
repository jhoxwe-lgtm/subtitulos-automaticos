#!/usr/bin/env bash
# Download the ONNX Runtime WebAssembly files used by the app.
# They are large (about 32 MB) and are not stored in git.
# The version matches the onnxruntime-web bundled in public/lib/transformers.js.
set -euo pipefail

VERSION="1.22.0-dev.20250409-89f8206ba4"
BASE="https://cdn.jsdelivr.net/npm/onnxruntime-web@${VERSION}/dist"
DIR="$(cd "$(dirname "$0")/.." && pwd)/public/ort"

mkdir -p "$DIR"

for f in \
  ort-wasm-simd-threaded.mjs \
  ort-wasm-simd-threaded.wasm \
  ort-wasm-simd-threaded.jsep.mjs \
  ort-wasm-simd-threaded.jsep.wasm
do
  echo "Descargando $f..."
  curl -fsSL "$BASE/$f" -o "$DIR/$f"
done

echo "Listo. Archivos en $DIR"
