"""Check that the Python and JavaScript subtitle formats give the same output."""
import json
import subprocess
import unittest
from pathlib import Path

import subtitles

ROOT = Path(__file__).resolve().parent.parent

SEGMENTS = [
    {"start": 0.5, "end": 2.346, "text": "Hola mundo"},
    {"start": 2.346, "end": 61.259, "text": "Segunda línea"},
    {"start": 61.259, "end": 62.0, "text": "A --> B\r\n\r\n<i>C</i> & D"},
]


class ParityTest(unittest.TestCase):
    def test_python_matches_javascript(self):
        module = (ROOT / "site" / "public" / "lib" / "subtitles.js").as_uri()
        script = (
            "import { toSrt, toVtt, toTxt } from " + json.dumps(module) + ";"
            "const segs = " + json.dumps(SEGMENTS) + ";"
            "console.log(JSON.stringify({ srt: toSrt(segs), vtt: toVtt(segs), txt: toTxt(segs) }));"
        )
        try:
            result = subprocess.run(
                ["node", "--input-type=module", "-e", script],
                capture_output=True,
                text=True,
                check=True,
                cwd=str(ROOT),
            )
        except FileNotFoundError:
            self.skipTest("node is not installed")
        except subprocess.CalledProcessError as err:
            self.fail("node failed: " + err.stderr)
        js = json.loads(result.stdout)
        self.assertEqual(subtitles.to_srt(SEGMENTS), js["srt"])
        self.assertEqual(subtitles.to_vtt(SEGMENTS), js["vtt"])
        self.assertEqual(subtitles.to_txt(SEGMENTS), js["txt"])


if __name__ == "__main__":
    unittest.main()
