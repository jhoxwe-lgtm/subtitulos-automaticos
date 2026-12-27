# Auditoría del proyecto — Subtítulos automáticos

- **Fecha:** 27 de diciembre de 2026
- **Versión auditada:** `origin/main`, commit `93ca9ce` (etiqueta `v0.0.8`)
- **Alcance:** repositorio completo (app web en `site/`, versión Python en la raíz, documentación, configuración y scripts)
- **Enfoque:** funcionamiento, fallos, aciertos y mejoras para el uso local

> **Nota sobre el estado del repositorio:** la rama de trabajo de esta sesión estaba vacía (solo `.git`). Para poder auditar, restauré los archivos de `origin/main` en el árbol de trabajo sin hacer commit. El informe es el único archivo nuevo (`AUDITORIA.md`).

---

## 1. Resumen ejecutivo

Es un proyecto **pequeño, limpio y bien enfocado**: una app web estática que transcribe audio y video a subtítulos (SRT, VTT, TXT) con Whisper ejecutándose **100 % en el navegador** (Transformers.js + ONNX Runtime WASM), más una versión alternativa en Python (FastAPI + faster-whisper).

**Puntos fuertes:** privacidad real (el archivo no sale del dispositivo), seguridad cuidada (CSP, COOP/COEP/CORP, validación de origen en Python, descargas con SHA-256), buena experiencia móvil (grabadora, hoja de compartir, tema e idioma) y documentación honesta sobre límites.

**Debilidades principales:** el uso local depende de Node + Wrangler (nube de Cloudflare) y de un script `bash` que no funciona de forma nativa en Windows; no hay forma de cancelar una transcripción en curso; las descargas de ORT incluyen ~21 MB de archivos que el código nunca usa; el trabajo offline no está realmente resuelto (modelos desde Hugging Face y caché ligada al origen/puerto); y no existe ninguna prueba automatizada.

**Valoración global:** proyecto sólido y publicable. Para uso local, con 1–2 días de trabajo (lanzador local sin dependencias, cancelación, script de descarga multiplataforma y modo offline) pasaría a ser una herramienta de escritorio muy cómoda.

---

## 2. Alcance y método

### Revisado (lectura completa)
- `site/public/app.js` (1236 líneas), `index.html`, `styles.css`, `theme.js`, `transcribe-worker.js`
- `site/worker.js`, `wrangler.jsonc`, `sites-manifest.json`, `scripts/fetch-ort.sh`
- `server.py`, `subtitles.py`, `static/*`, `requirements.txt`
- `README.md`, `README.en.md`, `.gitignore`, `.github/dependabot.yml`, `LICENSE`

### Comprobado en ejecución
- Sintaxis de todo el JavaScript con `node --check` (app web, app Python, worker y worker de transcripción): **OK**.
- `bash site/scripts/fetch-ort.sh`: **OK**. Descargó los 4 archivos, verificó los SHA-256 y los guardó en `site/public/ort/` (32 MB).
- `npx wrangler dev --port 3000 --ip 127.0.0.1`: **OK**. Sirvió la app y las cabeceras esperadas (`COOP: same-origin`, `COEP: require-corp`, CSP, HSTS, `nosniff`, `X-Frame-Options: DENY`).
- Versión empaquetada de Transformers.js: **3.8.1**, con ONNX Runtime **1.22.0-dev.20250409-89f8206ba4**, igual a la del script de descarga.
- `python3 -m py_compile server.py subtitles.py`: **OK**.

### No comprobado
- Una transcripción real de extremo a extremo en el navegador (implica descargar ~80–240 MB de modelos y ejecutar Whisper).
- La versión Python en ejecución (faltan dependencias: `fastapi`, `faster-whisper`, `av`).
- Pruebas en móvil real y en Safari/Firefox.

---

## 3. Funcionamiento principal

### 3.1 Arquitectura

El repositorio contiene **dos aplicaciones** que comparten la idea pero no el código:

| Versión | Carpeta | Dónde transcribe | Estado |
| --- | --- | --- | --- |
| Web (publicada) | `site/` | En el navegador (Web Worker) | Versión principal |
| Servidor Python | raíz + `static/` | En el servidor local (faster-whisper) | Alternativa anterior |

### 3.2 App web (`site/`): flujo de una transcripción

1. **Entrada** (`site/public/app.js`): el usuario elige un archivo o graba con el micrófono.
   - Valida extensión permitida (14 formatos), archivo vacío, tamaño ≤ 300 MB y duración ≤ 10 min usando `<audio>`/`<video>` para leer los metadatos.
   - La grabación usa `MediaRecorder` (webm/opus, ogg o mp4 según el navegador) y tiene un tope de 10 minutos.
2. **Decodificación** (`decodeAudio`): `AudioContext.decodeAudioData` lee el archivo y `OfflineAudioContext` lo convierte a **16 kHz mono** (lo que espera Whisper). Se ejecuta en el hilo principal.
3. **Transcripción** (`site/public/transcribe-worker.js`): se crea un Web Worker de módulo y se le transfiere el `Float32Array` del audio.
   - Carga `onnx-community/whisper-base` (~80 MB) o `whisper-small` (~240 MB) con cuantización `q8` y backend **WASM** (en paralelo si `crossOriginIsolated` es verdadero, hasta 4 hilos).
   - Si el idioma es "auto", detecta el idioma leyendo los *logits* del primer paso del decodificador (Transformers.js no lo hace solo).
   - Transcribe por bloques de 30 s con 5 s de solapamiento y marcas de tiempo por fragmento.
   - Limpia marcadores (`[BLANK_AUDIO]`, `(música)`), frases inventadas típicas ("gracias por ver…", "suscríbete") y divide textos largos en líneas ≤ 64 caracteres repartiendo el tiempo según la longitud.
4. **Traducción opcional**: si se elige "Subtítulos en" español o inglés y el audio está en el otro idioma, traduce cada frase con `Xenova/opus-mt-en-es` o `es-en` (~115 MB) dentro del mismo worker, liberando antes el modelo de voz para ahorrar memoria. Solo funciona entre español e inglés.
5. **Resultado** (`app.js`): muestra segmentos clicables, un reproductor de audio con subtítulo en vivo, o de video con subtítulo superpuesto (más una pista de texto nativa para pantalla completa), y permite descargar **SRT**, **VTT** y **TXT** (con hoja de compartir en móvil).
6. **Interfaz**: i18n español/inglés (automático o guardado), tema claro/oscuro/automático, carcasa responsive y sin frameworks.

### 3.3 Servidor y cabeceras (`site/worker.js`)

El Worker de Cloudflare solo sirve los archivos estáticos de `site/public/` y añade:
- `COOP`/`COEP`/`CORP`: habilitan `SharedArrayBuffer` y el WASM multihilo.
- CSP restrictiva: solo recursos propios, `wasm-unsafe-eval`, descargas a `huggingface.co` / `*.hf.co` y el script de analítica de Cloudflare.
- `X-Frame-Options: DENY`, `frame-ancestors 'none'`, HSTS, `nosniff`, `Referrer-Policy`.
- `Permissions-Policy`: cámara y ubicación bloqueadas; micrófono solo para el propio sitio.

`site/wrangler.jsonc` usa `run_worker_first: true` para que **todas** las respuestas pasen por el Worker y reciban esas cabeceras (verificado en local con Wrangler 4.177.0).

### 3.4 Versión Python (`server.py` + `static/`)

