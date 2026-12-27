"""Check the headers and MIME types of serve_local.py without a browser."""
import http.client
import tempfile
import threading
import unittest
from pathlib import Path

import serve_local


class ServeLocalTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        root = Path(cls.tmp.name)
        (root / "index.html").write_text("<!doctype html><title>ok</title>", encoding="utf-8")
        (root / "app.mjs").write_text("export {};", encoding="utf-8")
        (root / "mod.wasm").write_bytes(b"\x00asm")
        (root / "model.onnx").write_bytes(b"onnx")
        cls.server = serve_local.make_server(directory=str(root), port=0)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.tmp.cleanup()

    def request(self, path, host=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        headers = {"Host": host} if host else {}
        conn.request("GET", path, headers=headers)
        res = conn.getresponse()
        body = res.read()
        hdrs = {k.lower(): v for k, v in res.getheaders()}
        conn.close()
        return res.status, hdrs, body

    def test_page_and_headers(self):
        status, hdrs, body = self.request("/")
        self.assertEqual(status, 200)
        self.assertEqual(hdrs["cross-origin-opener-policy"], "same-origin")
        self.assertEqual(hdrs["cross-origin-embedder-policy"], "require-corp")
        self.assertEqual(hdrs["x-content-type-options"], "nosniff")
        self.assertIn("microphone=(self)", hdrs["permissions-policy"])
        self.assertIn("default-src 'self'", hdrs["content-security-policy"])
        self.assertIn(b"ok", body)

    def test_mime_types(self):
        status, hdrs, _ = self.request("/mod.wasm")
        self.assertEqual(status, 200)
        self.assertEqual(hdrs["content-type"], "application/wasm")
        status, hdrs, _ = self.request("/app.mjs")
        self.assertEqual(status, 200)
        self.assertTrue(hdrs["content-type"].startswith("text/javascript"))
        status, hdrs, _ = self.request("/model.onnx")
        self.assertEqual(status, 200)
        self.assertEqual(hdrs["content-type"], "application/octet-stream")

    def test_ort_files_match_downloader(self):
        import importlib.util
        script = Path(__file__).resolve().parent.parent / "site" / "scripts" / "fetch_ort.py"
        spec = importlib.util.spec_from_file_location("fetch_ort", script)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        self.assertEqual(set(serve_local.ORT_FILES), set(module.FILES))

    def test_rejects_foreign_host(self):
        status, _, _ = self.request("/", host="evil.example")
        self.assertEqual(status, 403)
        status, _, _ = self.request("/", host="localhost")
        self.assertEqual(status, 200)


if __name__ == "__main__":
    unittest.main()
