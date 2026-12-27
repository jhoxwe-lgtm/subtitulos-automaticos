"""Servidor FastAPI (versión anterior, legacy).

No recibe mejoras ni nuevas funciones. La app principal es site/.
"""
import logging
import os
import re
import shutil
import threading
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import quote

import av
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from subtitles import to_srt, to_txt, to_vtt

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
JOBS_DIR = BASE_DIR / "data" / "jobs"
JOBS_DIR.mkdir(parents=True, exist_ok=True)

MAX_DURATION_SECONDS = 600  # 10 minutes
MAX_FILE_BYTES = 300 * 1024 * 1024  # 300 MB
ALLOWED_EXTS = {".mp3", ".wav", ".m4a", ".mp4", ".mov", ".webm"}
ALLOWED_LANGUAGES = {"auto", "es", "en"}
MIME_EXTS = {
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/m4a": ".m4a",
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
    "video/webm": ".webm",
    "audio/webm": ".webm",
}
MODEL_NAME = os.environ.get("WHISPER_MODEL", "small")
MAX_JOBS = 50  # Keep memory bounded; finished jobs beyond this are dropped.
MAX_ACTIVE_JOBS = 6  # Reject new jobs (HTTP 429) when this many are queued or running.
# Only accept requests addressed to the local machine. This blocks other
# websites from reaching this server through DNS rebinding, and blocks
# cross-site form posts (CSRF). If you need another host name, add it here.
ALLOWED_HOSTS = {"127.0.0.1", "localhost", "::1"}
LOCAL_CSP = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "img-src 'self' data:",
        "media-src 'self' blob:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("subtitulos")

def clean_old_jobs() -> None:
    # Jobs live in memory, so files from a previous run are no longer usable.
    for child in JOBS_DIR.iterdir():
        if child.is_dir():
            shutil.rmtree(child, ignore_errors=True)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    clean_old_jobs()
    yield


app = FastAPI(title="Subtítulos automáticos", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


def _hostname(value: str) -> str:
    """Return the host name without port from a Host or Origin value."""
    value = value.strip().lower()
    if value.startswith("["):
        return value[1:].split("]", 1)[0]
    if value.startswith("http://") or value.startswith("https://"):
        value = value.split("://", 1)[1]
        value = value.split("/", 1)[0]
        if value.startswith("["):
            return value[1:].split("]", 1)[0]
    return value.split(":", 1)[0]


@app.middleware("http")
async def security(request: Request, call_next):
    host = _hostname(request.headers.get("host", ""))
    if host not in ALLOWED_HOSTS:
        return JSONResponse({"detail": "Host no permitido."}, status_code=403)
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        if origin is not None and _hostname(origin) not in ALLOWED_HOSTS:
            return JSONResponse({"detail": "Origen no permitido."}, status_code=403)
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = LOCAL_CSP
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response

jobs: dict[str, dict] = {}
jobs_lock = threading.Lock()
model = None
model_lock = threading.Lock()
transcribe_lock = threading.Lock()


def get_model():
    """Load the Whisper model once, on first use."""
    global model
    if model is None:
        with model_lock:
            if model is None:
                from faster_whisper import WhisperModel

                logger.info("Cargando modelo Whisper '%s'", MODEL_NAME)
                model = WhisperModel(
                    MODEL_NAME,
                    device="cpu",
                    compute_type="int8",
                    cpu_threads=os.cpu_count() or 2,
                )
                logger.info("Modelo Whisper cargado")
    return model


def media_duration(path: Path) -> float | None:
    """Return the media duration in seconds, or None if it cannot be read."""
    try:
        with av.open(str(path)) as container:
            if container.duration:
                return container.duration / av.time_base
            best = None
            for stream in container.streams:
                if stream.duration and stream.time_base:
                    value = float(stream.duration * stream.time_base)
                    best = value if best is None else max(best, value)
            return best
    except Exception:
        return None


def format_duration(seconds: float) -> str:
    total = int(round(seconds))
    m, s = divmod(total, 60)
    return f"{m}:{s:02d}"


def run_job(job_id: str) -> None:
    with jobs_lock:
        job = jobs.get(job_id)
    if job is None:
        return
    try:
        # Only one transcription at a time on this small server.
        with transcribe_lock:
            job["status"] = "processing"
            job["phase"] = "loading_model"
            whisper = get_model()

            job["phase"] = "transcribing"
            segments_iter, info = whisper.transcribe(
                str(job["path"]),
                language=None if job["language"] == "auto" else job["language"],
                beam_size=5,
                vad_filter=False,
                condition_on_previous_text=False,
            )

            duration = info.duration or job["duration"] or 1
            collected = []
            for seg in segments_iter:
                text = seg.text.strip()
                if not text:
                    continue
                collected.append(
                    {
                        "start": round(float(seg.start), 3),
                        "end": round(float(seg.end), 3),
                        "text": text,
                    }
                )
                job["segments"] = collected
                job["progress"] = min(99, int(float(seg.end) / duration * 100))

            job["segments"] = collected
            job["detected_language"] = info.language
            job["language_probability"] = round(float(info.language_probability), 3)
            job["duration"] = round(float(info.duration), 2)
            job["progress"] = 100
            job["status"] = "done"
            logger.info("Trabajo %s terminado: %d segmentos", job_id, len(collected))
    except Exception:
        logger.exception("Error en el trabajo %s", job_id)
        job["status"] = "error"
        job["error"] = (
            "Ocurrió un error al transcribir el archivo. Revisa que el archivo "
            "tenga audio y que el formato sea válido."
        )
    finally:
        # The audio file is no longer needed: results stay in memory.
        source = job.get("path")
        if source is not None and source.parent.parent == JOBS_DIR:
            shutil.rmtree(source.parent, ignore_errors=True)


@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.post("/api/jobs")
def create_job(file: UploadFile = File(...), language: str = Form("auto")):
    if language not in ALLOWED_LANGUAGES:
        raise HTTPException(status_code=400, detail="Idioma no válido.")

    with jobs_lock:
        active = sum(1 for job in jobs.values() if job["status"] in ("queued", "processing"))
    if active >= MAX_ACTIVE_JOBS:
        raise HTTPException(
            status_code=429,
            detail="Hay demasiados trabajos en curso. Espera a que terminen e inténtalo de nuevo.",
        )

    original_name = Path(file.filename or "archivo").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTS:
        # Some phones send files without an extension. Try the MIME type.
        mime = (file.content_type or "").split(";")[0].strip().lower()
        guessed = MIME_EXTS.get(mime)
        if guessed:
            ext = guessed
            if Path(original_name).suffix:
                original_name = Path(original_name).stem + ext
            else:
                original_name = original_name + ext
    if ext not in ALLOWED_EXTS:
        raise HTTPException(
            status_code=400,
            detail="Formato no permitido. Usa mp3, wav, m4a, mp4, mov o webm.",
        )

    job_id = uuid.uuid4().hex
    job_dir = JOBS_DIR / job_id
    job_dir.mkdir(parents=True)
    saved_path = job_dir / f"source{ext}"

    total = 0
    try:
        with saved_path.open("wb") as out:
            while True:
                chunk = file.file.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_FILE_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail="El archivo es demasiado grande. El máximo es 300 MB.",
                    )
                out.write(chunk)
    except HTTPException:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise
    finally:
        file.file.close()

    if total == 0:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail="El archivo está vacío.")

    duration = media_duration(saved_path)
    if duration is None:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(
            status_code=400,
            detail="No se pudo leer el archivo. Revisa que sea un audio o video válido.",
        )
    if duration > MAX_DURATION_SECONDS:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise HTTPException(
            status_code=400,
            detail=(
                f"El archivo dura {format_duration(duration)}. "
                "El máximo es 10 minutos."
            ),
        )

    with jobs_lock:
        active = sum(1 for job in jobs.values() if job["status"] in ("queued", "processing"))
        if active >= MAX_ACTIVE_JOBS:
            shutil.rmtree(job_dir, ignore_errors=True)
            raise HTTPException(
                status_code=429,
                detail="Hay demasiados trabajos en curso. Espera a que terminen e inténtalo de nuevo.",
            )
        if len(jobs) >= MAX_JOBS:
            finished = [k for k, v in jobs.items() if v["status"] in ("done", "error")]
            for old_id in finished[: len(jobs) - MAX_JOBS + 1]:
                jobs.pop(old_id, None)
        jobs[job_id] = {
            "id": job_id,
            "status": "queued",
            "phase": "queued",
            "progress": 0,
            "language": language,
            "detected_language": None,
            "language_probability": None,
            "duration": round(duration, 2),
            "segments": [],
            "error": None,
            "filename": original_name,
            "path": saved_path,
        }

    threading.Thread(target=run_job, args=(job_id,), daemon=True).start()
    return {"id": job_id}


