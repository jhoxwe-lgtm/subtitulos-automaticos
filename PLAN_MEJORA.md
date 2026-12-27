# Plan de mejora — Subtítulos automáticos

- **Fecha:** 27 de diciembre de 2026
- **Base:** `AUDITORIA.md` (hallazgos A1–A4, M1–M9, B1–B8 y recomendaciones R1–R10)
- **Objetivo:** convertir la app en una herramienta local cómoda, con menos dependencias, control real de la transcripción y sin regresiones.
- **Criterio de orden:** primero lo que desbloquea el uso local y quita fricción diaria; después lo que reduce mantenimiento.

---

## 1. Cómo leer este plan

Cada tarea tiene:

- **Ref.:** hallazgo de la auditoría que resuelve.
- **Archivos:** dónde se toca.
- **Pasos:** cambios concretos.
- **Hecho cuando:** criterio verificable.
- **Prueba:** cómo se comprueba.
- **Esfuerzo:** S (< 2 h), M (2–4 h), L (4–8 h).

Tareas en paralelo posible: las de la Fase 1 son casi independientes entre sí.

### Decisiones que conviene cerrar antes de empezar

| # | Decisión | Opciones | Recomendación |
| --- | --- | --- | --- |
| D1 | Rol de la versión Python (`server.py` + `static/`) | (a) mantenerla y alinearla; (b) marcarla `legacy` y congelarla; (c) retirarla del repo | (b) ahora; (c) si no se usa en 1–2 ciclos |
| D2 | Modelos locales (offline) | (a) copia local opcional en `/models/`; (b) solo caché del navegador + aviso sin conexión | (b) en Fase 2, (a) en Fase 3 |
| D3 | Lanzador local | (a) `serve_local.py` con biblioteca estándar; (b) script Node; (c) los dos | (a) como principal; (c) si se quiere `npm start` |
| D4 | Versión de ORT/Transformers.js | congelar la actual vs. actualizar | congelar en Fase 1; actualizar solo con pruebas de la Fase 4 |

---

## 2. Resumen de fases

| Fase | Nombre | Tareas | Esfuerzo total | Resultado |
| --- | --- | --- | --- | --- |
| 0 | Preparación | P0 | S | Rama, base de referencia y copia de seguridad |
| 1 | Control y limpieza | T1–T6 | ~1 día | Se puede cancelar, no se descarga lo inútil, escritorio y móvil se comportan bien |
| 2 | Uso local sin fricción | T7–T11 | ~1–1,5 días | Un solo comando local sin Node/Cloudflare; README claro; pruebas mínimas |
| 3 | Offline y memoria | T12–T14 | ~1,5–2 días | Funciona sin internet con copia local opcional; menos picos de memoria |
| 4 | Mantenimiento y cierre | T15–T19 | ~1 día | Python decidida, trazabilidad de dependencias, accesibilidad y documentación |

**Ruta mínima útil si hay poco tiempo:** P0 + T1 (cancelar) + T2 (quitar jsep) + T7 (lanzador local) + T8 (README Windows/offline) + T10 (pruebas de funciones puras).

---

## Fase 0 — Preparación

### T0.1 · Punto de partida limpio (S)
- **Ref.:** estado del repo (rama de trabajo vacía, archivos restaurados desde `origin/main` sin commit).
- **Pasos:**
  1. Decidir si se confirma (`git commit`) el contenido restaurado de `origin/main` más `AUDITORIA.md` y `PLAN_MEJORA.md` en la rama de trabajo, o si se abre una rama nueva desde `origin/main`.
  2. Crear una rama por fase (por ejemplo `mejora/fase-1`) para que cada fase se revise y se revierta por separado.
  3. Descargar ORT (`bash site/scripts/fetch-ort.sh`) y arrancar una vez `wrangler dev` para tener la línea base.
- **Hecho cuando:** `git status` no tiene cambios inesperados y la app arranca como antes.
- **Prueba:** `node --check` sobre los JS y `curl -I http://127.0.0.1:3000/` muestran las cabeceras `COOP`/`COEP`.
- **Riesgo:** ninguno. No tocar `origin/main` sin pedir confirmación.

---

## Fase 1 — Control y limpieza (alto impacto, esfuerzo bajo)