- FastAPI sirve `static/` y expone `POST /api/jobs` (subida multipart), `GET /api/jobs/{id}` (sondeo) y `GET /api/jobs/{id}/download/{srt|vtt|txt}`.
- faster-whisper (`WHISPER_MODEL`, por defecto `small`) corre en un hilo, con un candado para procesar un trabajo a la vez. Un hilo por trabajo; los trabajos viven en memoria (máx. 50) y el audio subido se borra al terminar o al arrancar.
- Límites: 300 MB y 10 minutos. Acepta solo 6 extensiones (mp3, wav, m4a, mp4, mov, webm).
- Restringe `Host` y `Origin` a `127.0.0.1`, `localhost` y `::1`; añade CSP y cabeceras de seguridad; borra el audio tras transcribir.
- La interfaz `static/` es solo en español, sin grabadora, sin traducción y sin reproductor. La app web no depende de este código.

### 3.5 Datos y límites

| Dato | Valor |
| --- | --- |
| Formatos (web) | 9 de audio + 5 de video |
| Formatos (Python) | 3 de audio + 3 de video |
| Duración máxima | 10 min (600 s) |
| Tamaño máximo | 300 MB |
| Idiomas de entrada | es, en o automático |
| Traducción | es ↔ en (solo web) |
| Descargas externas | Modelos desde Hugging Face; ORT una vez desde jsDelivr (script) |
| Datos que salen del dispositivo | Ninguno del usuario; solo la petición de los modelos |

---

## 4. Aciertos

1. **Privacidad por diseño.** El audio se decodifica y transcribe en el dispositivo; no hay backend que reciba el archivo. Es coherente en la app web, en la CSP y en la documentación.
2. **Seguridad bien pensada.** CSP, anti-framing, HSTS, `nosniff`, permisos, `textContent` para todo texto no confiable, validación de `Host`/`Origin` en Python, borrado del audio subido, descarga de ORT verificada con SHA-256 y nombres de archivo saneados en `Content-Disposition`.
3. **Uso de WASM en vez de WebGPU.** Decisión correcta y documentada (WebGPU daba resultados incorrectos con estos modelos).
4. **Worker de detección de idioma propio.** Resuelve una carencia real de Transformers.js de forma compacta (~30 líneas).
5. **Gestión de memoria móvil.** Libera el modelo de voz antes de cargar el traductor y viceversa; libera modelos al cambiar de calidad.
6. **Post-proceso de subtítulos útil.** Limpieza de marcas y frases inventadas, división de frases largas por puntuación y reparto proporcional de tiempo; reglas replicadas entre JS y Python.
7. **Detalles de UX móvil.** Hoja de compartir (`navigator.share`) con reserva a descarga directa; grabadora integrada con tope de duración; tema e idioma persistentes; subtítulos en pantalla completa de video mediante pista nativa de texto.
8. **Cabeceras centralizadas en el Worker.** Una sola pieza hace que la app funcione aislada y multihilo incluso en local con Wrangler.
9. **Script de descarga con integridad.** `fetch-ort.sh` fija la versión, usa solo HTTPS/TLS 1.2 y compara cada SHA-256 antes de guardar.
10. **Documentación honesta.** README claro sobre límites, rendimiento, privacidad y la limitación de la versión Python. Dependabot para `pip` y licencia MIT incluida.
11. **Sin dependencias de frontend.** HTML/CSS/JS puro y Transformers.js empaquetado: fácil de servir y de auditar.

---

## 5. Fallos, riesgos y puntos débiles

No encontré fallos críticos de seguridad ni de pérdida de datos. Los hallazgos van de mayor a menor impacto.

### 5.1 Impacto alto (para uso local y experiencia)

