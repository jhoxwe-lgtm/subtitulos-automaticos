"""Tests for the local model downloader (site/scripts/fetch_models.py)."""
import hashlib
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "site", "scripts"))

import fetch_models  # noqa: E402


class FetchModelsTest(unittest.TestCase):
    def test_every_file_has_sha256(self):
        for key, spec in fetch_models.MODELS.items():
            for entry in spec["files"]:
                with self.subTest(model=key, path=entry["path"]):
                    self.assertRegex(entry["sha256"], r"^[0-9a-f]{64}$")

    def test_file_ok_checks_hash_and_size(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "config.json")
            with open(path, "wb") as fh:
                fh.write(b"hola")
            good = hashlib.sha256(b"hola").hexdigest()
            self.assertTrue(fetch_models.file_ok(path, {"size": 4, "sha256": good}))
            self.assertFalse(fetch_models.file_ok(path, {"size": 4, "sha256": "0" * 64}))
            self.assertFalse(fetch_models.file_ok(path, {"size": 5, "sha256": good}))


if __name__ == "__main__":
    unittest.main()