### T1.1 · Botón "Cancelar" en la transcripción (S–M)
- **Ref.:** A1, R4.
- **Archivos:** `site/public/index.html`, `site/public/app.js`, `site/public/styles.css`, ambos idiomas en el diccionario i18n de `app.js`.
- **Pasos:**
  1. En `#progressCard` (index.html, ~línea 137–150), añadir `<button type="button" id="cancelBtn" class="btn btn-secondary" data-i18n="cancel">Cancelar</button>` junto al texto de progreso.
  2. En `app.js`, crear `cancelTranscription()` que:
     - llame a `stopWorker()` (ya existe, línea ~662) y cierre el worker;
     - ponga `busy = false`, oculte `#progressCard`, reactive `submitBtn` (`!selectedFile`) y `recordBtn`;
     - limpie el estado de progreso (porcentaje, estado, última línea) y no muestre resultado.
  3. Conectar `cancelBtn` a `cancelTranscription` y añadir atajo `Escape` solo mientras `busy` es verdadero.
  4. En el `catch`/`message` del worker, ignorar los mensajes que lleguen después de cancelar (bandera `cancelled = true` o token de ejecución).
  5. Añadir `beforeunload` cuando `busy` es verdadero para avisar si se cierra la pestaña durante la transcripción.
  6. Revisar que `stopWorker()` libere modelo y termine el worker sin dejar memoria retenida (crear de nuevo en la siguiente ejecución, como ya hace).
  7. Claves i18n nuevas: `cancel`, `cancelAria`, `leaveWarning`, `cancelled` (es/en).
- **Hecho cuando:** al pulsar Cancelar durante la decodificación, la descarga del modelo o la transcripción, la interfaz vuelve al estado inicial en ≤ 1 s, se puede elegir otro archivo y no aparecen resultados de la ejecución cancelada.
- **Prueba:** manual con un archivo de 3–5 min y calidad Alta; comprobar que se puede lanzar una segunda transcripción seguida. Prueba de humo con archivo pequeño.
- **Riesgo:** que un mensaje tardío del worker reabra el resultado. Se cubre con el token de ejecución.

### T1.2 · ORT: quitar los archivos que no se usan y script multiplataforma (S)
- **Ref.:** A4, R3.
- **Archivos:** `site/scripts/fetch-ort.sh`, nuevo `site/scripts/fetch_ort.py`, `site/public/transcribe-worker.js` (línea 1), `README.md` / `README.en.md`.
- **Pasos:**
  1. Eliminar de `FILES` en `fetch-ort.sh` las dos líneas `ort-wasm-simd-threaded.jsep.mjs` y `.jsep.wasm` (≈ 21,6 MB). Ajustar el comentario de tamaño a ≈ 10–11 MB.
  2. Corregir el comentario de cabecera de `transcribe-worker.js` (dice "WebGPU when available, otherwise WASM"; debe decir que se usa WASM a propósito, ver README).
  3. Crear `site/scripts/fetch_ort.py` con solo biblioteca estándar (`urllib.request`, `hashlib`, `pathlib`) con la misma lista de archivos, versiones y hashes; verifica SHA-256 y no guarda si no coincide. Salida en español e inglés o mensajes neutros.
  4. Dejar `fetch-ort.sh` como envoltorio que llame a `python fetch_ort.py` (o documentar los dos). En Windows: `py site\scripts\fetch_ort.py`.
  5. Comprobar si el worker pide `.jsep` en algún caso; si no (hoy fuerza `device: "wasm"`), el borrado es seguro. Borrar los dos `*.jsep.*` de `site/public/ort/` si ya están descargados.
- **Hecho cuando:** desde una carpeta `public/ort/` vacía, `python site/scripts/fetch_ort.py` descarga 2 archivos, verifica hashes y la app transcribe igual. `du -sh site/public/ort` ≈ 10–11 MB.
- **Prueba:** transcripción de humo en local después de borrar `ort/` y volver a descargar.
- **Riesgo:** bajo. Si se quisiera WebGPU en el futuro habría que volver a añadir `jsep`; dejarlo anotado en el README.
- **Corrección (27-12-2026):** quitar `jsep` rompió la transcripción. El `transformers.js` empaquetado carga `ort-wasm-simd-threaded.jsep.mjs` y `.jsep.wasm` también con `device: "wasm"`. Se restauraron los cuatro archivos en `fetch_ort.py`, `serve_local.py` y la documentación (~32 MB).

### T1.3 · Descarga directa en escritorio y hoja de compartir solo en móvil (S)
- **Ref.:** M1, R6.
- **Archivos:** `site/public/app.js` (`saveSubtitle`, ~1197–1204).
- **Pasos:**
  1. Cambiar la condición para usar `navigator.share` solo si el dispositivo es móvil/táctil, por ejemplo: `const isMobile = matchMedia("(pointer: coarse)").matches || /Android|iPhone|iPad/i.test(navigator.userAgent);`
  2. Mantener la reserva actual (`navigator.canShare` + `catch` → descarga directa).
  3. Opcional: botón secundario o menú "Compartir…" en móvil; en escritorio siempre descarga.