| # | Hallazgo | Detalle | Dónde |
| --- | --- | --- | --- |
| A1 | **No se puede cancelar una transcripción** | Una vez pulsado "Generar subtítulos", no hay botón para abortar. `busy = true` bloquea elegir otro archivo o volver a grabar hasta que termina o falla. El worker solo se detiene al terminar, al fallar o al pulsar "Transcribir otro archivo" (que no se ve durante el progreso). En un equipo local, un audio de 10 min con `small` sin querer procesarlo obliga a recargar la página. | `site/public/app.js` (`startTranscription`, ~888–920; `handleFile` retorna si `busy`) |
| A2 | **El uso local depende de Node y de Wrangler (Cloudflare)** | Para hacer funcionar la app hay que instalar Node, descargar Wrangler con `npx` (requiere internet la primera vez) y usar `bash`. Sin Wrangler no hay COOP/COEP y se pierde el multihilo; el servidor estándar de Python (`http.server`) tampoco añade esas cabeceras. En Windows el paso `bash site/scripts/fetch-ort.sh` no funciona sin Git Bash/WSL. | `README.md` / `README.en.md`, apartado "En local" |
| A3 | **El modo offline no está resuelto** | Los modelos siempre se piden a Hugging Face (`env.allowLocalModels = false`), y la caché del navegador (`useBrowserCache`) está ligada al origen: si se cambia el puerto local o el host, se vuelve a descargar. No hay opción para modelos locales ni aviso claro de "sin conexión". | `site/public/transcribe-worker.js` (líneas 19–21) |
| A4 | **Descarga de 21,6 MB inútil** | `fetch-ort.sh` descarga también los archivos `*.jsep.mjs/.wasm` (variante WebGPU), pero el worker fuerza siempre `device: "wasm"`. De 32 MB, ~21,6 MB nunca se usan. Además, el comentario de cabecera del worker dice "WebGPU when available, otherwise WASM" y contradice al README y al código. | `site/scripts/fetch-ort.sh`, `transcribe-worker.js:1` |

### 5.2 Impacto medio

| # | Hallazgo | Detalle | Dónde |
| --- | --- | --- | --- |
| M1 | **"Descargar SRT" puede abrir el panel de compartir en escritorio** | `saveSubtitle` usa `navigator.share` siempre que `navigator.canShare({files})` sea verdadero. En Chrome de escritorio sobre Windows/ChromeOS eso es cierto, así que el clic puede abrir el diálogo de compartir del sistema en lugar de descargar directamente. En móvil es un acierto; en local de escritorio puede sorprender. | `site/public/app.js:1197–1204` |
| M2 | **Pico de memoria al decodificar** | `decodeAudio` carga el archivo entero en un `ArrayBuffer` (hasta 300 MB) y `decodeAudioData` lo expande a PCM de 32 bits (un video de 10 min a 48 kHz estéreo son ~230 MB adicionales) antes de reducirlo a 16 kHz mono. En un equipo con poca RAM o en un móvil, un video de 10 min puede fallar por memoria. El límite de 300 MB se pensó para subidas, no para decodificación local. | `site/public/app.js` (`decodeAudio`, ~640–675) |
| M3 | **Calidad, idioma y traducción no se recuerdan** | Solo se guardan tema e idioma de la interfaz (`localStorage`). El idioma del audio, la calidad y el idioma de salida vuelven a "auto/base/mismo" en cada visita. Para uso local repetitivo es molesto. | `site/public/app.js:345–407`, `index.html:110–125` |
| M4 | **Inconsistencia entre la versión web y la Python** | La web acepta 14 formatos, grabadora, traducción, reproductor, i18n y tema; la Python acepta 6 formatos y su interfaz está solo en español. El README la llama "versión anterior"; mantener dos productos divergentes confunde y duplica el mantenimiento (y las reglas de subtítulos ya están duplicadas en JS y Python). | `server.py`, `static/`, README |
| M5 | **Errores del worker solo en español** | En `transcribe-worker.js`, el `catch` envía mensajes propios en español ("Error al transcribir." y el texto de error de Transformers.js). La interfaz en inglés muestra ese texto tal cual si no es un error de descarga. | `site/public/transcribe-worker.js` (~348–360) |
| M6 | **API obsoleta en FastAPI** | `@app.on_event("startup")` está obsoleto; se recomienda `lifespan`. Funciona, pero generará avisos y puede romperse en versiones futuras. | `server.py:204` |
| M7 | **Tope de trabajos no estricto en Python** | `MAX_JOBS = 50` solo expulsa trabajos terminados. Si llegaran 50 trabajos activos/en cola (poco probable en uso local, pero posible con un script), la lista crece sin límite. | `server.py:41, 287–290` |
| M8 | **Sin pruebas automatizadas** | No hay tests de `splitText`, `buildGroups`, `splitSegment`, formatos SRT/VTT/TXT ni paridad con `subtitles.py`. Son funciones puras y fáciles de probar; hoy cualquier cambio en la limpieza de texto o en los tiempos puede romper en silencio. | Todo el repo |
| M9 | **Dependencia JS empaquetada sin trazabilidad** | `site/public/lib/transformers.js` está minificado, sin cabecera de versión, licencia ni hash. Se detectó la versión 3.8.1 por lectura del código. Dependabot solo cubre `pip`, no esta librería ni la versión de ORT. | `site/public/lib/transformers.js`, `.github/dependabot.yml` |

