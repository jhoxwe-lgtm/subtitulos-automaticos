# Auditoría de privacidad y seguridad — Subtítulos automáticos

- **Fecha:** 27 de diciembre de 2026
- **Alcance:** app web (`site/`), Worker y CSP (`site/worker.js`, `serve_local.py`), scripts de descarga (`site/scripts/`), versión Python legacy (`server.py`), repositorio de GitHub y demo publicada.
- **Perspectiva:** el creador (repositorio, cuenta, cadena de suministro) y las personas que usan la app (audio, archivo, navegador).

## 1. Datos de quien usa la app

| Comprobación | Resultado |
| --- | --- |
| ¿Se sube el audio o el vídeo a algún servidor? | No. Se decodifica con Web Audio y se transcribe en un Web Worker. |
| ¿Se sube el texto para traducir? | No. El traductor (`opus-mt`) corre en el mismo Web Worker. |
| Peticiones externas al abrir la página publicada | Solo el script de analítica de visitas que Cloudflare inyecta en el borde (`static.cloudflareinsights.com/beacon.min.js`). No está en el HTML del repositorio y no recibe el audio ni el archivo. |
| Peticiones externas al transcribir o traducir | Solo descargas de modelos desde Hugging Face (`huggingface.co`, `*.hf.co`) cuando el modelo no está instalado en local. Con modelos locales, ninguna. |
| Cabecera `Referrer-Policy` | `no-referrer` (antes `strict-origin-when-cross-origin`, que enviaba el origen a sitios externos). |
| `Cross-Origin-Resource-Policy` | `same-origin` en el Worker y en `serve_local.py` (antes `cross-origin` en el Worker). |
| `Permissions-Policy` | `camera=(), microphone=(self), geolocation=()`: el micrófono solo para la propia página. |
| Almacenamiento en el navegador | `localStorage` solo guarda preferencias (idioma, tema, calidad, idioma de salida). Ni archivos ni resultados. |
| Inyección de HTML | El texto de los segmentos y los nombres de archivo se pintan con `textContent`; el único `innerHTML` sirve para vaciar la lista. No hay `eval` ni `new Function`. |
| CSP | `default-src 'self'`, sin `unsafe-inline`; `script-src` solo propio, `wasm-unsafe-eval` y el beacon de Cloudflare; `object-src 'none'`; `frame-ancestors 'none'`; `form-action 'self'`. |
| Datos al descargar | Todo se genera en el navegador con `Blob`; el nombre del archivo es el del archivo original (sin rutas). |

**Riesgo aceptado:** el beacon de analítica de visitas que añade Cloudflare a la página publicada revela IP, agente de usuario y URL de la página a Cloudflare. No recibe el audio ni el archivo. Se mantiene porque la plataforma lo inyecta y el README ya lo explica. Si se quiere bloquear, basta quitar `https://static.cloudflareinsights.com` de `script-src` y `https://cloudflareinsights.com` de `connect-src` en `site/worker.js`; el navegador mostrará un error de CSP en la consola.

## 2. Robustez de la app y headers

- `serve_local.py` solo escucha en `127.0.0.1`, `localhost` o `::1`, rechaza un `Host` que no sea local (evita DNS rebinding) y no permite otros métodos que GET y HEAD.
- La versión Python legacy escucha en local, rechaza `Host` y `Origin` no locales, limita tamaño (300 MB), duración (10 min) y trabajos activos (6, HTTP 429), borra el audio al terminar y sirve descargas con nombre ASCII seguro.
- La app limita formato (lista de extensiones), tamaño (300 MB) y duración (10 min); el Worker no ejecuta código del usuario.
- No se encontraron XSS, inyección de rutas, CSRF ni fugas de datos en el código revisado.
- **Corregido:** `site/scripts/fetch_models.py` solo verificaba el SHA-256 de los archivos ONNX y el tamaño de los demás (`tokenizer.json`, `config.json`, etc.). Ahora los 44 archivos de los 4 modelos tienen SHA-256 y se verifica antes de guardar. Además, la descarga se corta si recibe más bytes de los esperados.

## 3. Repositorio y cuenta del creador

| Comprobación | Resultado |
| --- | --- |
| Secretos en archivos o historial (30 commits) | Ninguno: sin `.env`, claves, tokens ni claves privadas. |
| Alertas de secret scanning y Dependabot | 0 abiertas. |
| Secret scanning y push protection | Activados. |
| Patrones no proveedor y comprobación de validez de secretos | Desactivados. Intenté activarlos por la API de GitHub y la API respondió 200 pero no cambió el ajuste (el token no tiene permiso de administración para esto). Hay que activarlos a mano en Settings → Code security. |
| Colaboradores | Solo `jhoxwe-lgtm` (admin). |
| Deploy keys, webhooks y workflows propios | Ninguno. |
| Protección de `main` | Activa: sin force-push ni borrado; sin firmas obligatorias ni revisión obligatoria (un solo mantenedor). |
| `.gitignore` | Excluye `.env*`, entornos virtuales, registros, `data/`, `out/`, `site/.wrangler/`, `site/public/ort/` y `site/public/models/`. |
| Dependencias del navegador | Congeladas: Transformers.js 3.8.1 y ONNX Runtime Web 1.22.0-dev, con hash en `VERSION` y en `fetch_ort.py`. |
| `requirements.txt` (Python legacy) | Sin fijar versiones; Dependabot propone subir `av` a 19.1.0 (PR #1 abierto, no fusionado). No afecta a la demo publicada. |

## 4. Recomendaciones no aplicadas

1. Decidir si se fusiona el PR #1 de Dependabot (`av` 19.1.0) o se fija `requirements.txt`; la versión Python está congelada como legacy.
2. Si algún día se publica en un dominio propio, valorar quitar el beacon de analítica de la CSP.
3. Activar revisión obligatoria en `main` solo si se añade otro mantenedor que pueda aprobar PRs.
4. Activar en GitHub, a mano, *Secret scanning → Non-provider patterns* y *Validity checks* (ver tabla anterior).