- **Hecho cuando:** en Chrome de escritorio, pulsar "Descargar SRT" descarga el archivo sin abrir el panel del sistema; en móvil sigue abriendo la hoja de compartir.
- **Prueba:** manual en escritorio; móvil o emulación táctil si se puede.
- **Riesgo:** bajo; comprobar iPad (se comporta como escritorio en Safari moderno).

### T1.4 · Recordar las opciones de transcripción (S)
- **Ref.:** M3, R6.
- **Archivos:** `site/public/app.js` (bloque de `localStorage`, ~345–407), `site/public/index.html` (selects ~110–125).
- **Pasos:**
  1. Guardar en `localStorage` (prefijo existente, p. ej. `subtitulos.*`): idioma del audio, calidad y "Subtítulos en".
  2. Al cargar, aplicar los valores guardados si son válidos; si no, usar los de por defecto.
  3. No guardar archivos ni resultados (privacidad).
  4. Considerar un botón "Restablecer" en ajustes si se añade más adelante; no es necesario ahora.
- **Hecho cuando:** tras recargar la página, los tres selectores mantienen la última elección y una elección inválida cae al valor por defecto sin errores.
- **Prueba:** manual, recargar dos veces y revisar `localStorage` en las herramientas del navegador.
- **Riesgo:** bajo. Respetar el bloqueo de almacenamiento (modo privado) con `try/catch`, como ya se hace.

### T1.5 · Errores del worker traducibles (S–M)
- **Ref.:** M5, R6.
- **Archivos:** `site/public/transcribe-worker.js` (~348–360 y mensajes de progreso), `site/public/app.js` (manejo de `message` y diccionario i18n).
- **Pasos:**
  1. En el worker, enviar errores como objeto con código: `{ type: "error", code: "loadFailed" | "transcribeFailed" | "translateFailed" | "downloadModel" | "unsupported" | "unknown", detail: "..." }`.
  2. En `app.js`, traducir cada código a texto es/en con el diccionario existente; mostrar `detail` solo como información secundaria y sin HTML.
  3. Revisar también los mensajes de estado/progreso que vengan en español fijo (por ejemplo "Descargando modelo…") y pasarlos a códigos o a `data-i18n`.
  4. Mantener compatibilidad con los mensajes actuales durante la transición (si llega un `string`, mostrarlo como antes).
- **Hecho cuando:** con la interfaz en inglés, un fallo de transcripción muestra un mensaje en inglés; en español se ve igual que antes.
- **Prueba:** manual forzando un error (archivo corrupto o worker con error), en ambos idiomas.
- **Riesgo:** medio si se escapan códigos; cubrir cada `postMessage({type:"error"})` del worker.

### T1.6 · Limpieza de código y accesibilidad básica (S)
- **Ref.:** B1, B2, B4, B8, R9.
- **Archivos:** `site/public/app.js`, `static/app.js`, `site/public/index.html`, `site/public/styles.css`.
- **Pasos:**
  1. Eliminar `isVideoFile` (app.js ~527) y usar la condición del helper en `handleFile`; en `static/app.js` quitar la condición duplicada `(file.type.startsWith("video/") || ext !== "webm" || ...)`.
  2. Pestañas: en `setSourceMode` (~502) manejar `ArrowLeft`, `ArrowRight`, `Home`, `End` y mover foco/activo (`aria-selected`, `tabindex`).
  3. Añadir `favicon.svg` en `site/public/` y `<link rel="icon" href="favicon.svg">` en `index.html`; añadir el archivo a la lista de assets si hace falta.
  4. Filas de segmento en `renderResult`: usar `<button type="button">` o añadir `role="button"`, `tabindex="0"` y teclado (Enter/Espacio) para saltar al tiempo.
  5. Revisar `aria-live` del progreso para que el lector no lea cada porcentaje (usar `aria-live="polite"` en el estado, no en todo el contenedor con porcentaje continuo).
- **Hecho cuando:** no hay 404 de favicon; las pestañas se manejan solo con teclado; los segmentos se activan con Enter/Espacio; `node --check` pasa.
- **Prueba:** manual con teclado; consola del navegador sin 404.
- **Riesgo:** bajo.

---

## Fase 2 — Uso local sin fricción