def public_job(job: dict) -> dict:
    return {
        "id": job["id"],
        "status": job["status"],
        "phase": job["phase"],
        "progress": job["progress"],
        "language": job["language"],
        "detected_language": job["detected_language"],
        "language_probability": job["language_probability"],
        "duration": job["duration"],
        "segments": job["segments"] if job["status"] == "done" else [],
        "error": job["error"],
        "filename": job["filename"],
    }


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    with jobs_lock:
        job = jobs.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Trabajo no encontrado.")
    return public_job(job)


@app.get("/api/jobs/{job_id}/download/{fmt}")
def download(job_id: str, fmt: str):
    with jobs_lock:
        job = jobs.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Trabajo no encontrado.")
    if job["status"] != "done":
        raise HTTPException(status_code=409, detail="La transcripción aún no termina.")

    formats = {
        "srt": (to_srt, "application/x-subrip; charset=utf-8"),
        "vtt": (to_vtt, "text/vtt; charset=utf-8"),
        "txt": (to_txt, "text/plain; charset=utf-8"),
    }
    if fmt not in formats:
        raise HTTPException(status_code=404, detail="Formato no disponible.")

    builder, media_type = formats[fmt]
    content = builder(job["segments"])
    base = Path(job["filename"]).stem or "subtitulos"
    base = re.sub(r"[\x00-\x1f\x7f]+", "", base).strip() or "subtitulos"
    # Header values must be latin-1. Give a plain ASCII name and a UTF-8 name.
    ascii_base = re.sub(r"[^A-Za-z0-9._ -]+", "_", base.encode("ascii", "ignore").decode("ascii")).strip(" ._") or "subtitulos"
    full_name = f"{base}.{fmt}"
    headers = {
        "Content-Disposition": (
            f'attachment; filename="{ascii_base}.{fmt}"; '
            f"filename*=UTF-8''{quote(full_name)}"
        )
    }
    return Response(content=content, media_type=media_type, headers=headers)
