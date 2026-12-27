// Runs Whisper inside the browser with WASM (using several threads when the
// page is cross-origin isolated). WebGPU is not used on purpose: it gave wrong
// results with these models (see the README). The audio never leaves the device.
import { pipeline, env, Tensor, WhisperTextStreamer } from "./lib/transformers.js";

// base is fast and light; small is more accurate with music and songs, but
// downloads about 240 MB and is slower.
const MODELS = {
  base: "onnx-community/whisper-base",
  small: "onnx-community/whisper-small",
};

// Translation models (Spanish <-> English), about 115 MB each the first time.
const TRANSLATORS = {
  "en-es": "Xenova/opus-mt-en-es",
  "es-en": "Xenova/opus-mt-es-en",
};
const LANG_NAMES = { es: "español", en: "inglés" };

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL("./ort/", self.location.href).href;
if (self.crossOriginIsolated) {
  const cores = self.navigator.hardwareConcurrency || 4;
  env.backends.onnx.wasm.numThreads = Math.max(1, Math.min(4, cores - 1));
}

let transcriber = null;
let currentModel = null;
let backend = null;
let translator = null;
let currentPair = null;

function post(message) {
  self.postMessage(message);
}

function onModelProgress(kind) {
  return function (event) {
    if (!event || !event.file) return;
    if (event.status === "progress" && event.total) {
      post({
        type: "download",
        kind,
        file: event.file,
        loaded: event.loaded || 0,
        total: event.total,
        progress: Math.round(Math.max(0, Math.min(100, event.progress || 0))),
      });
    }
  };
}

async function getTranscriber(modelKey) {
  const key = MODELS[modelKey] ? modelKey : "base";
  if (transcriber && currentModel === key) return transcriber;
  if (transcriber) {
    // Free memory before loading another model (phones have little RAM).
    try {
      await transcriber.dispose();
    } catch (_) {}
    transcriber = null;
    currentModel = null;
  }
  currentModel = key;
  try {
    transcriber = await pipeline("automatic-speech-recognition", MODELS[key], {
      device: "wasm",
      dtype: "q8",
      progress_callback: onModelProgress("speech"),
    });
  } catch (error) {
    transcriber = null;
    currentModel = null;
    throw error;
  }
  backend = "wasm";
  post({ type: "backend", backend });
  return transcriber;
}

// Detect the spoken language from the first 30 seconds. transformers.js does
// not run Whisper language detection on its own, so we read the logits of the
// first decoder step (after <|startoftranscript|>) and pick the best language token.
async function detectLanguage(t, audio) {
  const model = t.model;
  const gc = model.generation_config;
  if (!gc || !gc.lang_to_id) return "en";

  const inputs = await t.processor(audio);
  const output = await model.forward({
    input_features: inputs.input_features,
    decoder_input_ids: new Tensor("int64", [gc.decoder_start_token_id], [1, 1]),
  });
  const logits = output.logits;
  const vocab = logits.dims[logits.dims.length - 1];
  const offset = logits.data.length - vocab;

  let best = null;
  let bestValue = -Infinity;
  for (const [token, id] of Object.entries(gc.lang_to_id)) {
    const code = token.replace(/^<\|/, "").replace(/\|>$/, "");
    if (code.length !== 2 || id >= vocab) continue;
    const value = logits.data[offset + id];
    if (value > bestValue) {
      bestValue = value;
      best = code;
    }
  }
  return best || "en";
}

// Phrases Whisper often invents over music or silence.
const JUNK_TEXT = /^(subt[ií]tulos?.*(amara|comunidad).*|.*amara\.org.*|(gracias|gracias a todos) por ver( este| el)? v[ií]deo\.?|thanks for watching\.?|(like y )?suscr[ií]bete( al canal)?\.?|por favor,? suscr[ií]bete.*)$/i;

