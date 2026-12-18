(function () {
  "use strict";

  const MAX_DURATION = 600;
  const MAX_BYTES = 300 * 1024 * 1024;
  const ALLOWED_EXTS = ["mp3", "wav", "m4a", "m4b", "aac", "ogg", "oga", "opus", "flac", "mp4", "m4v", "mov", "webm", "3gp"];
  const MIME_EXTS = {
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/wave": "wav",
    "audio/mp4": "m4a",
    "audio/x-m4a": "m4a",
    "audio/m4a": "m4a",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "application/ogg": "ogg",
    "audio/opus": "opus",
    "audio/flac": "flac",
    "audio/x-flac": "flac",
    "audio/aac": "aac",
    "audio/x-m4b": "m4b",
    "audio/m4b": "m4b",
    "video/x-m4v": "m4v",
    "video/3gpp": "3gp",
    "audio/3gpp": "3gp",
  };

  // Page language: Spanish or English, or automatic from the system language.
  const I18N = {
    es: {
      title: "Subtítulos automáticos",
      langLabel: "Idioma",
      langAria: "Idioma de la página",
      langAuto: "Automático",
      langEs: "Español",
      langEn: "English",
      themeLabel: "Tema",
      themeAria: "Tema de la página",
      themeLight: "Claro",
      themeDark: "Oscuro",
      themeAuto: "Automático",
      heroP: "Sube un audio o video en español o inglés y descarga sus subtítulos en SRT, VTT o TXT.",
      heroNote: "Funciona en tu navegador con Whisper. Tu archivo no se sube a ningún servidor.",
      footerCopy: "© 2026 Jose Molina",
      footerCredits: "Hecho por Jose Molina con ayuda de Buffy (Freebuff)",
      footerRepo: "Código en GitHub",
      footerLicense: "Licencia MIT",
      dropTitle: "Elige tu archivo",
      dropSub: "toca aquí",
      dropHint: "mp3, wav, m4a, aac, ogg, opus, flac, mp4, m4v, mov, webm o 3gp · máximo 10 minutos",
      fileInputAria: "Elegir archivo de audio o video",
      removeFile: "Quitar",
      removeFileAria: "Quitar archivo",
      audioLangLabel: "Idioma del audio",
      optAuto: "Detectar automáticamente",
      optEs: "Español",
      optEn: "English",
      qualityLabel: "Calidad",
      optBase: "Normal (voz, rápido)",
      optSmall: "Alta para canciones (descarga 240 MB)",
      targetLabel: "Subtítulos en",
      optSame: "Mismo idioma del audio",
      optTargetEs: "Español (traducir)",
      optTargetEn: "English (traducir)",
      submit: "Generar subtítulos",
      progressTitleInit: "Preparando…",
      progressDetailInit: "Preparando el archivo…",
      resultH2: "Subtítulos listos",
      dlSrt: "Descargar SRT",
      newJob: "Transcribir otro archivo",
      defaultFile: "archivo",
      defaultBase: "subtitulos",
      errFormat: "Formato no permitido. Usa mp3, wav, m4a, aac, ogg, opus, flac, mp4, m4v, mov, webm o 3gp.",
      errEmpty: "El archivo está vacío.",
      errTooBig: "El archivo es demasiado grande. El máximo es 300 MB.",
      errTooLong: "El archivo dura {time}. El máximo es 10 minutos.",
      errNoAudio: "Tu navegador no puede leer audio. Usa Chrome o Safari actualizado.",
      errDecode: "No se pudo leer el audio de este archivo en este navegador. Prueba con mp3, wav, m4a o mp4.",
      errTranscribeGeneric: "Ocurrió un error al transcribir el archivo.",
      errWorkerPrepare: "Ocurrió un error al preparar la transcripción.",
      errPrepare: "No se pudo preparar el archivo.",
      errModelDownload: "No se pudo descargar el modelo. Revisa tu conexión a internet e inténtalo de nuevo.",
      errTranscribe: "Error al transcribir.",
      statusLoadingModel: "Preparando el modelo de voz…",
      detailLoadingModel: "La primera vez se descarga el modelo ({size}). Después queda guardado en tu teléfono.",
      sizeSmall: "unos 240 MB",
      sizeBase: "unos 80 MB",
      statusLoadingTranslator: "Preparando el traductor…",
      detailLoadingTranslator: "La primera vez se descarga el traductor (unos 115 MB). Después queda guardado en tu teléfono.",
      statusDetecting: "Detectando el idioma…",
      detailDetecting: "Un momento.",
      statusTranscribing: "Transcribiendo…",
      downloadTranslator: "Descargando el traductor…",
      downloadSpeech: "Descargando el modelo de voz…",
      downloadDetail: "{pct}% (solo la primera vez)",
      translating: "Traduciendo al {lang}…",
      translatingDetail: "Frases: {done} de {total}",
      metaLanguage: "Idioma: {lang}",
      metaTranslated: "Traducido al {lang}",
      metaNotTranslated: "Sin traducir: solo se traduce entre español e inglés",
      metaDuration: "Duración: {time}",
      metaSegments: "{n} segmentos",
      metaSegmentOne: "1 segmento",
      emptySegments: "No se detectó voz en el archivo. Prueba con otro idioma o revisa que el audio tenga sonido.",
      statusPreparing: "Preparando el audio…",
      detailReading: "Leyendo el archivo.",
      lang_es: "español",
      lang_en: "inglés",
      lang_pt: "portugués",
      lang_fr: "francés",
      lang_it: "italiano",
      lang_de: "alemán",
    },
    en: {
      title: "Automatic subtitles",
      langLabel: "Language",
      langAria: "Page language",
      langAuto: "Automatic",
      langEs: "Español",
      langEn: "English",
      themeLabel: "Theme",
      themeAria: "Page theme",
      themeLight: "Light",
      themeDark: "Dark",
      themeAuto: "Automatic",
      heroP: "Upload an audio or video file in Spanish or English and download its subtitles in SRT, VTT or TXT.",
      heroNote: "Runs in your browser with Whisper. Your file is not uploaded to any server.",
      footerCopy: "© 2026 Jose Molina",
      footerCredits: "Made by Jose Molina with help from Buffy (Freebuff)",
      footerRepo: "Code on GitHub",
      footerLicense: "MIT License",
      dropTitle: "Choose your file",
      dropSub: "tap here",
      dropHint: "mp3, wav, m4a, aac, ogg, opus, flac, mp4, m4v, mov, webm or 3gp · up to 10 minutes",
      fileInputAria: "Choose an audio or video file",
      removeFile: "Remove",
      removeFileAria: "Remove file",
      audioLangLabel: "Audio language",
      optAuto: "Detect automatically",
      optEs: "Spanish",
      optEn: "English",
      qualityLabel: "Quality",
      optBase: "Normal (speech, fast)",
      optSmall: "High for songs (downloads 240 MB)",
      targetLabel: "Subtitles in",
      optSame: "Same language as the audio",
      optTargetEs: "Spanish (translate)",
      optTargetEn: "English (translate)",
      submit: "Generate subtitles",
      progressTitleInit: "Preparing…",
      progressDetailInit: "Preparing the file…",
      resultH2: "Subtitles ready",
      dlSrt: "Download SRT",
      newJob: "Transcribe another file",
      defaultFile: "file",
      defaultBase: "subtitles",
      errFormat: "Format not allowed. Use mp3, wav, m4a, aac, ogg, opus, flac, mp4, m4v, mov, webm or 3gp.",
      errEmpty: "The file is empty.",
      errTooBig: "The file is too large. The maximum is 300 MB.",
      errTooLong: "The file is {time} long. The maximum is 10 minutes.",
      errNoAudio: "Your browser cannot read audio. Use an up-to-date Chrome or Safari.",
      errDecode: "The audio in this file could not be read by this browser. Try mp3, wav, m4a or mp4.",
      errTranscribeGeneric: "An error occurred while transcribing the file.",
      errWorkerPrepare: "An error occurred while preparing the transcription.",
      errPrepare: "The file could not be prepared.",
      errModelDownload: "The model could not be downloaded. Check your internet connection and try again.",
      errTranscribe: "Error while transcribing.",
      statusLoadingModel: "Preparing the speech model…",
      detailLoadingModel: "The first time, the model is downloaded ({size}). After that it stays saved on your device.",
      sizeSmall: "about 240 MB",
      sizeBase: "about 80 MB",
      statusLoadingTranslator: "Preparing the translator…",
      detailLoadingTranslator: "The first time, the translator is downloaded (about 115 MB). After that it stays saved on your device.",
      statusDetecting: "Detecting the language…",
      detailDetecting: "One moment.",
      statusTranscribing: "Transcribing…",
      downloadTranslator: "Downloading the translator…",
      downloadSpeech: "Downloading the speech model…",
      downloadDetail: "{pct}% (first time only)",
      translating: "Translating into {lang}…",
      translatingDetail: "Sentences: {done} of {total}",
      metaLanguage: "Language: {lang}",
      metaTranslated: "Translated into {lang}",
      metaNotTranslated: "Not translated: only Spanish and English are supported",
      metaDuration: "Duration: {time}",
      metaSegments: "{n} segments",
      metaSegmentOne: "1 segment",
      emptySegments: "No speech was detected in the file. Try another language or check that the audio has sound.",
      statusPreparing: "Preparing the audio…",
      detailReading: "Reading the file.",
      lang_es: "Spanish",
      lang_en: "English",
      lang_pt: "Portuguese",
      lang_fr: "French",
      lang_it: "Italian",
      lang_de: "German",
    },
  };
  let uiLang = "es";
  function t(key, params) {
    let s = (I18N[uiLang] && I18N[uiLang][key]) || I18N.es[key] || key;
    if (params) {
      Object.keys(params).forEach((k) => {
        s = s.replace("{" + k + "}", params[k]);
      });
    }
    return s;
  }
  function systemLang() {
    const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "es"];
    const first = String(list[0] || "es").toLowerCase();
    return first.indexOf("es") === 0 ? "es" : "en";
  }

  const $ = (id) => document.getElementById(id);
  const dropzone = $("dropzone");
  const fileInput = $("fileInput");
  const fileBox = $("fileBox");
  const fileName = $("fileName");
  const fileInfo = $("fileInfo");
  const fileTypeIcon = $("fileTypeIcon");
  const removeFileBtn = $("removeFile");
  const languageSelect = $("language");
  const modelSelect = $("model");
  const targetSelect = $("targetLanguage");
  const submitBtn = $("submitBtn");
  const errorBox = $("errorBox");
  const progressCard = $("progressCard");
  const progressTitle = $("progressTitle");
  const progressFill = $("progressFill");
  const progressBarWrap = $("progressBarWrap");
  const progressDetail = $("progressDetail");
  const resultCard = $("resultCard");
  const resultMeta = $("resultMeta");
  const segmentsList = $("segmentsList");
  const dlSrt = $("dlSrt");
  const dlVtt = $("dlVtt");
  const dlTxt = $("dlTxt");
  const newJobBtn = $("newJobBtn");
  const themeSelect = $("themeSelect");
  const uiLangSelect = $("uiLangSelect");

  // Page language: a saved choice or the system language.
  let lastResultData = null;
  function savedUiLang() {
    try {
      return localStorage.getItem("uiLang") || "auto";
    } catch (_) {
      return "auto";
    }
  }
  function applyLanguage(pref) {
    uiLang = pref === "es" || pref === "en" ? pref : systemLang();
    document.documentElement.lang = uiLang;
    document.title = t("title");
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
    });
    uiLangSelect.setAttribute("aria-label", t("langAria"));
    if (uiLangSelect.value !== pref) uiLangSelect.value = pref;
    // Refresh the shown result text if there is one.
    if (lastResultData && !resultCard.classList.contains("hidden")) renderResult(lastResultData);
  }
  applyLanguage(savedUiLang());
  uiLangSelect.addEventListener("change", () => {
    const pref = uiLangSelect.value;
    try {
      localStorage.setItem("uiLang", pref);
    } catch (_) {}
    applyLanguage(pref);
  });
  if (typeof window.addEventListener === "function") {
    window.addEventListener("languagechange", () => {
      if (savedUiLang() === "auto") applyLanguage("auto");
    });
  }

  // Theme: light, dark or follow the system. The choice is saved in the browser.
  const darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function savedTheme() {
    try {
      return localStorage.getItem("theme") || "auto";
    } catch (_) {
      return "auto";
    }
  }
  function applyTheme(pref) {
    const dark = pref === "dark" || (pref === "auto" && !!(darkQuery && darkQuery.matches));
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    if (themeSelect.value !== pref) themeSelect.value = pref;
  }
  applyTheme(savedTheme());
  themeSelect.addEventListener("change", () => {
    const pref = themeSelect.value;
    try {
      localStorage.setItem("theme", pref);
    } catch (_) {}
    applyTheme(pref);
  });
  if (darkQuery) {
    const onSystemTheme = () => {
      if (savedTheme() === "auto") applyTheme("auto");
    };
    if (darkQuery.addEventListener) darkQuery.addEventListener("change", onSystemTheme);
    else if (darkQuery.addListener) darkQuery.addListener(onSystemTheme);
  }

  let selectedFile = null;
  let selectedName = null;
  let busy = false;
  let worker = null;
  let resultBaseName = "subtitles";
  let currentSegments = [];
  let currentDuration = 0;
  let audioUrl = null;

  function formatBytes(bytes) {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  function languageName(code) {
    const key = "lang_" + code;
    return (I18N[uiLang] && I18N[uiLang][key]) || I18N.es[key] || code;
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.remove("hidden");
  }

  function clearError() {
    errorBox.textContent = "";
    errorBox.classList.add("hidden");
  }

  function resetSelection() {
    selectedFile = null;
    selectedName = null;
    fileInput.value = "";
    fileBox.classList.add("hidden");
    dropzone.classList.remove("hidden");
    submitBtn.disabled = true;
    clearError();
  }

  function resetResult() {
    progressCard.classList.add("hidden");
    resultCard.classList.add("hidden");
    segmentsList.innerHTML = "";
    busy = false;
  }

  function resetAll() {
    resetResult();
    resetSelection();
  }

  function isAllowedExt(name) {
    const ext = name.split(".").pop().toLowerCase();
    return ALLOWED_EXTS.includes(ext);
  }

  // Some phones give files without an extension or with a MIME-only type.
  function nameForFile(file) {
    const name = file.name || t("defaultFile");
    const dot = name.lastIndexOf(".");
    const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
    if (ALLOWED_EXTS.includes(ext)) return name;
    const mime = (file.type || "").toLowerCase().split(";")[0].trim();
    const guessed = MIME_EXTS[mime];
    if (!guessed) return name;
    return (dot > 0 ? name.slice(0, dot) : name) + "." + guessed;
  }

  function handleFile(file) {
    if (busy) return;
    clearError();
    resultCard.classList.add("hidden");

    const uploadName = nameForFile(file);
    if (!isAllowedExt(uploadName)) {
      resetSelection();
      showError(t("errFormat"));
      return;
    }
    if (file.size === 0) {
      resetSelection();
      showError(t("errEmpty"));
      return;
    }
    if (file.size > MAX_BYTES) {
      resetSelection();
      showError(t("errTooBig"));
      return;
    }

    if (audioUrl) URL.revokeObjectURL(audioUrl);
    selectedFile = file;
    selectedName = uploadName;
    audioUrl = URL.createObjectURL(file);

    const ext = uploadName.split(".").pop().toLowerCase();
    const isVideo = ["mp4", "m4v", "mov", "webm", "3gp"].includes(ext) && (file.type.startsWith("video/") || ext !== "webm");
    fileTypeIcon.textContent = isVideo ? "▶" : "♪";
    fileName.textContent = uploadName;
    fileInfo.textContent = formatBytes(file.size);
    fileBox.classList.remove("hidden");
    dropzone.classList.add("hidden");
    submitBtn.disabled = true;

    // Read the duration in the browser to warn early when it is too long.
    const media = document.createElement(isVideo ? "video" : "audio");
    media.preload = "metadata";
    media.onloadedmetadata = function () {
      if (selectedFile !== file) return;
      const d = media.duration;
      if (isFinite(d) && d > 0) {
        fileInfo.textContent = formatBytes(file.size) + " · " + formatTime(d);
        if (d > MAX_DURATION) {
          submitBtn.disabled = true;
          showError(t("errTooLong", { time: formatTime(d) }));
          return;
        }
      }
      submitBtn.disabled = false;
    };
    media.onerror = function () {
      if (selectedFile !== file) return;
      // Decoding happens when you press the button; allow trying.
      submitBtn.disabled = false;
    };
    media.src = audioUrl;
  }

  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    if (e.dataTransfer.files && e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files.length) handleFile(fileInput.files[0]);
  });
  removeFileBtn.addEventListener("click", () => {
    if (!busy) resetSelection();
  });

  function setProgress(pct) {
    const value = Math.max(0, Math.min(100, pct));
    progressFill.style.width = value + "%";
    progressBarWrap.setAttribute("aria-valuenow", String(value));
  }

  // Decode the file and convert it to 16 kHz mono, what Whisper expects.
  async function decodeAudio(file) {
    const bytes = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error(t("errNoAudio"));
    const ctx = new AudioCtx();
    let buffer;
    try {
      buffer = await new Promise((resolve, reject) => {
        const maybe = ctx.decodeAudioData(bytes, resolve, reject);
        if (maybe && typeof maybe.then === "function") maybe.then(resolve, reject);
      });
    } catch (_) {
      if (ctx.close) ctx.close();
      throw new Error(t("errDecode"));
    }
    if (ctx.close) ctx.close();

    const duration = buffer.duration;
    const rate = 16000;
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const offline = new OfflineCtx(1, Math.max(1, Math.ceil(duration * rate)), rate);
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return { audio: rendered.getChannelData(0).slice(), duration };
  }

  function stopWorker() {
    if (worker) {
      worker.terminate();
      worker = null;
    }
  }

  function onWorkerMessage(event) {
    const msg = event.data || {};
    if (msg.type === "status") {
      if (msg.stage === "loading_model") {
        progressTitle.textContent = t("statusLoadingModel");
        const size = modelSelect.value === "small" ? t("sizeSmall") : t("sizeBase");
        progressDetail.textContent = t("detailLoadingModel", { size });
        setProgress(2);
      } else if (msg.stage === "loading_translator") {
        progressTitle.textContent = t("statusLoadingTranslator");
        progressDetail.textContent = t("detailLoadingTranslator");
        setProgress(2);
      } else if (msg.stage === "detecting") {
        progressTitle.textContent = t("statusDetecting");
        progressDetail.textContent = t("detailDetecting");
      } else if (msg.stage === "transcribing") {
        progressTitle.textContent = t("statusTranscribing");
        progressDetail.textContent = "0%";
        setProgress(5);
      }
    } else if (msg.type === "download") {
      progressTitle.textContent = msg.kind === "translation" ? t("downloadTranslator") : t("downloadSpeech");
      progressDetail.textContent = t("downloadDetail", { pct: msg.progress });
      setProgress(Math.max(2, Math.min(45, msg.progress * 0.45)));
    } else if (msg.type === "translating") {
      const total = msg.total || 1;
      const pct = Math.round(5 + Math.min(1, msg.done / total) * 94);
      progressTitle.textContent = t("translating", { lang: languageName(msg.target) });
      progressDetail.textContent = t("translatingDetail", { done: msg.done, total });
      setProgress(pct);
    } else if (msg.type === "progress") {
      const pct = currentDuration > 0 ? Math.min(1, msg.time / currentDuration) : 0;
      const shown = Math.round(5 + pct * 94);
      setProgress(shown);
      progressTitle.textContent = t("statusTranscribing");
      progressDetail.textContent = shown + "%";
    } else if (msg.type === "result") {
      busy = false;
      stopWorker();
      renderResult(msg);
    } else if (msg.type === "error") {
      busy = false;
      stopWorker();
      progressCard.classList.add("hidden");
      submitBtn.disabled = !selectedFile;
      showError(msg.code === "modelDownload" ? t("errModelDownload") : (msg.message || t("errTranscribeGeneric")));
    }
  }

  function renderResult(data) {
    lastResultData = data;
    currentSegments = data.segments || [];
    currentDuration = data.duration || 0;

    const parts = [];
    if (data.detected_language) parts.push(t("metaLanguage", { lang: languageName(data.detected_language) }));
    if (data.translation && data.translation.applied && data.target_language) {
      parts.push(t("metaTranslated", { lang: languageName(data.target_language) }));
    } else if (data.translation && data.translation.reason === "unsupported") {
      parts.push(t("metaNotTranslated"));
    }
    if (isFinite(currentDuration)) parts.push(t("metaDuration", { time: formatTime(currentDuration) }));
    parts.push(currentSegments.length === 1 ? t("metaSegmentOne") : t("metaSegments", { n: currentSegments.length }));
    resultMeta.textContent = parts.join(" · ");

    segmentsList.innerHTML = "";
    if (currentSegments.length === 0) {
      const p = document.createElement("p");
      p.className = "segment-empty";
      p.textContent = t("emptySegments");
      segmentsList.appendChild(p);
    } else {
      currentSegments.forEach((seg) => {
        const row = document.createElement("div");
        row.className = "segment";
        const time = document.createElement("span");
        time.className = "segment-time";
        time.textContent = formatTime(seg.start);
        const text = document.createElement("span");
        text.className = "segment-text";
        text.textContent = seg.text;
        row.appendChild(time);
        row.appendChild(text);
        segmentsList.appendChild(row);
      });
    }

    const defaultBase = t("defaultBase");
    const rawName = selectedName || defaultBase;
    const dot = rawName.lastIndexOf(".");
    resultBaseName = (dot > 0 ? rawName.slice(0, dot) : rawName) || defaultBase;

    progressCard.classList.add("hidden");
    resultCard.classList.remove("hidden");
    resultCard.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  submitBtn.addEventListener("click", async () => {
    if (busy || !selectedFile) return;
    clearError();
    resetResult();
    busy = true;
    submitBtn.disabled = true;
    progressCard.classList.remove("hidden");
    progressTitle.textContent = t("statusPreparing");
    progressDetail.textContent = t("detailReading");
    setProgress(1);

    try {
      const { audio, duration } = await decodeAudio(selectedFile);
      if (duration > MAX_DURATION + 0.5) {
        throw new Error(t("errTooLong", { time: formatTime(duration) }));
      }
      currentDuration = duration;
      stopWorker();
      worker = new Worker("/transcribe-worker.js", { type: "module" });
      worker.onmessage = onWorkerMessage;
      worker.onerror = (e) => {
        busy = false;
        stopWorker();
        progressCard.classList.add("hidden");
        submitBtn.disabled = !selectedFile;
        showError((e && e.message) || t("errWorkerPrepare"));
      };
      worker.postMessage(
        { type: "transcribe", audio, duration, language: languageSelect.value, model: modelSelect.value, target: targetSelect.value },
        [audio.buffer]
      );
    } catch (err) {
      busy = false;
      submitBtn.disabled = !selectedFile;
      progressCard.classList.add("hidden");
      showError(err.message || t("errPrepare"));
    }
  });

  newJobBtn.addEventListener("click", () => {
    stopWorker();
    resetAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Subtitle formats: same rules as subtitles.py.
  function pad(n, width) {
    return String(n).padStart(width, "0");
  }
  function srtTime(seconds) {
    const msTotal = Math.max(0, Math.round(seconds * 1000));
    const ms = msTotal % 1000;
    const totalS = Math.floor(msTotal / 1000);
    const s = totalS % 60;
    const totalM = Math.floor(totalS / 60);
    const m = totalM % 60;
    const h = Math.floor(totalM / 60);
    return pad(h, 2) + ":" + pad(m, 2) + ":" + pad(s, 2) + "," + pad(ms, 3);
  }
  function vttTime(seconds) {
    return srtTime(seconds).replace(",", ".");
  }
  function toSrt(segments) {
    return segments
      .map((seg, i) => (i + 1) + "\n" + srtTime(seg.start) + " --> " + srtTime(seg.end) + "\n" + seg.text + "\n")
      .join("\n");
  }
  function toVtt(segments) {
    const blocks = ["WEBVTT\n"];
    for (const seg of segments) {
      blocks.push(vttTime(seg.start) + " --> " + vttTime(seg.end) + "\n" + seg.text + "\n");
    }
    return blocks.join("\n");
  }
  function toTxt(segments) {
    return segments.map((seg) => seg.text).join("\n") + (segments.length ? "\n" : "");
  }
  const BUILDERS = { srt: toSrt, vtt: toVtt, txt: toTxt };
  const MIME = { srt: "application/x-subrip", vtt: "text/vtt", txt: "text/plain" };

  // Download the subtitle as a file. On phones, use the share sheet when the
  // browser supports it (it can save to Files); otherwise use a blob link.
  async function saveSubtitle(fmt) {
    const filename = resultBaseName + "." + fmt;
    const content = BUILDERS[fmt](currentSegments);
    const blob = new Blob([content], { type: MIME[fmt] + ";charset=utf-8" });
    const file = new File([blob], filename, { type: MIME[fmt] });
    let canShare = false;
    try {
      canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    } catch (_) {
      canShare = false;
    }
    if (canShare) {
      try {
        await navigator.share({ files: [file], title: filename });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  [
    [dlSrt, "srt"],
    [dlVtt, "vtt"],
    [dlTxt, "txt"],
  ].forEach(([anchor, fmt]) => {
    anchor.addEventListener("click", (e) => {
      e.preventDefault();
      saveSubtitle(fmt);
    });
  });
})();