### T2.1 · Lanzador local `serve_local.py` (M)
- **Ref.:** A2, R1.
- **Archivos:** nuevo `serve_local.py` (raíz), `README.md`, `README.en.md`.
- **Pasos:**
  1. Servidor con `http.server.ThreadingHTTPServer` + `SimpleHTTPRequestHandler` apuntando a `site/public` (directorio configurable por argumento `--dir` y puerto `--port`, por defecto `127.0.0.1:3000`).
  2. Cabeceras en todas las respuestas: `COOP: same-origin`, `COEP: require-corp`, `CORP: same-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(self), geolocation=()`.
  3. `Content-Type` correcto: `.wasm` → `application/wasm`, `.mjs`/`.js` → `text/javascript; charset=utf-8` (el `mimetypes` de Python puede no conocer `.mjs`), `.json`, `.css`, `.svg`.
  4. Escuchar solo en `127.0.0.1`; rechazar `Host` que no sea local (igual que `server.py`).
  5. Abrir `http://127.0.0.1:<puerto>` en el navegador con `webbrowser.open` salvo `--no-browser`.
  6. Si `site/public/ort/*.wasm` no existe, mostrar un mensaje claro con el comando a ejecutar (`python site/scripts/fetch_ort.py`) y no arrancar en un estado roto.
  7. Documentar: "En local sin Node" → `python serve_local.py`. Mantener Wrangler solo para publicar.
- **Hecho cuando:** con Python 3.10+ y sin Node instalado, `python serve_local.py` sirve la app en `http://127.0.0.1:3000`, `curl -I` muestra `COOP` y `COEP`, `crossOriginIsolated === true` en consola y una transcripción de humo usa varios hilos WASM.
- **Prueba:** `curl -I` de `/`, `/app.js`, `/ort/ort-wasm-simd-threaded.wasm`; transcripción de un clip de 10 s.
- **Riesgo:** medio en el tipo MIME de `.mjs` (si es incorrecto, el worker de módulo no carga). Verificar en Chrome y Firefox.

### T2.2 · Lanzador y descarga: variante Windows (S)
- **Ref.:** A2, R1, R3.
- **Archivos:** `README.md`, `README.en.md`, opcional `serve_local.bat` / `fetch_ort.py`.
- **Pasos:**
  1. Documentar en el README: Windows usa `py serve_local.py` y `py site\scripts\fetch_ort.py`; no hace falta Git Bash ni WSL.
  2. Opcional: `serve_local.bat` de dos líneas (`@echo off` + `py serve_local.py %*`) y `fetch_ort.bat` equivalente, o dejarlo solo en el README.
  3. Aclarar en el README que Wrangler es solo para publicar en Cloudflare.