### 5.3 Impacto bajo

| # | Hallazgo | Detalle | Dónde |
| --- | --- | --- | --- |
| B1 | **Código muerto** | `isVideoFile()` no se usa; su lógica está duplicada dentro de `handleFile`. La expresión `(file.type.startsWith("video/") || ext !== "webm" || file.type.startsWith("video/"))` en `static/app.js` repite la misma condición. | `site/public/app.js:527`, `static/app.js` |
| B2 | **Pestañas sin navegación por flechas** | El `role="tablist"` usa tabindex móvil pero no maneja ArrowLeft/ArrowRight/Home/End. | `site/public/app.js` (`setSourceMode`, ~497–520) |
| B3 | **Rutas absolutas** | `index.html` pide `/theme.js`, `/styles.css`, `/app.js`; la app solo funciona servida en la raíz del dominio. Para uso local con subruta habría que tocar rutas. | `site/public/index.html` |
| B4 | **Sin favicon** | Provoca un 404 en consola en cada carga (ruido inocuo). | `site/public/index.html` |
| B5 | **Caché de estáticos sin optimizar** | Los archivos de `site/public` salen con `Cache-Control: public, max-age=0, must-revalidate`; en local se revalidan los 32 MB de ORT en cada arranque (ETag → 304, coste bajo). | verificado con `wrangler dev` |
| B6 | **Detección de idioma asume inglés si falla** | Si `generation_config` no tiene `lang_to_id`, devuelve `"en"` en silencio. Poco probable con los modelos actuales, pero conviene registrarlo o avisar. | `site/public/transcribe-worker.js` (`detectLanguage`) |
| B7 | **Subtítulos sin escapar en SRT/VTT** | El texto se escribe tal cual en SRT/VTT (solo se escapa en la pista de video). Si Whisper genera `-->` o una línea en blanco dentro de un segmento, el formato puede romperse. Riesgo bajo. | `site/public/app.js` (`toSrt`, `toVtt`) |
| B8 | **Accesibilidad del reproductor** | Las filas de segmento clicables son `<div>` sin rol de botón ni foco por teclado. | `site/public/app.js` (`renderResult`) |

### 5.4 Aciertos de seguridad verificados

- No hay secretos, tokens ni credenciales en el repositorio; `.gitignore` cubre `.env`, entornos, datos y ORT.
- La app no usa `innerHTML` con datos del usuario (solo vacía contenedores con `innerHTML = ""`).
- La CSP bloquea scripts inline, framing y objetos; la única excepción externa es analítica de Cloudflare y las descargas de modelos.
- El servidor Python rechaza `Host`/`Origin` no locales antes de procesar la petición y usa nombres ASCII + `filename*` en la descarga.

---

## 6. Recomendaciones, con foco en uso local

Ordenadas por relación impacto/esfuerzo.

