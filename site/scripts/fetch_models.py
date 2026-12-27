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


# File list, size and SHA-256 for every file, taken from the Hugging Face
# model pages (ONNX files) and the verified local copies on 2026-12-27. All
# files are checked, not only the ONNX ones. The worker uses dtype q8 with
# ONNX Runtime WASM, so only the "quantized" ONNX files are needed.
MODELS = {
    "base": {
        "id": "onnx-community/whisper-base",
        "about": "Whisper base (voz, rápido)",
        "files": [
            entry("added_tokens.json", 34604,
                  "9715fd2243b6f06a5858b5e32950d2853f73dd5bc201aafcf76f5082a2d8acd1"),
            entry("config.json", 2243,
                  "f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b"),
            entry("generation_config.json", 3832,
                  "61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0"),
            entry("merges.txt", 493869,
                  "2df2990a395e35e8dfbc7511e08c12d56018d8d04691e0133e5d63b21e154dc6"),
            entry("normalizer.json", 52666,
                  "bf1c507dc8724ca9cf9903640dacfb69dae2f00edee4f21ceba106a7392f26dd"),
            entry("preprocessor_config.json", 339,
                  "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d"),
            entry("special_tokens_map.json", 2194,
                  "e67ae3a0aaa99abcd9f187138e12db1f65c16a14761c50ef10eef2c174a7a691"),
            entry("tokenizer.json", 2480466,
                  "27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566"),
            entry("tokenizer_config.json", 282682,
                  "2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573"),
            entry("vocab.json", 1036584,
                  "50d6a919f0a0601d56a04eb583c780d18553aa388254ba3158eb6a00f13e2c1a"),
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
            entry("added_tokens.json", 34604,
                  "9715fd2243b6f06a5858b5e32950d2853f73dd5bc201aafcf76f5082a2d8acd1"),
            entry("config.json", 2227,
                  "457854d452f17661e197d74aee12b8e74fb75ba30ebfaa7426d0d61ea1e08a18"),
            entry("generation_config.json", 3893,
                  "f538b28220c6a6d6f1af1458d4141cacb4ef4963df3de98a19490440c412ddf0"),
            entry("merges.txt", 493869,
                  "2df2990a395e35e8dfbc7511e08c12d56018d8d04691e0133e5d63b21e154dc6"),
            entry("normalizer.json", 52666,
                  "bf1c507dc8724ca9cf9903640dacfb69dae2f00edee4f21ceba106a7392f26dd"),
            entry("preprocessor_config.json", 339,
                  "a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d"),
            entry("special_tokens_map.json", 2194,
                  "e67ae3a0aaa99abcd9f187138e12db1f65c16a14761c50ef10eef2c174a7a691"),
            entry("tokenizer.json", 2480466,
                  "27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566"),
            entry("tokenizer_config.json", 282683,
                  "2a4c4281cf9f51ac6ccc406fdc711a087afe6530f671fa7b80953edc498275ce"),
            entry("vocab.json", 1036584,
                  "50d6a919f0a0601d56a04eb583c780d18553aa388254ba3158eb6a00f13e2c1a"),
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
            entry("config.json", 1468,
                  "499eae1f97eeba63172fc884f92fd727ae803b7ceb79c0f653aa4b011152af2f"),
            entry("generation_config.json", 293,
                  "b743baabb7da4c1a2f19fe558bd6b4c0c7c3b0762fcb5ca7a48fe5a2c2219803"),
            entry("source.spm", 801636,
                  "4dd547c24816a335e7b0b2e63376a8f1b3cbfc671eda5ab808dd44fdadaa8791"),
            entry("special_tokens_map.json", 74,
                  "5e4d1f5e759d74cb1c2fe1d165cfc62b5237aa904de759380cd6f43042eec723"),
            entry("target.spm", 825924,
                  "e236ee6d866b635c0142114f8647f39831f9d92534aa2aad75c942f6a78ad0e3"),
            entry("tokenizer.json", 6262682,
                  "285eb29e7155ee48851a77960797813f86a125f70d2c1a124f613f1fbd2b19c3"),
            entry("tokenizer_config.json", 282,
                  "dfb00189b823fb0f15464e9c4e68dd8594f5e5ef5f8dc497468a37741e73aa1f"),
            entry("vocab.json", 1720044,
                  "b074b4cca0036ade5a39ea97faabd534e1015482c480fc2cb02c6481983eb163"),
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
            entry("config.json", 1433,
                  "fab3a7f93185bc5aa7b419f6a1e6e74d98c8f2a506c94493d3019bf46da3478d"),
            entry("generation_config.json", 293,
                  "b743baabb7da4c1a2f19fe558bd6b4c0c7c3b0762fcb5ca7a48fe5a2c2219803"),
            entry("source.spm", 825924,
                  "e236ee6d866b635c0142114f8647f39831f9d92534aa2aad75c942f6a78ad0e3"),
            entry("special_tokens_map.json", 74,
                  "5e4d1f5e759d74cb1c2fe1d165cfc62b5237aa904de759380cd6f43042eec723"),
            entry("target.spm", 801636,
                  "4dd547c24816a335e7b0b2e63376a8f1b3cbfc671eda5ab808dd44fdadaa8791"),
            entry("tokenizer.json", 6262682,
                  "285eb29e7155ee48851a77960797813f86a125f70d2c1a124f613f1fbd2b19c3"),
            entry("tokenizer_config.json", 282,
                  "e1fac15a910169d5b5ec07a13b0374273626a239b5142db10be229ca66cc52a9"),
            entry("vocab.json", 1720044,
                  "b074b4cca0036ade5a39ea97faabd534e1015482c480fc2cb02c6481983eb163"),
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
                done += len(block)
                if total and done > total:
                    raise ValueError("el archivo descargado es más grande de lo esperado")
                out.write(block)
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