- **Hecho cuando:** un usuario en Windows sigue el README y llega a la app sin instalar Node.
- **Prueba:** revisión del README; si hay Windows disponible, ejecutar los comandos. Si no, comprobar que los comandos son válidos y que las rutas usan `\` correctamente.
- **Riesgo:** bajo.

### T2.3 · README: sección local, sin internet y navegadores (S)
- **Ref.:** R10, A2, A3.
- **Archivos:** `README.md`, `README.en.md`.
- **Pasos:**
  1. Reestructurar "Uso" en: (a) En línea, (b) En local (Python, 1 comando), (c) En local con Wrangler (para quien quiera el entorno de Cloudflare), (d) Publicar.
  2. Añadir "Uso sin internet": qué se descarga la primera vez (modelos y ORT), que el modelo queda en la caché del navegador, que cambiar de puerto/origen invalida esa caché y que la descarga del ORT es la única que requiere internet una vez.
  3. Añadir requisitos reales: Chrome/Edge/Safari recientes; Firefox funciona pero `navigator.share` y la grabación pueden variar.
  4. En ambos idiomas, mantener el mismo contenido.
- **Hecho cuando:** una persona sin conocimiento del repo puede seguir los pasos de local y de offline sin leer el código.
- **Prueba:** revisión de enlaces y comandos; ejecutar los comandos de local.
- **Riesgo:** bajo.

### T2.4 · Documentar versión y hash de `transformers.js` (S)
- **Ref.:** M9, R8.
- **Archivos:** nuevo `site/public/lib/README.md` o `VERSION`, `README.md`.
- **Pasos:**
  1. Crear `site/public/lib/VERSION` con: nombre, versión (`3.8.1`), URL de origen, fecha de descarga, hash del archivo y versión de ORT esperada (`1.22.0-dev.20250409-89f8206ba4`).
  2. Conectar con T1.2: el script de ORT puede imprimir y comparar la versión esperada.
  3. Añadir una nota en el README sobre cómo actualizar Transformers.js (descargar, poner versión/hash, actualizar ORT y hashes, correr pruebas).
- **Hecho cuando:** `VERSION` existe y coincide con lo que reporta el archivo empaquetado.
- **Prueba:** comprobar el hash con `sha256sum site/public/lib/transformers.js`.
- **Riesgo:** bajo.

### T2.5 · Pruebas mínimas de funciones puras (M)
- **Ref.:** M8, R8.
- **Archivos:** nuevo `site/tests/` (Node test runner, sin dependencias), `site/package.json` (solo scripts, `"type": "module"` si se separa la lógica), o un script `run-tests.sh`/`run-tests.py`.
- **Pasos:**
  1. Hacer exportables (o extraer a un módulo `site/public/lib/text-utils.js`) las funciones puras: `splitText`, `splitSegment`, `buildGroups`, `JUNK_TEXT`, `toSrt`, `toVtt`, `toTxt`, y la detección de frases basura. Si se extraen, actualizar `index.html`/`transcribe-worker.js`/`app.js` para importarlas sin duplicar.
  2. Tests con `node --test` para: texto vacío, texto largo (> 64 caracteres), puntuación, saltos de línea, `-->` y líneas en blanco en SRT/VTT, tiempos proporcionales que no se solapen, redondeo de milisegundos, SRT vs VTT (coma vs punto), TXT sin tiempos.
  3. Test de paridad: los mismos segmentos de entrada en Python (`subtitles.py`) y JS deben producir el mismo SRT/VTT/TXT (o documentar la diferencia si existe).
  4. Test de cabeceras: si T2.1 existe, comprobar con Python que las cabeceras COOP/COEP aparecen (se puede hacer con `urllib` y un servidor de prueba en un hilo).
  5. Añadir script `npm test` o `python -m unittest` y documentarlo en el README (sección corta).
- **Hecho cuando:** los tests pasan en local con un solo comando y fallan si se rompe una regla de formato.
- **Prueba:** ejecutar el comando de test; cambiar a propósito un carácter del formato y ver el fallo.
- **Riesgo:** medio: extraer funciones de `app.js` puede romper el empaquetado; hacerlo con calma y verificar con `node --check` y prueba manual. Alternativa de menor riesgo: exportar solo si el archivo ya es módulo; si no, copiar las funciones a un módulo y verificar.

---

## Fase 3 — Offline y memoria

### T3.1 · Aviso claro de "sin conexión" y comportamiento de la caché (S–M)
- **Ref.:** A3, R2 (opción b de D2).
- **Archivos:** `site/public/transcribe-worker.js` (~19–21), `site/public/app.js` (estados y errores), i18n.
- **Pasos:**
  1. En el worker, distinguir el error de descarga por red (`Failed to fetch`, `fetch failed`, `NetworkError`) y enviar `code: "offline"` con detalle.
  2. En `app.js`, mostrar un aviso: "Sin conexión: se usará la copia guardada del modelo si existe en este navegador". Si no hay copia, explicar que la primera descarga requiere internet.
  3. Revisar `env.useBrowserCache = true` (debe seguir activo) y no desactivar la caché al cambiar de calidad.
  4. En la interfaz, indicar junto a la calidad si el modelo ya está en caché, si es posible detectarlo sin descargarlo (por ejemplo con Cache Storage y la URL del modelo). Si es demasiado frágil, omitirlo y dejar solo el aviso.
  5. Documentar que la caché está ligada a `http://127.0.0.1:3000`: usar siempre el mismo puerto.
- **Hecho cuando:** con la red desconectada tras una transcripción previa, la app reutiliza el modelo y transcribe; sin caché muestra un mensaje comprensible, no un error técnico.
- **Prueba:** modo avión/DevTools offline después de una descarga completa; y borrando la caché para el caso contrario.
- **Riesgo:** medio: la API `Cache Storage` necesita comprobar el nombre de caché que usa Transformers.js; validar con la versión empaquetada antes de prometer detección.

### T3.2 · Modelos locales opcionales (M–L)
- **Ref.:** A3, R2 (opción a de D2, solo si D2 = a).
- **Archivos:** nuevo `site/scripts/fetch_models.py`, `site/public/transcribe-worker.js` (~19–21), `.gitignore`, `serve_local.py` (T2.1), README, CSP si aplica.
- **Pasos:**
  1. Elegir estructura: `site/public/models/<org>/<modelo>/...` con la misma disposición que Hugging Face (config, tokenizer y `onnx/model_quantized.onnx`).
  2. `fetch_models.py`: lista fija de modelos (`onnx-community/whisper-base`, `onnx-community/whisper-small`, `Xenova/opus-mt-en-es`, `Xenova/opus-mt-es-en`), descarga por HTTPS con hash o verificación de tamaño, mensajes de progreso, opción `--model` para bajar solo uno. Tamaños: ~80 MB base, ~240 MB small, ~115 MB por traductor.
  3. En el worker: si existe modo local (por ejemplo parámetro `localOnly` o lista de modelos presentes), poner `env.allowLocalModels = true` y `env.localModelPath = "/models/"`, y `env.allowRemoteModels = false` para no ir a Hugging Face. Si no hay copia local, comportamiento actual.
  4. Coordinar con `serve_local.py`: servir `/models/` y `Content-Type` correctos; si el worker cambia, mantener la CSP (ya permite `'self'`).
  5. Documentar: "Para uso 100 % sin internet, descarga los modelos una vez y arranca con `python serve_local.py`". Los modelos no van en git.
  6. Presupuesto de disco: una instalación completa ≈ 550 MB + ORT.
