# 🎬 Automatic subtitles

[Español](README.md) · **English**

**Upload an audio or video file and download its subtitles in SRT, VTT or TXT.**
It works with Spanish and English, accepts files up to 10 minutes and runs Whisper
directly in the browser: your file **is not uploaded to any server**.

<p>
  <img alt="HTML, CSS and JavaScript" src="https://img.shields.io/badge/HTML%20%2B%20CSS%20%2B%20JS-vanilla-f7df1e?logo=javascript&logoColor=000">
  <img alt="Whisper in the browser" src="https://img.shields.io/badge/Whisper-in%20the%20browser-4f46e5">
  <img alt="Cloudflare Worker" src="https://img.shields.io/badge/Cloudflare-Worker-f38020?logo=cloudflare&logoColor=fff">
  <img alt="Python (server version)" src="https://img.shields.io/badge/Python-FastAPI-3776ab?logo=python&logoColor=fff">
</p>

> 🌐 **Demo:** [subtitulos-automaticos-6gxypk.freebuff.site](https://subtitulos-automaticos-6gxypk.freebuff.site)

---

## ✨ Features

- 🎙️ **Automatic transcription** with Whisper for **Spanish and English**.
- 🌍 **Language detection** on automatic, or choose the language yourself.
- 🌐 **Optional translation:** generate subtitles in the same language as the audio, or translate them into Spanish or English with a local model in the browser (for example, English audio → Spanish subtitles).
- 📥 **Three output formats:** SRT, VTT and TXT.
- 🎧 **Player with live subtitles:** when it finishes, play the audio (uploaded or recorded) and see the current line highlighted. If you upload a video, the video plays with the subtitles overlaid and synced to the picture.
- 📱 **Made for phones:** responsive layout and download through the system share sheet.
- 🌓 **Light, dark or automatic theme:** the selector at the top changes the theme and remembers the choice. Automatic follows the system setting.
- 🗣️ **Page in Spanish or English:** the language selector at the top changes the whole page and remembers the choice. Automatic uses the system language.
- 🎚️ **Two quality levels:**
  - **Normal** (`whisper-base`): fast and light, ideal for speech.
  - **High for songs** (`whisper-small`): more accurate with music, downloads ~240 MB the first time.
- 🔒 **Privacy:** the audio is decoded and transcribed on your device. Nothing is uploaded to a server.
- ✅ **Checks:** allowed format, empty file, maximum size (300 MB) and maximum length (10 minutes).
- 🧹 **Clean results:** removes markers like `[BLANK_AUDIO]` and typical invented phrases ("thanks for watching", "subscribe", etc.).
- ✂️ **Readable segments:** splits long text into short lines and shares the time proportionally.

### Allowed file formats

Audio: `mp3` · `wav` · `m4a` · `m4b` · `aac` · `ogg` · `oga` · `opus` · `flac`

Video: `mp4` · `m4v` · `mov` · `webm` · `3gp`

Transcription uses the browser's decoder. If a file cannot be read (for example, some `.mkv`, `.avi` or `.wmv` files), convert it to `mp3`, `wav` or `mp4` first.

### Limits

| Limit | Value |
| --- | --- |
| Maximum length | 10 minutes (600 s) |
| Maximum size | 300 MB |
| Languages | Spanish, English or automatic |

---

## 🧠 How it works

```
Audio/video file
        │
        ▼
┌──────────────────────────────┐
│ Browser (app.js)             │
│ • Checks format and length   │
│ • Decodes with Web Audio     │
│ • Converts to 16 kHz mono    │
└──────────────┬───────────────┘
               ▼  Web Worker
┌──────────────────────────────┐
│ transcribe-worker.js         │
│ • Loads Whisper (q8, WASM)   │
│ • Detects the language       │
│ • Transcribes with per-line  │
│   timestamps                 │
│ • Cleans and splits segments │
└──────────────┬───────────────┘
               ▼
        SRT · VTT · TXT
```

- **Whisper in the browser** thanks to [Transformers.js](https://huggingface.co/docs/transformers.js) and `onnxruntime-web` with WebAssembly (`q8` quantization). WebGPU was tested and gave wrong results, so WASM is used.
- **Cloudflare Worker** (`site/worker.js`) serves the static files and adds the `COOP`/`COEP`/`CORP` headers so WebAssembly can use several threads (`crossOriginIsolated`).
- **Own language detection:** Transformers.js defaults to English, so the worker reads the *logits* of the first decoder step and picks the best language token.
- **Timing:** `q8` models do not include cross-attention and do not allow word timestamps; that is why long segments are split by sentences and time is shared by text length.
- **Nothing leaves the device:** the file is never sent to a server; only the speech model is downloaded from Hugging Face the first time (then it stays in the browser cache).
- **Local translation:** if you choose Spanish or English in "Subtitles in", after transcribing each sentence is translated with `Xenova/opus-mt-en-es` or `Xenova/opus-mt-es-en` (about 115 MB the first time per language). The text is not sent to any server either. Only Spanish ↔ English is supported: if the audio is in another language, subtitles stay in the original language and the app tells you.

---

## 🚀 Usage

### 1. Online

Open the [demo](https://subtitulos-automaticos-6gxypk.freebuff.site), choose your file, the language and the quality, and press **Generate subtitles**. When it finishes you can see the segments, play the audio with synced subtitles and download SRT, VTT or TXT.

To translate, choose the output language in **Subtitles in** (for example, Spanish) and leave the audio language on "Detect automatically" or set the real language of the audio. Translation runs on your device after transcription.

### 2. Locally (web app)

You only need Python 3.10 or newer. Node and Wrangler are not needed.

```bash
python site/scripts/fetch_ort.py   # once: ~32 MB, not stored in git
python serve_local.py              # opens http://127.0.0.1:3000
```

On Windows you can use `py` instead of `python` (for example `py serve_local.py`). `serve_local.py` serves `site/public`, adds the `COOP`/`COEP` headers (for multi-threaded WebAssembly), rejects host names that are not local and opens the browser. Options: `--port 3000`, `--dir site/public`, `--no-browser`. Always use the same port so the model cache is kept. The page uses absolute paths (`/app.js`, `/theme.js`, `/styles.css`), so the app must be served from the site root; it is not made for a subpath.

If you work with long videos locally, the browser needs memory to decode the audio. To use less memory, convert the file to MP3 or WAV first with [ffmpeg](https://ffmpeg.org/):

```bash
ffmpeg -i video.mp4 -vn -ac 1 -ar 16000 audio.wav
```

The app asks the browser to decode directly to 16 kHz mono when it can; otherwise it uses the old path. The limits are still 300 MB and 10 minutes.

### 3. Locally with Wrangler (optional)

If you want the same environment as Cloudflare, install [Node.js](https://nodejs.org/) and use Wrangler:

```bash
python site/scripts/fetch_ort.py
cd site
npx wrangler dev --port 3000
```

### 4. Publish on Cloudflare

```bash
python site/scripts/fetch_ort.py   # first time only
cd site
npx wrangler deploy
```

### 5. Using it without internet

**Notice on the page.** If the browser has no connection, the page shows a notice: the app will use the saved copy of the model if it exists in this browser. If there is no copy, the first download needs internet.

**Browser cache.** The first time, the app downloads the speech model from Hugging Face: about 80 MB for **Normal** and about 240 MB for **High for songs**. The translator adds about 115 MB per language. The browser keeps these files in its cache (`transformers-cache`), tied to the origin and port: if you always use `http://127.0.0.1:3000`, you do not need to download them again and the app can reuse them without a connection. If you change the port or the host name, the browser treats it as another site and downloads them again. We have not tested this in every browser.

**Local models (optional).** For 100% offline use, download the models once and start with `serve_local.py`:

```bash
python site/scripts/fetch_models.py                 # all 4 models (~580 MB)
python site/scripts/fetch_models.py --model base    # only Whisper base
python serve_local.py
```

The models go to `site/public/models/` (not in git). `fetch_models.py` checks the size of every file and the SHA-256 of the ONNX files. When a model is installed, the app loads it only from `/models/` and makes no requests to `huggingface.co` for that model. Models that are not installed are still downloaded from Hugging Face. A full install takes about 580 MB plus ONNX Runtime (~32 MB).

The project uses `site/wrangler.jsonc` (Worker + static assets with `run_worker_first`) and `site/sites-manifest.json` for the Sites manifest format.

---

## 🐍 Server version (Python, alternative)

The repository root has an older version with **FastAPI + faster-whisper** that transcribes on the server. The web app in `site/` is the published one and does not depend on this code.

**Older version (`legacy`), it gets no improvements or new features.** It stays for people who prefer to transcribe on the server. The subtitle logic is duplicated in `subtitles.py` and `site/public/lib/subtitles.js`: if you change the formats in JavaScript, copy the change to Python or retire this version. The queue accepts up to 6 active jobs; when it is full, it answers with HTTP 429.

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn server:app --host 127.0.0.1 --port 8000
```

- Interface at `http://localhost:8000`.
- Environment variable: `WHISPER_MODEL` (default `small`).
- Endpoints:
  - `POST /api/jobs` — uploads a file (`file`, `language=auto|es|en`) and returns `{ "id": "..." }`.
  - `GET /api/jobs/{id}` — status, progress and segments.
  - `GET /api/jobs/{id}/download/{srt|vtt|txt}` — downloads the subtitles.
- Jobs live in memory and in `data/jobs/`; the uploaded audio is deleted as soon as the transcription ends and everything is deleted when the server restarts.
- This version has no login and no per-user limits: use it only on your own machine (`127.0.0.1`). Do not publish it as is on the internet.
- It only answers to local names (`127.0.0.1`, `localhost`, `::1`) and rejects posts from other pages. If you really need another name, add it to `ALLOWED_HOSTS` in `server.py`.

---

## 📁 Project structure

```
.
├── LICENSE                   # MIT license
├── README.md                 # Spanish README
├── README.en.md              # This file
├── requirements.txt          # Python version dependencies
├── server.py                 # FastAPI API (server version)
├── serve_local.py            # Local Python server (COOP/COEP headers)
├── subtitles.py              # Builds SRT, VTT and TXT (Python)
├── tests/                    # Python tests (headers and JS parity)
├── static/                   # Python version interface
│   ├── index.html
│   ├── app.js
│   └── styles.css
└── site/                     # Published web app (Whisper in the browser)
    ├── worker.js             # Cloudflare Worker (COOP/COEP/CORP and security headers)
    ├── wrangler.jsonc        # Wrangler configuration
    ├── sites-manifest.json   # Sites manifest
    ├── scripts/
    │   ├── fetch_ort.py      # Downloads ONNX Runtime files and checks their SHA-256
    │   ├── fetch-ort.sh      # Bash shortcut that calls fetch_ort.py
    │   └── fetch_models.py   # Downloads optional local models for offline use
    ├── tests/
    │   ├── subtitles.test.mjs  # Text and format tests (node --test)
    │   └── audio.test.mjs      # Channel downmix test
    └── public/
        ├── index.html        # Interface
        ├── styles.css        # Styles
        ├── app.js            # Logic: language, theme, decoding, progress, download
        ├── theme.js          # Applies the saved theme before the page paints
        ├── transcribe-worker.js  # Whisper in a Web Worker
        ├── lib/
        │   ├── subtitles.js  # Pure helpers: text and SRT/VTT/TXT formats
        │   ├── audio.js      # Mixes audio channels into mono
        │   ├── VERSION       # Transformers.js version and hash
        │   └── transformers.js   # Bundled Transformers.js
        ├── ort/              # ONNX Runtime (downloaded, not in git)
        └── models/           # Optional local models (downloaded, not in git)
```

---

## 🧪 Tests

```bash
node --test "site/tests/*.test.mjs"        # text, segments, formats and mono audio
python -m unittest discover -s tests       # server headers and JS/Python parity
```

The Python tests use only the standard library. The parity test compares the output of `subtitles.py` with `site/public/lib/subtitles.js` and is skipped when Node is not installed.

To update Transformers.js: replace `site/public/lib/transformers.js`, write the version and hash in `site/public/lib/VERSION`, update the version and hashes in `site/scripts/fetch_ort.py` if ONNX Runtime changed, delete `site/public/ort/`, download the files again and run the tests. ONNX Runtime needs all four files (including the `jsep` pair), even though the app uses only WASM.

Dependabot (`.github/dependabot.yml`) checks `requirements.txt` of the Python version every week. The bundled browser libraries (`transformers.js` and ONNX Runtime) are updated by hand with the procedure above; their versions are pinned in `site/public/lib/VERSION` and in `site/scripts/fetch_ort.py`.

---

## 📝 Subtitle formats

| Format | Use | Time example |
| --- | --- | --- |
| **SRT** | Most video players and editors | `00:00:01,250 --> 00:00:04,000` |
| **VTT** | Web (`<track>` in HTML5) | `00:00:01.250 --> 00:00:04.000` |
| **TXT** | Plain text, no times | — |

---

## 📄 License

This project uses the [MIT](LICENSE) license. You can use, copy and modify it, as long as you keep the copyright notice and the license.

---

## 🔒 Security and privacy

- **Your file is not uploaded:** the web app decodes and transcribes audio in the browser. Only the speech model from Hugging Face and the ONNX Runtime library are downloaded. The published page also loads the visit analytics script that Cloudflare adds; that script does not receive your audio or your file.
- **No keys or private data in the repository:** the project uses no tokens, passwords or accounts. `.gitignore` excludes virtual environments, logs, job data, Wrangler cache and `.env` files.
- **Verified downloads:** `site/scripts/fetch_ort.py` (and its `fetch-ort.sh` shortcut) downloads over HTTPS and compares every ONNX Runtime file with its known SHA-256 hash. `site/scripts/fetch_models.py` does the same for every file of the local models (the ONNX files and the rest). If a file does not match, it is not saved.
- **Security headers:** the Worker adds a CSP that only allows its own files and model downloads from Hugging Face, blocks the page from being shown inside another page (`X-Frame-Options` and `frame-ancestors`), requires HTTPS (`Strict-Transport-Security`) and adds `X-Content-Type-Options`, `Referrer-Policy: no-referrer` and `Permissions-Policy` (no camera or location; microphone only for the page itself), plus the headers needed for multi-threaded WebAssembly (`COOP`, `COEP` and `CORP: same-origin`). The only external exceptions in the CSP are model downloads from Hugging Face and the visit analytics script that Cloudflare adds to the published page (`static.cloudflareinsights.com`); your audio and your file never go through them.
- **Text stays text:** segments and file names are shown with `textContent`, without inserting HTML, so a file cannot inject code into the page.
- **Validated formats:** only extensions from the allowed list are accepted, with a 300 MB and 10 minute limit.
- **Python version:** the instructions bind it only to `127.0.0.1` and it has no authentication. It also rejects requests with a non-local `Host` or `Origin` (stops another website from using your local server), adds security headers (CSP, `nosniff`, `X-Frame-Options`) and deletes the uploaded audio when done.

---

## ⚠️ Known limitations

- **Songs:** Whisper is made for speech. With loud music, choruses or unclear voices it may get words wrong. For songs choose **High for songs** and pick the language **manually**.
- **Translation:** only available between Spanish and English, done sentence by sentence (it can sound a bit literal) and the first time it downloads a model of about 115 MB. On phones, translating a long audio takes longer.
- **Approximate times:** without word-level timestamps, timing is calculated per segment; very fast phrases may be slightly off.
- **Language detection:** if the model cannot detect the language, the app warns and uses English.
- **Slower first time:** the model must be downloaded (~80 MB for Normal, ~240 MB for High). After that it stays saved in the browser.
- **Phone performance:** large models are slower and use more memory; on modest phones it can be slow.
- **Browsers:** an up-to-date Chrome or Edge is recommended. Recent Safari works for transcription; Firefox works in general, but microphone recording and the share sheet may vary. We have not tested every browser.

---

## 🧰 Technologies

- [Transformers.js](https://huggingface.co/docs/transformers.js) + [ONNX Runtime Web](https://onnxruntime.ai/) — Whisper in the browser.
- Hugging Face models: [`onnx-community/whisper-base`](https://huggingface.co/onnx-community/whisper-base) and [`onnx-community/whisper-small`](https://huggingface.co/onnx-community/whisper-small) for transcription; [`Xenova/opus-mt-en-es`](https://huggingface.co/Xenova/opus-mt-en-es) and [`Xenova/opus-mt-es-en`](https://huggingface.co/Xenova/opus-mt-es-en) for translation.
- [Cloudflare Workers](https://workers.cloudflare.com/) — static hosting with headers for multi-threaded WebAssembly.
- [FastAPI](https://fastapi.tiangolo.com/) + [faster-whisper](https://github.com/SYSTRAN/faster-whisper) — Python server version.
- Plain HTML, CSS and JavaScript, no frontend frameworks.
