#!/usr/bin/env python3
"""Download optional local models so the web app can work without internet.

The files go to site/public/models/<org>/<model>/ with the same layout as
Hugging Face. This folder is not stored in git. The script writes a
manifest.json with the installed models; the worker reads it and loads only
local files for those models (no requests to huggingface.co).

    python site/scripts/fetch_models.py                # all models (~580 MB)
    python site/scripts/fetch_models.py --model base   # only Whisper base
    python site/scripts/fetch_models.py --list         # sizes and keys

Uses only the Python standard library.
"""
import argparse
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_DEST = os.path.join(ROOT, "site", "public", "models")
BASE_URL = "https://huggingface.co/{model}/resolve/main/{path}"
CHUNK_SIZE = 1024 * 1024


def entry(path, size, sha256=""):
    return {"path": path, "size": size, "sha256": sha256}


# File list, size and SHA-256 (for ONNX files) taken from the Hugging Face
# model pages on 2026-12-27. The worker uses dtype q8 with ONNX Runtime WASM,
# so only the "quantized" ONNX files are needed.
MODELS = {
    "base": {
        "id": "onnx-community/whisper-base",
        "about": "Whisper base (voz, rápido)",
        "files": [
            entry("added_tokens.json", 34604),
            entry("config.json", 2243),
            entry("generation_config.json", 3832),
            entry("merges.txt", 493869),
            entry("normalizer.json", 52666),
            entry("preprocessor_config.json", 339),
            entry("special_tokens_map.json", 2194),
            entry("tokenizer.json", 2480466),
            entry("tokenizer_config.json", 282682),
            entry("vocab.json", 1036584),
            entry("onnx/encoder_model_quantized.onnx", 23201314,
                  "5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46"),
            entry("onnx/decoder_model_merged_quantized.onnx", 53693315,
                  "fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b"),
        ],
    },
    "small": {
        "id": "onnx-community/whisper-small",
        "about": "Whisper small (alta para canciones)",
        "files": [
            entry("added_tokens.json", 34604),
            entry("config.json", 2227),
            entry("generation_config.json", 3893),
            entry("merges.txt", 493869),
            entry("normalizer.json", 52666),
            entry("preprocessor_config.json", 339),
            entry("special_tokens_map.json", 2194),
            entry("tokenizer.json", 2480466),
            entry("tokenizer_config.json", 282683),
            entry("vocab.json", 1036584),
            entry("onnx/encoder_model_quantized.onnx", 92326160,
                  "a43a83f3c5361cd591cfa7c36f14b43cf7cb22f47a415cc14a8d557be800fa92"),
            entry("onnx/decoder_model_merged_quantized.onnx", 156750845,
                  "ec07c3cbb64172c39791e26ee870a65ac22b458c36722bfe2776b3dbf741e0c9"),
        ],
    },
    "en-es": {
        "id": "Xenova/opus-mt-en-es",
        "about": "Traductor inglés a español",
        "files": [
            entry("config.json", 1468),
            entry("generation_config.json", 293),
            entry("source.spm", 801636),
            entry("special_tokens_map.json", 74),
            entry("target.spm", 825924),
            entry("tokenizer.json", 6262682),
            entry("tokenizer_config.json", 282),
            entry("vocab.json", 1720044),
            entry("onnx/encoder_model_quantized.onnx", 52899742,
                  "03434edd1147e6c49e22066e9dc5888235e99cc35a6711d1c4ea5b06455d5da9"),
            entry("onnx/decoder_model_merged_quantized.onnx", 60212804,
                  "58ee5ddd6e22d1693d8722b90c1486afb93700a4376cf28fd74175052ad530ae"),
        ],
    },
    "es-en": {
        "id": "Xenova/opus-mt-es-en",
        "about": "Traductor español a inglés",
        "files": [
            entry("config.json", 1433),
            entry("generation_config.json", 293),
            entry("source.spm", 825924),
            entry("special_tokens_map.json", 74),
            entry("target.spm", 801636),
            entry("tokenizer.json", 6262682),
            entry("tokenizer_config.json", 282),
            entry("vocab.json", 1720044),
            entry("onnx/encoder_model_quantized.onnx", 52899742,
                  "c01e70f8455efc350831aa2af7ed187b16829241f0018ba07d1ba643a391bc18"),
            entry("onnx/decoder_model_merged_quantized.onnx", 60212804,
                  "4cd91ab30240d295ce907b5100826031838c672005e57e524d711122d75605fa"),
        ],
    },
}


def human_size(size):
    if size >= 1000 * 1000:
        return "%.0f MB" % (size / (1000 * 1000))
    if size >= 1000:
        return "%.0f KB" % (size / 1000)
    return "%d B" % size