// Split a long text into subtitle-sized pieces. Prefer sentence ends, then
// commas, then word breaks.
function splitText(text, maxChars) {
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
function splitSegment(seg, maxChars, maxDuration) {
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
function buildGroups(chunks, duration) {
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

function splitTranslated(start, end, text) {
  return splitSegment({ start, end, text }, 64, 8).map((piece) => ({
    start: Math.round(piece.start * 1000) / 1000,
    end: Math.round(piece.end * 1000) / 1000,
    text: piece.text,
  }));
}

async function getTranslator(pair) {
  if (translator && currentPair === pair) return translator;
  if (translator) {
    try {
      await translator.dispose();
    } catch (_) {}
    translator = null;
    currentPair = null;
  }
  // Free the speech model first: phones have little memory.
  if (transcriber) {
    try {
      await transcriber.dispose();
    } catch (_) {}
    transcriber = null;
    currentModel = null;
  }
  currentPair = pair;
  try {
    translator = await pipeline("translation", TRANSLATORS[pair], {
      device: "wasm",
      dtype: "q8",
      progress_callback: onModelProgress("translation"),
    });
  } catch (error) {
    translator = null;
    currentPair = null;
    throw error;
  }
  return translator;
}

// Translate each subtitle line with a small local model (Spanish <-> English).
// If the source language is not Spanish or English, the text is left as is.
async function translateGroups(groups, from, to) {
  const pair = from + "-" + to;
  const info = { requested: true, applied: false, from, to };
  if (!TRANSLATORS[pair]) {
    info.reason = "unsupported";
    return { segments: groups.flat(), info };
  }
  if (!groups.length) {
    info.applied = true;
    return { segments: [], info };
  }
  post({ type: "status", stage: "loading_translator" });
  const tr = await getTranslator(pair);
  const out = [];
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const start = group[0].start;
    const end = group[group.length - 1].end;
    const fullText = group.map((p) => p.text).join(" ");
    let pieces = group;
    try {
      // Translate the whole sentence, then split the result into lines.
      const res = await tr(fullText, { max_new_tokens: 512 });
      const translated = Array.isArray(res) && res[0] ? String(res[0].translation_text || "").trim() : "";
      if (translated) pieces = splitTranslated(start, end, translated);
    } catch (_) {
      // Keep the original lines if this sentence fails.
    }
    for (const p of pieces) out.push(p);
    post({ type: "translating", done: i + 1, total: groups.length, target: to });
  }
  info.applied = true;
  return { segments: out, info };
}

async function transcribe(message) {
  const { audio, duration, language, model, target } = message;

  post({ type: "status", stage: "loading_model" });
  const t = await getTranscriber(model);

  let lang = language;
  let detected = language === "auto" ? null : language;
  if (language === "auto") {
    post({ type: "status", stage: "detecting" });
    lang = await detectLanguage(t, audio);
    detected = lang;
  }

  post({ type: "status", stage: "transcribing", language: lang });

  let lastPost = 0;
  const streamer = new WhisperTextStreamer(t.tokenizer, {
    skip_prompt: true,
    on_chunk_end: (time) => {
      const now = Date.now();
      if (now - lastPost < 300 && time < duration) return;
      lastPost = now;
      post({ type: "progress", time });
    },
  });

  const output = await t(audio, {
    language: lang,
    task: "transcribe",
    return_timestamps: true,
    chunk_length_s: 30,
    stride_length_s: 5,
    streamer,
  });

  const groups = buildGroups(output.chunks, duration);
  let segments = groups.flat();

  // Translate the subtitles when the user asked for a different language.
  const source = detected || lang;
  let translation = null;
  if (target && target !== "same" && target !== source) {
    const res = await translateGroups(groups, source, target);
    segments = res.segments;
    translation = res.info;
  }
  post({
    type: "result",
    detected_language: detected,
    duration,
    segments,
    backend,
    translation,
    target_language: target && target !== "same" ? target : null,
  });
}

self.onmessage = async (event) => {
  const message = event.data || {};
  if (message.type !== "transcribe") return;
  try {
    await transcribe(message);
  } catch (error) {
    // Send a code so the page can show the message in the page language.
    const detail = (error && error.message) || "";
    let code = "transcribeFailed";
    if (/fetch|network|load|download/i.test(detail)) code = "modelDownload";
    post({ type: "error", code, message: detail || "Error al transcribir." });
  }
};
