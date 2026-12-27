// Runs Whisper inside the browser with WASM (using several threads when the
// page is cross-origin isolated). WebGPU is not used on purpose: it gave wrong
// results with these models (see the README). The audio never leaves the device.
import { pipeline, env, Tensor, WhisperTextStreamer } from "./lib/transformers.js";
import { buildGroups, splitTranslated } from "./lib/subtitles.js";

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

// Remote downloads from Hugging Face are the default. If a model was
// installed with `python site/scripts/fetch_models.py`, the worker loads it
// from /models/ and does not contact Hugging Face for that model.
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.localModelPath = "/models/";

// Keep the browser cache on: it lets a model downloaded once work offline.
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
let localModels = null;

// Read the list of locally installed models. Missing manifest means none.
async function getLocalModels() {
  if (localModels) return localModels;
  try {
    const res = await fetch(new URL("./models/manifest.json", self.location.href), { cache: "no-store" });
    const data = res.ok ? await res.json() : null;
    localModels = new Set(Array.isArray(data && data.models) ? data.models : []);
  } catch (_) {
    localModels = new Set();
  }
  return localModels;
}

// Local-only mode for installed models (works without internet); remote mode
// for the rest. The worker is created for one job, so the mode is safe to set.
async function configureModel(modelId) {
  const models = await getLocalModels();
  const local = models.has(modelId);
  env.allowLocalModels = local;
  env.allowRemoteModels = !local;
}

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
    await configureModel(MODELS[key]);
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
// Returns null if detection is not possible; the caller warns and uses English.
async function detectLanguage(t, audio) {
  const model = t.model;
  const gc = model.generation_config;
  if (!gc || !gc.lang_to_id) {
    console.warn("Language detection skipped: the model has no lang_to_id.");
    return null;
  }

  try {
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
    if (!best) {
      console.warn("Language detection failed: no language token was found.");
      return null;
    }
    return best;
  } catch (error) {
    console.warn("Language detection failed: " + ((error && error.message) || error));
    return null;
  }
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
    await configureModel(TRANSLATORS[pair]);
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
  let detectionFailed = false;
  if (language === "auto") {
    post({ type: "status", stage: "detecting" });
    const guess = await detectLanguage(t, audio);
    if (guess) {
      lang = guess;
      detected = guess;
    } else {
      // transformers.js uses English when no language is given.
      lang = "en";
      detectionFailed = true;
    }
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
    detection_failed: detectionFailed,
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
    const offline = self.navigator && self.navigator.onLine === false;
    let code = "transcribeFailed";
    if (/not found locally/i.test(detail)) {
      code = "localModel";
    } else if (/failed to fetch|fetch failed|networkerror|network error|load failed|err_internet_disconnected|econnrefused|enotfound/i.test(detail) || (offline && /fetch|network|load|download/i.test(detail))) {
      code = "offline";
    } else if (/fetch|network|load|download/i.test(detail)) {
      code = "modelDownload";
    }
    post({ type: "error", code, message: detail || "Error al transcribir." });
  }
};