def model_size(spec):
    return sum(f["size"] for f in spec["files"])


def sha256_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(CHUNK_SIZE), b""):
            digest.update(block)
    return digest.hexdigest()


def file_ok(path, spec):
    """True when the file exists and has the expected size (and SHA-256)."""
    try:
        if not os.path.isfile(path) or os.path.getsize(path) != spec["size"]:
            return False
    except OSError:
        return False
    return not spec["sha256"] or sha256_file(path) == spec["sha256"]


def download_file(url, path, spec):
    """Download one file to a .part file and verify size and hash before saving."""
    tmp = path + ".part"
    req = urllib.request.Request(url, headers={"User-Agent": "subtitulos-automaticos-fetch-models"})
    total = spec["size"]
    done = 0
    last_pct = -1
    try:
        with urllib.request.urlopen(req, timeout=120) as res, open(tmp, "wb") as out:
            while True:
                block = res.read(CHUNK_SIZE)
                if not block:
                    break
                out.write(block)
                done += len(block)
                if total:
                    pct = int(done * 100 / total)
                    if pct != last_pct:
                        last_pct = pct
                        sys.stdout.write("\r    %3d%%  %s / %s" % (pct, human_size(done), human_size(total)))
                        sys.stdout.flush()
        sys.stdout.write("\n")
        size = os.path.getsize(tmp)
        if size != total:
            raise ValueError("tamaño incorrecto: %d, se esperaban %d" % (size, total))
        if spec["sha256"] and sha256_file(tmp) != spec["sha256"]:
            raise ValueError("el SHA-256 no coincide")
        os.replace(tmp, path)
    except BaseException:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


def installed_models(dest):
    """Models whose files are all present and valid in dest."""
    found = []
    for key in MODELS:
        spec = MODELS[key]
        base = os.path.join(dest, *spec["id"].split("/"))
        if all(file_ok(os.path.join(base, *f["path"].split("/")), f) for f in spec["files"]):
            found.append(spec["id"])
    return found


def write_manifest(dest):
    models = installed_models(dest)
    manifest = os.path.join(dest, "manifest.json")
    tmp = manifest + ".part"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump({"models": models}, fh, indent=2)
        fh.write("\n")
    os.replace(tmp, manifest)
    return models


def fetch_model(key, dest):
    spec = MODELS[key]
    base = os.path.join(dest, *spec["id"].split("/"))
    print("== %s  %s  (~%s)" % (key, spec["id"], human_size(model_size(spec))))
    downloaded = 0
    for f in spec["files"]:
        path = os.path.join(base, *f["path"].split("/"))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if file_ok(path, f):
            print("  ya está  " + f["path"])
            continue
        url = BASE_URL.format(model=spec["id"], path=f["path"])
        print("  bajando  %s  (%s)" % (f["path"], human_size(f["size"])))
        try:
            download_file(url, path, f)
        except (urllib.error.URLError, OSError, ValueError) as err:
            print("\nError al descargar %s: %s" % (url, err), file=sys.stderr)
            print("Revisa tu conexión a internet e inténtalo de nuevo.", file=sys.stderr)
            return False
        downloaded += 1
    if downloaded:
        print("  listo")
    return True


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Descarga modelos locales opcionales para usar la app sin internet."
    )
    parser.add_argument("--model", action="append", choices=list(MODELS),
                        help="modelo a descargar: base, small, en-es o es-en (se puede repetir)")
    parser.add_argument("--dest", default=DEFAULT_DEST,
                        help="carpeta de destino (por defecto site/public/models)")
    parser.add_argument("--list", action="store_true", help="muestra los modelos y sus tamaños")
    args = parser.parse_args(argv)

    if args.list:
        for key, spec in MODELS.items():
            print("%-6s  %-28s  ~%s  %s" % (key, spec["id"], human_size(model_size(spec)), spec["about"]))
        print("Total de los 4 modelos: ~%s" % human_size(sum(model_size(s) for s in MODELS.values())))
        return 0

    selected = args.model or list(MODELS)
    dest = os.path.abspath(args.dest)
    os.makedirs(dest, exist_ok=True)
    total = sum(model_size(MODELS[k]) for k in selected)
    print("Descargando %d modelo(s) (~%s) en %s" % (len(selected), human_size(total), dest))
    print("Los archivos no se guardan en git. Pulsa Ctrl+C para cancelar.\n")

    for key in selected:
        if not fetch_model(key, dest):
            return 1

    models = write_manifest(dest)
    print("\nModelos locales instalados: " + (", ".join(models) if models else "ninguno"))
    print("Arranca la app con:  python serve_local.py")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\nCancelado.", file=sys.stderr)
        sys.exit(130)