- **Hecho cuando:** con los modelos locales descargados y la red cortada, la transcripción y la traducción funcionan sin ninguna petición a `huggingface.co` (verificar en la pestaña Red).
- **Prueba:** transcripción + traducción con red bloqueada; revisar que no haya peticiones externas.
- **Riesgo:** alto en el worker: `allowLocalModels` con Transformers.js puede requerir rutas exactas y nombres de archivo; validar con un solo modelo (`whisper-base`) antes de generalizar. Mantener la opción remota como comportamiento por defecto para no romper la app publicada.

### T3.3 · Reducir el pico de memoria al decodificar y ajustar límites locales (M)
- **Ref.:** M2, R5.
- **Archivos:** `site/public/app.js` (`decodeAudio` ~633–675, validaciones de duración/tamaño en `handleFile`), `site/public/index.html` (textos de límites), README.
- **Pasos:**
  1. Investigar la ruta actual: hoy se lee el archivo a `ArrayBuffer`, se decodifica con `AudioContext.decodeAudioData` (mantiene el audio completo a 32 bits) y se hace un `OfflineAudioContext` a 16 kHz mono. Medir con un video de 10 min en escritorio y anotar memoria (DevTools → Memory).
  2. Reducciones de bajo riesgo:
     - Liberar referencias pronto (`file.arrayBuffer()` → `decodeAudioData` con el `ArrayBuffer` transferido; poner variables a `null` tras el render offline).
     - Para archivos con audio decodificable: usar `AudioContext` con `sampleRate: 16000` en la decodificación (si el navegador lo permite) y evitar el render offline cuando ya es mono a 16 kHz.
     - Mantener solo el canal 0 cuando el audio original es estéreo antes de transferir (además, reduce el mensaje al worker).
     - Para videos: intentar leer solo el audio con `HTMLMediaElement.captureStream()` + `MediaRecorder` no es fiable; mejor medir primero y, si el pico es alto, aplicar el límite de la siguiente opción.
  3. Límite local conservador: bajar el máximo de video a un valor medible (por ejemplo 150 MB y/o 5 min) **solo si** las pruebas muestran fallos por memoria; si no, mantener 300 MB/10 min y documentar el requisito de RAM. No cambiar límites sin medir.
  4. Añadir mensaje amigable si `decodeAudioData` lanza error por memoria o formato: "No se pudo decodificar el audio. Prueba con un archivo más corto o conviértelo a MP3/WAV/MP4".
  5. Documentar en README: "Si trabajas con videos largos en local, convierte antes a MP3/WAV con ffmpeg" y dar un ejemplo de comando.
  6. Opcional (solo si el resto se queda corto): permitir formatos extra aceptando un MP3/WAV ya convertido; no añadir dependencia de ffmpeg a la app.
- **Hecho cuando:** hay una medición antes/después (mismo archivo, mismo equipo) y un video de 10 min se comporta mejor o falla con un mensaje claro en vez de cerrar la pestaña.
- **Prueba:** medir con 1, 5 y 10 min; revisar consola y memoria.
- **Riesgo:** medio. No prometer "menos memoria" sin medirlo; si el navegador no deja decodificar a 16 kHz, dejar el camino actual.

---

## Fase 4 — Mantenimiento y cierre

### T4.1 · Decidir el futuro de la versión Python (S–M)
- **Ref.:** M4, M6, M7, R7; decisión D1.
- **Decisión (27-12-2026):** D1 = (b) congelar Python como `legacy`. La lógica de subtítulos queda duplicada en `subtitles.py` y `site/public/lib/subtitles.js`: si cambia el formato en JavaScript, hay que replicarlo en Python o retirar esa versión.
- **Si se congela como `legacy` (recomendado):**
  1. Añadir un aviso en `README.md`, `README.en.md`, `server.py` y `static/index.html`: "Versión anterior, no recibe mejoras; la app principal es `site/`".
  2. Corregir `@app.on_event("startup")` (~204) → `lifespan` (contexto asíncrono) para que no salgan avisos.
  3. Revisar `MAX_JOBS = 50` (~41, 287–290): rechazar nuevos trabajos (HTTP 429) cuando el número de trabajos activos/en cola alcance un tope (por ejemplo 4–8) y no solo purgar terminados; o limitar la cola a N.
  4. Apuntar en el plan que la lógica de subtítulos se duplica y que cualquier cambio en JS debe replicarse o retirarse.
