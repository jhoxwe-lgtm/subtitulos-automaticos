# 🎬 Subtítulos automáticos

**Español** · [English](README.en.md)

**Sube un audio o video y descarga sus subtítulos en SRT, VTT o TXT.**
Funciona con español e inglés, acepta archivos de hasta 10 minutos y usa Whisper
directamente en el navegador: tu archivo **no se sube a ningún servidor**.

<p>
  <img alt="HTML, CSS y JavaScript" src="https://img.shields.io/badge/HTML%20%2B%20CSS%20%2B%20JS-vanilla-f7df1e?logo=javascript&logoColor=000">
  <img alt="Whisper en el navegador" src="https://img.shields.io/badge/Whisper-en%20el%20navegador-4f46e5">
  <img alt="Cloudflare Worker" src="https://img.shields.io/badge/Cloudflare-Worker-f38020?logo=cloudflare&logoColor=fff">
  <img alt="Python (versión servidor)" src="https://img.shields.io/badge/Python-FastAPI-3776ab?logo=python&logoColor=fff">
</p>

> 🌐 **Demo:** [subtitulos-automaticos-6gxypk.freebuff.site](https://subtitulos-automaticos-6gxypk.freebuff.site)

---

## ✨ Características

- 🎙️ **Transcripción automática** con Whisper para **español e inglés**.
- 🌍 **Detección de idioma** automática, o elige el idioma a mano.
- 🌐 **Traducción opcional:** genera los subtítulos en el mismo idioma del audio, o los traduce al español o al inglés con un modelo local en el navegador (por ejemplo, audio en inglés → subtítulos en español).
- 📥 **Tres formatos de salida:** SRT, VTT y TXT.
- 🎧 **Reproductor con subtítulos en vivo:** al terminar, reproduce el audio (subido o grabado) y resalta la frase que suena. Si subes un video, se ve el video con los subtítulos superpuestos, sincronizados con la imagen.
- 📱 **Pensado para el teléfono:** diseño adaptable y descarga con el menú de compartir del sistema.
- 🌓 **Tema claro, oscuro o automático:** el selector de la parte superior cambia el tema y recuerda la elección. En automático sigue el ajuste del sistema.
- 🗣️ **Interfaz en español o inglés:** el selector de idioma de la parte superior cambia toda la página y recuerda la elección. En automático usa el idioma del sistema.
- 🎚️ **Dos calidades:**
  - **Normal** (`whisper-base`): rápida y ligera, ideal para voz.
  - **Alta para canciones** (`whisper-small`): más precisa con música, descarga ~240 MB la primera vez.
- 🔒 **Privacidad:** el audio se decodifica y transcribe en tu dispositivo. Nada se sube a un servidor.
- ✅ **Validaciones:** formato permitido, archivo vacío, tamaño máximo (300 MB) y duración máxima (10 minutos).
- 🧹 **Limpieza de resultados:** elimina marcas como `[BLANK_AUDIO]` o frases inventadas típicas ("gracias por ver el video", "suscríbete", etc.).
- ✂️ **Segmentos legibles:** divide textos largos en frases cortas y reparte el tiempo de forma proporcional.

### Formatos de archivo permitidos

Audio: `mp3` · `wav` · `m4a` · `m4b` · `aac` · `ogg` · `oga` · `opus` · `flac`

Video: `mp4` · `m4v` · `mov` · `webm` · `3gp`

La transcripción usa el decodificador del navegador. Si un archivo no se puede leer (por ejemplo, algunos `.mkv`, `.avi` o `.wmv`), conviene convertirlo a `mp3`, `wav` o `mp4`.

### Límites

| Límite | Valor |
| --- | --- |
| Duración máxima | 10 minutos (600 s) |
| Tamaño máximo | 300 MB |
| Idiomas | Español, inglés o automático |

---

## 🧠 Cómo funciona

```
Archivo de audio/video
        │
        ▼
┌──────────────────────────────┐
│ Navegador (app.js)           │
│ • Valida formato y duración  │
│ • Decodifica con Web Audio   │
│ • Convierte a 16 kHz mono    │
└──────────────┬───────────────┘
               ▼  Web Worker
┌──────────────────────────────┐
│ transcribe-worker.js         │
│ • Carga Whisper (q8, WASM)   │
│ • Detecta el idioma          │
│ • Transcribe con marcas de   │
│   tiempo por segmento        │
│ • Limpia y divide segmentos  │
└──────────────┬───────────────┘
               ▼
        SRT · VTT · TXT
```

- **Whisper en el navegador** gracias a [Transformers.js](https://huggingface.co/docs/transformers.js) y `onnxruntime-web` con WebAssembly (cuantización `q8`). Se probó WebGPU y daba resultados incorrectos, por eso se usa WASM.
- **Worker de Cloudflare** (`site/worker.js`) sirve los archivos estáticos y añade las cabeceras `COOP`/`COEP`/`CORP` para que WebAssembly use varios hilos (`crossOriginIsolated`).
- **Detección de idioma propia:** Transformers.js usa inglés por defecto, así que el worker lee los *logits* del primer paso del decodificador y elige el mejor token de idioma.
- **Sincronización:** los modelos `q8` no incluyen atenciones cruzadas y no permiten tiempos por palabra; por eso los segmentos largos se dividen por frases y el tiempo se reparte según la longitud del texto.
- **Nada sale del dispositivo:** el archivo nunca se envía a un servidor; solo se descarga el modelo de voz desde Hugging Face la primera vez (después queda en la caché del navegador).
- **Traducción local:** si eliges "Subtítulos en" español o inglés, después de transcribir se traduce cada línea con el modelo `Xenova/opus-mt-en-es` o `Xenova/opus-mt-es-en` (unos 115 MB la primera vez por idioma). El texto tampoco se envía a ningún servidor. Solo se traduce entre español e inglés: si el audio está en otro idioma, los subtítulos quedan en el idioma original y la app lo avisa.

---

## 🚀 Uso

### 1. En línea

Abre la [demo](https://subtitulos-automaticos-6gxypk.freebuff.site), elige tu archivo, el idioma y la calidad, y pulsa **Generar subtítulos**. Al terminar puedes ver los segmentos, reproducir el audio con los subtítulos sincronizados y descargar SRT, VTT o TXT.

Para traducir, elige en **Subtítulos en** el idioma de salida (por ejemplo, Español) y deja el idioma del audio en "Detectar automáticamente" o en el idioma real del audio. La traducción se hace en tu dispositivo después de transcribir.

### 2. En local (app web)

Solo necesitas Python 3.10 o superior. No hace falta Node ni Wrangler.

```bash
python site/scripts/fetch_ort.py   # una vez: ~32 MB, no están en git
python serve_local.py              # abre http://127.0.0.1:3000
```

En Windows puedes usar `py` en lugar de `python` (por ejemplo `py serve_local.py`). `serve_local.py` sirve `site/public`, añade las cabeceras `COOP`/`COEP` (para WebAssembly multihilo), rechaza nombres de host que no sean locales y abre el navegador. Opciones: `--port 3000`, `--dir site/public`, `--no-browser`. Usa siempre el mismo puerto para no perder la caché de los modelos. Las rutas de la página son absolutas (`/app.js`, `/theme.js`, `/styles.css`), así que la app debe servirse desde la raíz del sitio; no está pensada para una subruta.

Si trabajas con videos largos en local, el navegador necesita memoria para decodificar el audio. Para reducir el uso de memoria, convierte antes a MP3 o WAV con [ffmpeg](https://ffmpeg.org/):

```bash
ffmpeg -i video.mp4 -vn -ac 1 -ar 16000 audio.wav
```

La app pide al navegador que decodifique directamente a 16 kHz mono cuando puede; si no, usa el camino anterior. Los límites siguen en 300 MB y 10 minutos.

### 3. En local con Wrangler (opcional)

Si quieres el mismo entorno que Cloudflare, instala [Node.js](https://nodejs.org/) y usa Wrangler:

```bash
python site/scripts/fetch_ort.py
cd site
npx wrangler dev --port 3000
```

### 4. Publicar en Cloudflare

```bash
python site/scripts/fetch_ort.py   # solo la primera vez
cd site
npx wrangler deploy
```

### 5. Uso sin internet

**Aviso en la página.** Si el navegador no tiene conexión, la página muestra un aviso: se usará la copia guardada del modelo si existe en este navegador. Si no hay copia, la primera descarga necesita internet.

**Caché del navegador.** La primera vez, la app descarga el modelo de voz desde Hugging Face: unos 80 MB en **Normal** y unos 240 MB en **Alta para canciones**. El traductor añade unos 115 MB por idioma. El navegador guarda estos archivos en su caché (`transformers-cache`), ligada al origen y al puerto: si usas siempre `http://127.0.0.1:3000`, no hace falta volver a descargarlos y la app puede reutilizarlos aunque no tengas conexión. Si cambias de puerto o de nombre, el navegador lo trata como otro sitio y vuelve a descargar. No lo hemos probado en todos los navegadores.

**Modelos locales (opcional).** Para uso 100 % sin internet, descarga los modelos una vez y arranca con `serve_local.py`:

```bash
python site/scripts/fetch_models.py                 # los 4 modelos (~580 MB)
python site/scripts/fetch_models.py --model base    # solo Whisper base
python serve_local.py
```

Los modelos se guardan en `site/public/models/` (no están en git) y `fetch_models.py` verifica el tamaño de cada archivo y el SHA-256 de los ONNX. Si un modelo está instalado, la app lo carga solo desde `/models/` y no hace peticiones a `huggingface.co` para ese modelo. Los modelos que no estén instalados se siguen descargando desde Hugging Face. Una instalación completa ocupa unos 580 MB más ONNX Runtime (~32 MB).

El proyecto usa `site/wrangler.jsonc` (Worker + assets estáticos con `run_worker_first`) y `site/sites-manifest.json` para el formato de manifiesto de Sites.

---

## 🐍 Versión servidor (Python, alternativa)

En la raíz del repositorio hay una versión anterior con **FastAPI + faster-whisper** que transcribe en el servidor. La app web de `site/` es la que está publicada y no depende de este código.

**Versión anterior (`legacy`), no recibe mejoras ni nuevas funciones.** Se mantiene para quien prefiera transcribir en el servidor. La lógica de subtítulos está duplicada en `subtitles.py` y `site/public/lib/subtitles.js`: si cambias los formatos en JavaScript, replica el cambio en Python o retira esta versión. La cola admite hasta 6 trabajos activos; si se llena, responde con el código HTTP 429.

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn server:app --host 127.0.0.1 --port 8000
```

- Interfaz en `http://localhost:8000`.
- Variables: `WHISPER_MODEL` (por defecto `small`).
- Endpoints:
  - `POST /api/jobs` — sube un archivo (`file`, `language=auto|es|en`) y devuelve `{ "id": "..." }`.
  - `GET /api/jobs/{id}` — estado, progreso y segmentos.
  - `GET /api/jobs/{id}/download/{srt|vtt|txt}` — descarga los subtítulos.
- Los trabajos viven en memoria y en `data/jobs/`; el audio subido se borra en cuanto termina la transcripción y todo se borra al reiniciar el servidor.
- Esta versión no tiene inicio de sesión ni límites por usuario: úsala solo en tu equipo (`127.0.0.1`). No la publiques tal cual en internet.
- Solo responde a nombres locales (`127.0.0.1`, `localhost`, `::1`) y rechaza envíos desde otras páginas. Si de verdad necesitas otro nombre, añádelo a `ALLOWED_HOSTS` en `server.py`.

---

## 📁 Estructura del proyecto

```
.
├── LICENSE                   # Licencia MIT
├── README.md
├── requirements.txt          # Dependencias de la versión Python
├── server.py                 # API FastAPI (versión servidor)
├── serve_local.py            # Servidor local con Python (cabeceras COOP/COEP)
├── subtitles.py              # Genera SRT, VTT y TXT (Python)
├── tests/                    # Pruebas de Python (cabeceras y paridad con JS)
├── static/                   # Interfaz de la versión Python
│   ├── index.html
│   ├── app.js
│   └── styles.css
└── site/                     # App web publicada (Whisper en el navegador)
    ├── worker.js             # Worker de Cloudflare (cabeceras COOP/COEP/CORP y de seguridad)
    ├── wrangler.jsonc        # Configuración de Wrangler
    ├── sites-manifest.json   # Manifiesto de Sites
    ├── scripts/
    │   ├── fetch_ort.py      # Descarga los archivos de ONNX Runtime y verifica su SHA-256
    │   ├── fetch-ort.sh      # Atajo en bash que llama a fetch_ort.py
    │   └── fetch_models.py   # Descarga modelos locales opcionales para uso sin internet
    ├── tests/
    │   ├── subtitles.test.mjs  # Pruebas de texto y formatos (node --test)
    │   └── audio.test.mjs      # Prueba de mezcla de canales a mono
    └── public/
        ├── index.html        # Interfaz
        ├── styles.css        # Estilos
        ├── app.js            # Lógica: idioma, tema, decodificar, progreso, descarga
        ├── theme.js          # Aplica el tema guardado antes de dibujar la página
        ├── transcribe-worker.js  # Whisper en un Web Worker
        ├── lib/
        │   ├── subtitles.js  # Funciones puras: texto y formatos SRT/VTT/TXT
        │   ├── audio.js      # Mezcla canales de audio a mono
        │   ├── VERSION       # Versión y hash de Transformers.js
        │   └── transformers.js   # Transformers.js empaquetado
        ├── ort/              # Runtime de ONNX (se descarga, no está en git)
        └── models/           # Modelos locales opcionales (se descargan, no están en git)
```

---

## 🧪 Pruebas

```bash
node --test "site/tests/*.test.mjs"        # texto, segmentos, formatos y audio a mono
python -m unittest discover -s tests       # cabeceras del servidor y paridad JS/Python
```

Las pruebas de Python usan solo la biblioteca estándar. La de paridad compara la salida de `subtitles.py` con `site/public/lib/subtitles.js` y se omite si no hay Node instalado.

Para actualizar Transformers.js: sustituye `site/public/lib/transformers.js`, anota la versión y el hash en `site/public/lib/VERSION`, actualiza la versión y los hashes de `site/scripts/fetch_ort.py` si cambia ONNX Runtime, borra `site/public/ort/`, vuelve a descargar y corre las pruebas. ONNX Runtime necesita sus cuatro archivos (incluidos los `jsep`), aunque la app use solo WASM.

Dependabot (`.github/dependabot.yml`) revisa cada semana `requirements.txt` de la versión Python. Las librerías empaquetadas del navegador (`transformers.js` y ONNX Runtime) se actualizan a mano con el procedimiento anterior; sus versiones están fijadas en `site/public/lib/VERSION` y en `site/scripts/fetch_ort.py`.

---

## 📝 Formatos de subtítulos

| Formato | Uso | Ejemplo de tiempo |
| --- | --- | --- |
| **SRT** | La mayoría de reproductores y editores de video | `00:00:01,250 --> 00:00:04,000` |
| **VTT** | Web (`<track>` en HTML5) | `00:00:01.250 --> 00:00:04.000` |
| **TXT** | Texto plano, sin tiempos | — |

---

## 📄 Licencia

Este proyecto usa la licencia [MIT](LICENSE). Puedes usarlo, copiarlo y modificarlo, siempre que mantengas el aviso de copyright y la licencia.

---

## 🔒 Seguridad y privacidad

- **Tu archivo no se sube:** la app web decodifica y transcribe el audio en el navegador. Solo se descargan el modelo de voz desde Hugging Face y la librería de ONNX Runtime. La página publicada también carga el script de analítica de visitas que añade Cloudflare; ese script no recibe tu audio ni tu archivo.
- **Sin claves ni datos privados en el repositorio:** el proyecto no usa tokens, contraseñas ni cuentas. `.gitignore` excluye entornos virtuales, registros, datos de trabajos, caché de Wrangler y archivos `.env`.
- **Descargas verificadas:** `site/scripts/fetch_ort.py` (y su atajo `fetch-ort.sh`) descarga por HTTPS y compara cada archivo de ONNX Runtime con su hash SHA-256 conocido. `site/scripts/fetch_models.py` hace lo mismo con todos los archivos de los modelos locales (los ONNX y los demás). Si un archivo no coincide, no se guarda.
- **Cabeceras de seguridad:** el Worker añade una política CSP que solo permite recursos propios y las descargas de modelos desde Hugging Face, bloquea que la página se muestre dentro de otra página (`X-Frame-Options` y `frame-ancestors`), exige HTTPS (`Strict-Transport-Security`) y añade `X-Content-Type-Options`, `Referrer-Policy: no-referrer` y `Permissions-Policy` (sin cámara ni ubicación; el micrófono solo para la propia página), además de las cabeceras necesarias para WebAssembly multihilo (`COOP`, `COEP` y `CORP: same-origin`). Las únicas excepciones externas de la CSP son las descargas de modelos desde Hugging Face y el script de analítica de visitas que Cloudflare añade a la página publicada (`static.cloudflareinsights.com`); tu audio y tu archivo no pasan por ahí.
- **Texto tratado como texto:** los segmentos y los nombres de archivo se muestran con `textContent`, sin insertar HTML, así que un archivo no puede inyectar código en la página.
- **Formatos validados:** solo se aceptan las extensiones de la lista permitida, con límite de 300 MB y 10 minutos.
- **Versión Python:** escucha solo en `127.0.0.1` y no tiene autenticación. Además rechaza peticiones con un `Host` u `Origin` que no sea local (evita que otra web use tu servidor local), añade cabeceras de seguridad (CSP, `nosniff`, `X-Frame-Options`) y borra el audio subido al terminar.

---

## ⚠️ Limitaciones conocidas

- **Canciones:** Whisper está hecho para voz. Con música fuerte, coros o voces poco claras puede confundir palabras. Para canciones elige **Alta para canciones** y el idioma **a mano**.
- **Traducción:** solo está disponible entre español e inglés, se hace línea por línea (puede sonar algo literal) y la primera vez descarga un modelo de unos 115 MB. En el teléfono, traducir un audio largo tarda más.
- **Tiempos aproximados:** al no haber tiempos por palabra, la sincronización se calcula por segmentos; en frases muy rápidas puede variar un poco.
- **Detección de idioma:** si el modelo no permite detectar el idioma, la app lo avisa y usa inglés.
- **Primera vez más lenta:** hay que descargar el modelo (~80 MB en Normal, ~240 MB en Alta). Luego queda guardado en el navegador.
- **Rendimiento en el teléfono:** modelos grandes tardan más y consumen memoria; en móviles modestos puede ser lento.
- **Navegadores:** se recomienda Chrome o Edge actualizados. Safari reciente funciona para la transcripción; Firefox funciona en general, pero la grabación con micrófono y el menú de compartir pueden variar. No lo hemos probado en todos los navegadores.

---

## 🧰 Tecnologías

- [Transformers.js](https://huggingface.co/docs/transformers.js) + [ONNX Runtime Web](https://onnxruntime.ai/) — Whisper en el navegador.
- Modelos de Hugging Face: [`onnx-community/whisper-base`](https://huggingface.co/onnx-community/whisper-base) y [`onnx-community/whisper-small`](https://huggingface.co/onnx-community/whisper-small) para la transcripción; [`Xenova/opus-mt-en-es`](https://huggingface.co/Xenova/opus-mt-en-es) y [`Xenova/opus-mt-es-en`](https://huggingface.co/Xenova/opus-mt-es-en) para la traducción.
- [Cloudflare Workers](https://workers.cloudflare.com/) — alojamiento estático con cabeceras para WebAssembly multihilo.
- [FastAPI](https://fastapi.tiangolo.com/) + [faster-whisper](https://github.com/SYSTRAN/faster-whisper) — versión servidor en Python.
- HTML, CSS y JavaScript sin frameworks en el frontend.
