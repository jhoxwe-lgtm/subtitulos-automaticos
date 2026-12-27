// Cloudflare Worker: serves the static app and adds headers that enable
// multi-threaded WebAssembly (SharedArrayBuffer) in the browser, plus
// security headers (CSP, no framing, nosniff, privacy headers).
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' https://static.cloudflareinsights.com",
  "worker-src 'self' blob:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co https://cloudflareinsights.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    // Only third-party files pinned by version and hash (the bundled
    // Transformers.js and ONNX Runtime) can be cached forever. The app files
    // and the small local modules change with the app, so check them again.
    const path = new URL(request.url).pathname;
    const immutable =
      path === "/lib/transformers.js" || path.startsWith("/ort/");
    headers.set(
      "Cache-Control",
      immutable ? "public, max-age=31536000, immutable" : "no-cache"
    );
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    headers.set("Cross-Origin-Resource-Policy", "same-origin");
    headers.set("Content-Security-Policy", CSP);
    headers.set("X-Frame-Options", "DENY");
    headers.set("Strict-Transport-Security", "max-age=31536000");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "no-referrer");
    headers.set("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
