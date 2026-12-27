#!/usr/bin/env python3
"""Download the ONNX Runtime WebAssembly files used by the app.

The files are large (about 32 MB) and are not stored in git. The version
matches the onnxruntime-web bundled in site/public/lib/transformers.js.
The bundle loads the jsep build even when WebGPU is off, so all four files
are required for WASM transcription. Each file is checked against its
SHA-256 hash, so a changed or corrupted download is rejected.

Works on Windows, macOS and Linux with only the Python standard library:
    python site/scripts/fetch_ort.py
"""
import hashlib
import os
import ssl
import sys
import tempfile
import urllib.request

VERSION = "1.22.0-dev.20250409-89f8206ba4"
BASE = "https://cdn.jsdelivr.net/npm/onnxruntime-web@" + VERSION + "/dist"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST_DIR = os.path.join(ROOT, "public", "ort")

# file name, expected SHA-256
FILES = {
    "ort-wasm-simd-threaded.mjs": "43c25054b6b9ac000f786c65545ff83a45f871e0e310e8c2f4d48a363bb66db4",
    "ort-wasm-simd-threaded.wasm": "f061472c6e77d6d50d079aacdc0ff9b63fee287ddd2cbf46cf62438d3891de2b",
    # The bundled onnxruntime-web loads this jsep pair even for the WASM backend.
    "ort-wasm-simd-threaded.jsep.mjs": "08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9",
    "ort-wasm-simd-threaded.jsep.wasm": "c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39",
}


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download(name, expected):
    dest = os.path.join(DEST_DIR, name)
    if os.path.exists(dest) and sha256(dest) == expected:
        print(name + ": ya está descargado y el hash coincide. Se omite.")
        return
    print("Descargando " + name + "...")
    url = BASE + "/" + name
    context = ssl.create_default_context()
    if hasattr(ssl, "TLSVersion"):
        context.minimum_version = ssl.TLSVersion.TLSv1_2
    tmp_path = None
    try:
        with urllib.request.urlopen(url, timeout=60, context=context) as res:
            with tempfile.NamedTemporaryFile(dir=DEST_DIR, prefix=name + ".", suffix=".tmp", delete=False) as tmp:
                tmp_path = tmp.name
                while True:
                    chunk = res.read(256 * 1024)
                    if not chunk:
                        break
                    tmp.write(chunk)
    except Exception as err:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
        print("Error al descargar " + name + ": " + str(err), file=sys.stderr)
        sys.exit(1)

    actual = sha256(tmp_path)
    if actual != expected:
        os.remove(tmp_path)
        print("Error: " + name + " no coincide con el hash esperado. No se guardó.", file=sys.stderr)
        print("  esperado: " + expected, file=sys.stderr)
        print("  obtenido: " + actual, file=sys.stderr)
        sys.exit(1)
    os.replace(tmp_path, dest)


def main():
    os.makedirs(DEST_DIR, exist_ok=True)
    for name, expected in FILES.items():
        download(name, expected)
    print("Listo. Archivos verificados en " + DEST_DIR)


if __name__ == "__main__":
    main()