### R1. Lanzador local sin Node, sin Cloudflare y multiplataforma (alto impacto, esfuerzo bajo)
Añadir, por ejemplo, `serve_local.py` (solo biblioteca estándar de Python) que:
- sirva `site/public/` en `127.0.0.1:3000`,
- añada `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`, `Permissions-Policy: microphone=(self)` y cabeceras de seguridad equivalentes a las del Worker,
- añada `Content-Type: application/wasm` para `.wasm` y `text/javascript` para `.mjs`,
- abra el navegador automáticamente.

Resultado: el usuario local solo necesita Python (o incluso un binario empaquetado) y no depende de `npx`, Wrangler ni de internet para servir la app. Mantener Wrangler solo para publicar. Alternativa: script `start-local` en `package.json` y `fetch-ort` en PowerShell/Node.

### R2. Modo offline real para modelos (alto impacto, esfuerzo medio)
- Añadir una opción `env.allowLocalModels = true` y `env.localModelPath = "/models/"`, con una carpeta local (ignorada por git) donde `fetch-models.py` descargue los modelos una vez con verificación de hash; si existe, usar esa copia y no consultar Hugging Face.
- O como mínimo: documentar que tras la primera descarga la app funciona sin conexión y dar un aviso claro cuando `fetch` falle; no cambiar de puerto para conservar la caché.
- Mejor aún: usar la Cache API con nombre propio y comprobar `navigator.onLine` para mostrar "Sin conexión: se usará la copia guardada".
- La CSP debería ajustarse para permitir el origen local de modelos (ya lo permite con `'self'`).

### R3. Descarga de ORT: quitar lo inútil y funcionar en Windows (impacto medio, esfuerzo bajo)
- Eliminar `*.jsep.*` de `fetch-ort.sh` (ahorra ~21,6 MB, ~67 % de la descarga) **o** activar WebGPU de forma opcional si se quiere probar más adelante. Si se mantiene, corregir el comentario de `transcribe-worker.js:1`.
- Añadir `fetch-ort.ps1` o, mejor, `fetch_ort.py` multiplataforma con `urllib` + `hashlib`, y mencionar los dos caminos en el README.
- Mantener una versión fija y añadir una comprobación de versión entre `fetch-ort` y `transformers.js`.

### R4. Botón "Cancelar" en la transcripción (impacto alto, esfuerzo bajo)
- Añadir un botón en `progressCard` que llame a `stopWorker()`, rehabilite controles (`busy = false`, `submitBtn`, `recordBtn`, `confirmRecordBtn`), oculte la tarjeta y permita reintentar.
- Complementar con "Reintentar" y con un aviso si el usuario intenta salir durante la transcripción (`beforeunload`).
- También: si se tarda demasiado con `small`, mostrar el aviso de usar `base`.

### R5. Aligerar la decodificación y ajustar límites locales (impacto medio, esfuerzo medio)
- Para videos, leer solo la pista de audio si el navegador lo permite (o usar `WebCodecs`/`MediaElementAudioSourceNode`) y evitar mantener a la vez el archivo completo, el `AudioBuffer` decodificado y el renderizado offline.
- Reducir el máximo local de video (por ejemplo 150 MB o 5 min) o convertir antes con `ffmpeg` como paso sugerido en el README. En local con ffmpeg se puede aceptar casi cualquier formato (`.mkv`, `.avi`, `.wmv`) y saltarse el límite del decodificador del navegador.

### R6. Pulir la UX de escritorio (impacto medio, esfuerzo bajo)
- Usar `navigator.share` solo en dispositivos táctiles/móviles; en escritorio, descargar siempre directamente.
- Guardar en `localStorage` las últimas opciones de idioma/calidad/traducción.
- Añadir atajo de teclado para cancelar y flechas en las pestañas.
- Unificar el manejo de errores del worker en un código i18n (`{ type: "error", code: "..." }`) y traducir en `app.js`.
- Añadir `favicon.svg` y `Cross-Origin-Resource-Policy: same-origin` en local.