- **Si se mantiene en serio:** alinear formatos (14), mensajes y reproductor; al menos los puntos 2 y 3; el coste es mayor y debe planificarse aparte.
- **Si se retira:** mover `server.py`, `subtitles.py`, `static/`, `requirements.txt` a una rama o etiqueta `python-legacy` y eliminarlos de `main`; actualizar README y badge.
- **Hecho cuando:** la decisión está escrita en el README (y en el repo, si se retira) y el código congelado no emite avisos al arrancar.
- **Prueba:** `python -m py_compile`; si se instalan dependencias, arrancar `uvicorn` y ver la ausencia de warnings de `on_event`.
- **Riesgo:** bajo si se congela; medio si se alinea.

### T4.2 · Dependabot/renovate y trazabilidad (S)
- **Ref.:** M9, R8.
- **Archivos:** `.github/dependabot.yml`, `site/public/lib/VERSION` (de T2.4).
- **Pasos:**
  1. Dependabot no puede actualizar un archivo empaquetado en `public/lib/`; en su lugar, crear una tarea/recordatorio en el README o un issue plantilla "Actualizar Transformers.js" con los pasos de T2.4.
  2. Revisar que Dependabot cubra `pip` (ya está) y añadir `github-actions` si se añaden workflows.
  3. Registrar en `VERSION` la fecha de la última revisión.
- **Hecho cuando:** existe un procedimiento escrito para actualizar Transformers.js y ORT.
- **Prueba:** revisión del documento.
- **Riesgo:** bajo.

### T4.3 · Escapado correcto en SRT/VTT (S)
- **Ref.:** B7, R9.
- **Archivos:** `site/public/app.js` (`toSrt`, `toVtt` ~1177–1187), `subtitles.py` (si se mantiene), tests de T2.5.
- **Pasos:**
  1. Normalizar el texto de cada segmento: reemplazar `-->` por `→` (o `- - >`), quitar `\r`, y evitar líneas en blanco internas (convertirlas en salto simple o espacio).
  2. En VTT, escapar `&`, `<`, `>` como entidades (`&amp;`, `&lt;`, `&gt;`) si el texto las contiene; en SRT no se escapan etiquetas, solo se sanea lo que rompe el formato.
  3. Añadir casos a los tests: segmento con `-->`, con línea en blanco, con `<i>` literal.
- **Hecho cuando:** el SRT/VTT generado con esos casos se abre bien en un reproductor o validador y los tests lo cubren.
- **Prueba:** tests + abrir el archivo en VLC o en un navegador con `<track>`.
- **Riesgo:** bajo.

### T4.4 · Detección de idioma: no asumir inglés en silencio (S)
- **Ref.:** B6.
- **Archivos:** `site/public/transcribe-worker.js` (`detectLanguage`).
- **Pasos:**
  1. Si no hay `lang_to_id` o la detección falla, devolver `null`/`"unknown"` y registrar un aviso (`console.warn`) con el motivo.
  2. En `app.js`, si el idioma es desconocido: usar el idioma elegido si no es "auto"; si es "auto", seguir con el comportamiento de Transformers.js (inglés) pero avisar en la interfaz ("No se pudo detectar el idioma; se usó inglés").
  3. Añadir clave i18n.
- **Hecho cuando:** el caso raro se ve como aviso, no como fallo silencioso.
- **Prueba:** simular el caso (quitar `lang_to_id` en una prueba manual o en un mock) y ver el aviso.
- **Riesgo:** bajo.

### T4.5 · Caché de estáticos y rutas relativas (S, opcional)
- **Ref.:** B3, B5.
- **Archivos:** `site/worker.js`, `site/public/index.html`, `serve_local.py` (T2.1).
- **Pasos:**
  1. En el Worker, añadir `Cache-Control` adecuado: `no-cache` para `index.html` y `theme.js`/`app.js`, y `public, max-age=31536000, immutable` para `lib/` y `ort/` (llevan versión fija). Comprobar que las cabeceras de seguridad se siguen aplicando.
  2. Cambiar `/theme.js`, `/styles.css`, `/app.js` por `./theme.js`, `./styles.css`, `./app.js` si se quiere que funcione en una subruta (revisar también las rutas que arma JS, incluidas las de `lib/` y `ort/`).
  3. Si no se necesita subruta, anotar la limitación en el README y no tocar (menos riesgo).
