#!/usr/bin/env python3
"""Serve the web app locally with only the Python standard library.

No Node.js, no Wrangler and no Cloudflare account are needed. The server
sends the COOP/COEP/CORP headers that multi-threaded WebAssembly needs and
the same security headers as the Cloudflare Worker.

    python serve_local.py
    python serve_local.py --port 8080 --no-browser
"""
import argparse
import os
import sys
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
DEFAULT_DIR = os.path.join(ROOT, "site", "public")
ALLOWED_HOSTS = {"127.0.0.1", "localhost", "::1"}

# ONNX Runtime files needed by the worker (same as site/scripts/fetch_ort.py).
# The bundled onnxruntime-web also loads the jsep pair for the WASM backend.
ORT_FILES = (
    "ort-wasm-simd-threaded.mjs",
    "ort-wasm-simd-threaded.wasm",
    "ort-wasm-simd-threaded.jsep.mjs",
    "ort-wasm-simd-threaded.jsep.wasm",
)

CSP = "; ".join([
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
])

SECURITY_HEADERS = {
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": CSP,
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
}

# Python's mimetypes module does not know all of these on every system.
MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".wasm": "application/wasm",
    ".onnx": "application/octet-stream",
    ".spm": "application/octet-stream",
    ".txt": "text/plain; charset=utf-8",
}


def is_local_host(value):
    """True when the Host header names the local machine (any port)."""
    host = (value or "").strip().lower()
    if not host:
        return False
    if host.startswith("["):
        name = host[1:].split("]", 1)[0]
    else:
        name = host.split(":", 1)[0]
    return name in ALLOWED_HOSTS


class LocalHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        for name, value in SECURITY_HEADERS.items():
            self.send_header(name, value)
        super().end_headers()

    def guess_type(self, path):
        ext = os.path.splitext(path)[1].lower()
        if ext in MIME_TYPES:
            return MIME_TYPES[ext]
        return super().guess_type(path)

    def _check_host(self):
        if is_local_host(self.headers.get("Host")):
            return True
        self.send_error(403, "Host not allowed")
        return False

    def do_GET(self):
        if self._check_host():
            super().do_GET()

    def do_HEAD(self):
        if self._check_host():
            super().do_HEAD()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))


def make_server(directory=DEFAULT_DIR, host="127.0.0.1", port=3000):
    """Create the HTTP server without starting it. Useful for tests."""
    handler = partial(LocalHandler, directory=directory)
    return ThreadingHTTPServer((host, port), handler)


def missing_ort(directory):
    ort_dir = os.path.join(directory, "ort")
    return [name for name in ORT_FILES if not os.path.isfile(os.path.join(ort_dir, name))]


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Sirve la app web de subtítulos en local (sin Node ni Wrangler)."
    )
    parser.add_argument("--dir", default=DEFAULT_DIR, help="carpeta a servir (por defecto site/public)")
    parser.add_argument("--port", type=int, default=3000, help="puerto local (por defecto 3000)")
    parser.add_argument("--host", default="127.0.0.1", help="dirección local (por defecto 127.0.0.1)")
    parser.add_argument("--no-browser", action="store_true", help="no abrir el navegador")
    args = parser.parse_args(argv)

    directory = os.path.abspath(args.dir)
    if not os.path.isfile(os.path.join(directory, "index.html")):
        print("No se encontró index.html en " + directory, file=sys.stderr)
        return 2
    if args.host not in ALLOWED_HOSTS:
        print("Por seguridad solo se puede servir en 127.0.0.1, localhost o ::1.", file=sys.stderr)
        return 2

    missing = missing_ort(directory)
    if missing:
        print("Faltan archivos de ONNX Runtime en " + os.path.join(directory, "ort") + ":", file=sys.stderr)
        for name in missing:
            print("  - " + name, file=sys.stderr)
        print("Ejecuta primero:  python site/scripts/fetch_ort.py", file=sys.stderr)
        return 1

    try:
        server = make_server(directory=directory, host=args.host, port=args.port)
    except OSError as err:
        print("No se pudo abrir el puerto " + str(args.port) + ": " + str(err), file=sys.stderr)
        return 1

    port = server.server_address[1]
    host_for_url = "[::1]" if args.host == "::1" else args.host
    url = "http://" + host_for_url + ":" + str(port) + "/"
    print("Sirviendo " + directory)
    print("Abre " + url + "  (Ctrl+C para parar)")
    sys.stdout.flush()

    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nParando el servidor.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
