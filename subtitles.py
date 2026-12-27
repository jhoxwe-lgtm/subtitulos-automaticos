"""Format transcription segments as SRT, VTT and plain TXT.

Legacy: the main app uses site/public/lib/subtitles.js. These rules are
mirrored there; keep both in sync or retire this version.
"""


def _srt_time(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    ms = ms_total % 1000
    total_s = ms_total // 1000
    s = total_s % 60
    total_m = total_s // 60
    m = total_m % 60
    h = total_m // 60
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def _vtt_time(seconds: float) -> str:
    return _srt_time(seconds).replace(",", ".")


def _clean_text(text) -> str:
    """Clean segment text so it cannot break the subtitle format."""
    raw = "" if text is None else str(text)
    lines = []
    for line in raw.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        line = line.strip()
        if line:
            lines.append(line)
    return "\n".join(lines).replace("-->", "→")


def _vtt_text(text) -> str:
    return _clean_text(text).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def to_srt(segments) -> str:
    blocks = []
    for i, seg in enumerate(segments, start=1):
        blocks.append(
            f"{i}\n{_srt_time(seg['start'])} --> {_srt_time(seg['end'])}\n{_clean_text(seg['text'])}\n"
        )
    return "\n".join(blocks)


def to_vtt(segments) -> str:
    blocks = ["WEBVTT\n"]
    for seg in segments:
        blocks.append(
            f"{_vtt_time(seg['start'])} --> {_vtt_time(seg['end'])}\n{_vtt_text(seg['text'])}\n"
        )
    return "\n".join(blocks)


def to_txt(segments) -> str:
    return "\n".join(_clean_text(seg["text"]) for seg in segments) + ("\n" if segments else "")
