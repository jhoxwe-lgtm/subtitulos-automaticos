"""Format transcription segments as SRT, VTT and plain TXT."""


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


def to_srt(segments) -> str:
    blocks = []
    for i, seg in enumerate(segments, start=1):
        blocks.append(
            f"{i}\n{_srt_time(seg['start'])} --> {_srt_time(seg['end'])}\n{seg['text']}\n"
        )
    return "\n".join(blocks)


def to_vtt(segments) -> str:
    blocks = ["WEBVTT\n"]
    for seg in segments:
        blocks.append(
            f"{_vtt_time(seg['start'])} --> {_vtt_time(seg['end'])}\n{seg['text']}\n"
        )
    return "\n".join(blocks)


def to_txt(segments) -> str:
    return "\n".join(seg["text"] for seg in segments) + ("\n" if segments else "")