- **Hecho cuando:** `curl -I` muestra las cachés esperadas y la app carga igual en raíz; en subruta si se hizo el cambio.
- **Prueba:** `curl -I` y carga de la app.
- **Riesgo:** bajo; medio si se olvida alguna ruta construida en JS.

---

## 3. Orden recomendado de commits

1. `chore: punto de partida del plan` (T0.1, solo si se confirma el estado).
2. `fix: botón cancelar y protección de mensajes tardíos` (T1.1).
3. `chore: ORT sin archivos jsep y descarga multiplataforma` (T1.2).
4. `fix: descarga directa en escritorio y recordar opciones` (T1.3, T1.4).
5. `fix: errores de transcripción traducibles` (T1.5).
6. `chore: limpieza, favicon y accesibilidad de pestañas y segmentos` (T1.6).
7. `feat: servidor local sin dependencias` (T2.1, T2.2) + README (T2.3).
8. `chore: versión de transformers.js y pruebas de funciones puras` (T2.4, T2.5).
9. `feat: aviso offline` (T3.1) y, si se decide, modelos locales (T3.2).
10. `perf: decodificación de audio y límites` (T3.3).
11. `chore: versión Python legacy y mantenimiento` (T4.1–T4.5).

Un commit por tarea o por pareja lógica; mensaje en español o inglés, consistente con el historial.

---

## 4. Lista de comprobación final (antes de cerrar cada fase)

- [ ] `node --check` de `site/public/app.js`, `theme.js`, `worker.js`, `transcribe-worker.js` y `static/app.js`.
- [ ] `python -m py_compile server.py subtitles.py serve_local.py site/scripts/fetch_ort.py`.
- [ ] `python -m unittest` / `node --test` de la Fase 2 en verde.
- [ ] `curl -I http://127.0.0.1:3000/` con `COOP`, `COEP`, `CORP`, CSP, `nosniff`, `X-Frame-Options`.
- [ ] Transcripción manual de un clip de 10–30 s en español y otro en inglés, con calidad Normal.
- [ ] Cancelar a mitad y relanzar.
- [ ] Revisar que no hay peticiones a servidores nuestros (solo modelos/HF y, en la versión publicada, analítica de Cloudflare).
- [ ] README en español e inglés actualizado y coherente.
- [ ] Sin secretos ni rutas absolutas nuevas en el repo.

---

## 5. Riesgos generales y cómo reducirlos

| Riesgo | Probabilidad | Mitigación |
| --- | --- | --- |
| Romper el empaquetado del worker al extraer funciones (T2.5) | Media | Hacerlo en un commit aparte; `node --check`; prueba manual de transcripción. |
| Rutas de modelos locales incorrectas (T3.2) | Alta si se hace sin probar | Validar primero con `whisper-base`; mantener el modo remoto por defecto; no activar por defecto en la app publicada. |
| Cambio de memoria en móvil al tocar `decodeAudio` (T3.3) | Media | Medir antes/después; dejar el camino viejo si falla; probar en un móvil real antes de afirmar mejora. |
| Divergencia JS/Python al cambiar reglas de subtítulos | Alta con el tiempo | Decidir D1 pronto; pruebas de paridad (T2.5); congelar Python si no se usa. |
| Subir el límite de ORT o Transformers sin pruebas | Media | Fijar versiones y hashes; actualizar en un solo commit con pruebas y `VERSION`. |
| El usuario no tiene Python | Baja en el perfil objetivo | Alternativa documentada con Wrangler/Node; opcional empaquetar en un binario más adelante. |

---

## 6. Qué no incluye este plan

- Cambiar el modelo de transcripción o añadir WebGPU (se decidió WASM por calidad; solo se reconsidera con pruebas de exactitud).
- Subir a un servidor, cuentas, pagos o analítica propia.
- Rediseño visual de la interfaz.
- Formatos distintos de SRT, VTT y TXT (por ejemplo, subtítulos incrustados en video).
- Traducción a idiomas distintos de español e inglés.

---

## 7. Cierre

Con la Fase 1 y la Fase 2, la app pasa de "funciona con Node/Wrangler" a "se abre con Python y un comando, se controla y no descarga basura". La Fase 3 ataca las dos carencias reales que quedan para uso local: la dependencia de internet y la memoria en archivos largos. La Fase 4 reduce el coste de mantener dos versiones y deja escrito cómo actualizar las dependencias empaquetadas.