### R7. Unificar o retirar la versión Python (impacto medio, esfuerzo medio)
- Decidir su rol: si es solo para uso local sin navegador potente, alinearla con la web (los mismos 14 formatos, traducción opcional y grabadora no aplican, pero sí reproductor y los mismos mensajes) y corregir `@app.on_event` → `lifespan`.
- Si no se va a mantener, marcarla como "legacy" y mover la lógica de subtítulos a un módulo compartido con pruebas.
- Evitar duplicar reglas de limpieza de texto entre JS y Python: hoy divergen con facilidad.

### R8. Pruebas mínimas (impacto medio, esfuerzo bajo)
- Tests en Node para `splitText`, `splitSegment`, `buildGroups`, `JUNK_TEXT`, `toSrt`, `toVtt`, `toTxt`.
- Tests en Python (`pytest`) para `subtitles.py` y un caso de comparación de salida con la versión JS.
- Un test de humo de la CSP/cabeceras contra el Worker (por ejemplo con `wrangler dev` + `curl`).
- Añadir Dependabot/renovate para la versión de Transformers.js y documentar en `site/public/lib/VERSION` la versión y el hash del paquete.

### R9. Calidad de código y accesibilidad (impacto bajo, esfuerzo bajo)
- Eliminar `isVideoFile` y simplificar la condición de video duplicada.
- Convertir las filas de segmento en `<button>` o añadir `role="button"` + `tabindex="0"` + manejo de Enter/Espacio.
- Escapar `-->` y saltos de línea al construir SRT/VTT.
- Añadir `aria-label` al `<video>` cuando se genera la pista (ya se hace con `playerAriaVideo`; revisar que el idioma de la pista coincida con el de la interfaz).

### R10. Documentación y licencias (impacto bajo, esfuerzo bajo)
- Añadir una sección "Uso sin internet" y "Windows" al README.
- Incluir avisos de terceros (Transformers.js Apache-2.0, ONNX Runtime MIT, Whisper MIT, modelos de Hugging Face según su ficha).
- Documentar los requisitos reales del navegador: Chrome/Edge/Safari recientes; Firefox funciona para la mayoría pero la grabación y `navigator.share` varían.

---

## 7. Plan sugerido

| Fase | Qué hacer | Esfuerzo |
| --- | --- | --- |
| **1. Rápida (medio día)** | R4 (cancelar), R3 (quitar jsep + script multiplataforma), R6 (descarga directa en escritorio, recordar opciones, i18n de errores), R9 (código muerto, accesibilidad básica, favicon) | Bajo |
| **2. Local (1 día)** | R1 (lanzador Python con COOP/COEP), R10 (README local/offline/Windows), R8 (pruebas de funciones puras) | Bajo–medio |
| **3. Offline (1–2 días)** | R2 (modelos locales opcionales, caché y aviso sin conexión), R5 (memoria/límites) | Medio |
| **4. Mantenimiento** | R7 (unificar o jubilar Python), M9 (trazabilidad de versión JS), Dependabot ampliado | Medio |

---

## 8. Conclusión

El proyecto cumple bien su promesa principal: **subtítulos locales, privados y útiles**, con una interfaz cuidada y decisiones de seguridad por encima de la media para un proyecto de este tamaño. Para el uso local, los problemas no son de calidad de transcripción sino de **fricción de puesta en marcha** (Node/Wrangler/bash, modelos que dependen de internet) y de **control** (no se puede cancelar, selecciones no persistentes, descarga share en escritorio).

Con las mejoras R1–R4 el proyecto pasaría a ser una herramienta local muy cómoda y casi sin dependencias externas; R2 lo haría utilizable sin conexión; R8 y R9 reducen el riesgo de regresiones y mejoran la accesibilidad.

**Puntuación orientativa:** funcionamiento 4,5/5 · seguridad 4,5/5 · uso local 3/5 · mantenibilidad 3,5/5 · documentación 4/5.
