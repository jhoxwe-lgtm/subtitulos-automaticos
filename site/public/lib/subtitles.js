// Pure helpers for subtitle text and formats. Shared by app.js,
// transcribe-worker.js and the tests. Same rules as subtitles.py.
// Text is cleaned and split here; nothing in this file touches the DOM or the
// network, so it can be tested directly with node --test.

// Phrases Whisper often invents over music or silence.
export const JUNK_TEXT = /^(subt[ií]tulos?.*(amara|comunidad).*|.*amara\.org.*|(gracias|gracias a todos) por ver( este| el)? v[ií]deo\.?|thanks for watching\.?|(like y )?suscr[ií]bete( al canal)?\.?|por favor,? suscr[ií]bete.*)$/i;

// Split a long text into subtitle-sized pieces. Prefer sentence ends, then
// commas, then word breaks.
export function splitText(text, maxChars) {
  const parts = [];
  const sentences = text.split(/(?<=[.!?…])\s+/).filter(Boolean);
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      parts.push(sentence);
      continue;
    }
    const clauses = sentence.split(/(?<=[,;:])\s+/).filter(Boolean);
    let cur = "";
    for (const clause of clauses) {
      if (!cur) cur = clause;
      else if ((cur + " " + clause).length <= maxChars) cur += " " + clause;
      else {
        parts.push(cur);
        cur = clause;
      }
    }
    if (cur) parts.push(cur);
  }
  const out = [];
  for (const part of parts) {
    if (part.length <= maxChars) {
      out.push(part);
      continue;
    }
    const words = part.split(/\s+/);
    let cur = "";
    for (const word of words) {
      if (!cur) cur = word;
      else if ((cur + " " + word).length <= maxChars) cur += " " + word;
      else {
        out.push(cur);
        cur = word;
      }
    }
    if (cur) out.push(cur);
  }
  return out.filter((p) => p && p.trim());
}

// Whisper sometimes returns one segment with many sentences and a long time
// range. Split it and share the time by text length, so each line appears
// closer to when it is sung.
export function splitSegment(seg, maxChars, maxDuration) {
  const duration = seg.end - seg.start;
  if (duration <= maxDuration && seg.text.length <= maxChars) return [seg];
  const parts = splitText(seg.text, maxChars);
  if (parts.length <= 1) return [seg];
  const weights = parts.map((p) => Math.max(1, p.length));
  const total = weights.reduce((a, b) => a + b, 0);
  const out = [];
  let t = seg.start;
  for (let i = 0; i < parts.length; i++) {
    const d = (duration * weights[i]) / total;
    const start = Math.round(t * 100) / 100;
    const end = i === parts.length - 1 ? seg.end : Math.round((t + d) * 100) / 100;
    out.push({
      start,
      end: Math.min(seg.end, Math.max(end, start + 0.3)),
      text: parts[i].trim(),
    });
    t += d;
  }
  return out;
}

// Each Whisper chunk becomes a group: one full sentence with its time range.
// The group is split into subtitle lines later, so a translation can use the
// whole sentence and then share the time between the translated lines.
export function buildGroups(chunks, duration) {
  const groups = [];
  let lastEnd = 0;
  for (const chunk of chunks || []) {
    const text = String(chunk.text || "").trim();
    if (!text) continue;
    // Drop markers like "[BLANK_AUDIO]" or "(música)" from silent parts.
    if (/^(\[[^\]]*\]|\([^)]*\)|♪|\s)+$/.test(text)) continue;
    if (JUNK_TEXT.test(text)) continue;
    const stamp = Array.isArray(chunk.timestamp) ? chunk.timestamp : [];
    let start = typeof stamp[0] === "number" ? stamp[0] : lastEnd;
    let end = typeof stamp[1] === "number" ? stamp[1] : duration;
    if (start < lastEnd) start = lastEnd;
    if (!isFinite(end) || end <= start) end = Math.min(duration, start + 1.5);
    if (end > duration && duration > 0) end = duration;
    if (end <= start) end = start + 0.2;
    lastEnd = end;
    const pieces = splitSegment({ start, end, text }, 64, 8).map((piece) => ({
      start: Math.round(piece.start * 1000) / 1000,
      end: Math.round(piece.end * 1000) / 1000,
      text: piece.text,
    }));
    groups.push(pieces);
  }
  return groups;
}

export function splitTranslated(start, end, text) {
  return splitSegment({ start, end, text }, 64, 8).map((piece) => ({
    start: Math.round(piece.start * 1000) / 1000,
    end: Math.round(piece.end * 1000) / 1000,
    text: piece.text,
  }));
}

// Subtitle formats: same rules as subtitles.py.
function pad(n, width) {
  return String(n).padStart(width, "0");
}
export function srtTime(seconds) {
  const msTotal = Math.max(0, Math.round(seconds * 1000));
  const ms = msTotal % 1000;
  const totalS = Math.floor(msTotal / 1000);
  const s = totalS % 60;
  const totalM = Math.floor(totalS / 60);
  const m = totalM % 60;
  const h = Math.floor(totalM / 60);
  return pad(h, 2) + ":" + pad(m, 2) + ":" + pad(s, 2) + "," + pad(ms, 3);
}
export function vttTime(seconds) {
  return srtTime(seconds).replace(",", ".");
}
// Clean segment text so it cannot break the subtitle format: no stray carriage
// returns, no blank lines and no "-->" arrow. Same rule as subtitles.py.
export function cleanText(text) {
  return String(text == null ? "" : text)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n")
    .replace(/-->/g, "→");
}
// VTT reads tags and entities, so escape &, < and >.
export function vttText(text) {
  return cleanText(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
export function toSrt(segments) {
  return segments
    .map((seg, i) => (i + 1) + "\n" + srtTime(seg.start) + " --> " + srtTime(seg.end) + "\n" + cleanText(seg.text) + "\n")
    .join("\n");
}
export function toVtt(segments) {
  const blocks = ["WEBVTT\n"];
  for (const seg of segments) {
    blocks.push(vttTime(seg.start) + " --> " + vttTime(seg.end) + "\n" + vttText(seg.text) + "\n");
  }
  return blocks.join("\n");
}
export function toTxt(segments) {
  return segments.map((seg) => cleanText(seg.text)).join("\n") + (segments.length ? "\n" : "");
}
