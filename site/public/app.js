import { toSrt, toVtt, toTxt } from "./lib/subtitles.js";
import { downmixChannels } from "./lib/audio.js";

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
      heroP: "Sube un audio o video, o graba con tu micrófono, y descarga sus subtítulos en SRT, VTT o TXT.",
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
      cancel: "Cancelar",
      cancelAria: "Cancelar la transcripción",
      leaveWarning: "La transcripción está en curso. Si sales de la página, se perderá.",
      progressTitleInit: "Preparando…",
      progressDetailInit: "Preparando el archivo…",
      resultH2: "Subtítulos listos",
      dlSrt: "Descargar SRT",
      newJob: "Transcribir otro archivo",
      sourceTabsAria: "Elige cómo dar el audio",
      tabFile: "Archivo",
      tabFileDesc: "Sube un audio o video",
      tabFileMeta: "MP3, WAV, M4A, MP4, MOV, WebM y más · máx. 300 MB · hasta 10 min",
      tabRecord: "Grabar audio",
      tabRecordDesc: "Graba con tu micrófono",
      tabRecordMeta: "Hasta 10 minutos · se transcribe en tu navegador",
      recordNote: "Graba una nota de voz y transcríbela aquí mismo. El audio no se sube a ningún servidor.",
      recordStart: "Grabar",
      recordStop: "Detener",
      recordAria: "Grabar audio con el micrófono",
      recordStopAria: "Detener la grabación",
      recordStatusStarting: "Preparando el micrófono…",
      recordStatusOn: "Grabando…",
      recordConfirmText: "Grabación lista. ¿Quieres transcribirla?",
      recordConfirm: "Sí, transcribir",
      recordDiscard: "Descartar",
      recordFileBase: "grabacion",
      recordSaved: "{size} · {time}",
      recordMaxReached: "Llegaste a los 10 minutos. La grabación se detuvo.",
      errMicUnsupported: "Tu navegador no permite grabar audio. Usa Chrome, Edge o Safari actualizado.",
      errMicPermission: "No diste permiso para usar el micrófono. Actívalo en tu navegador e inténtalo de nuevo.",
      errMicNone: "No se encontró ningún micrófono. Conecta uno e inténtalo de nuevo.",
      errMicGeneric: "No se pudo usar el micrófono.",
      errRecordEmpty: "La grabación quedó vacía. Inténtalo de nuevo.",
      playerAria: "Audio grabado con subtítulos",
      playerAriaFile: "Audio con subtítulos",
      playerAriaVideo: "Video con subtítulos",
      defaultFile: "archivo",
      defaultBase: "subtitulos",
      errFormat: "Formato no permitido. Usa mp3, wav, m4a, aac, ogg, opus, flac, mp4, m4v, mov, webm o 3gp.",
      errEmpty: "El archivo está vacío.",
      errTooBig: "El archivo es demasiado grande. El máximo es 300 MB.",
      errTooLong: "El archivo dura {time}. El máximo es 10 minutos.",
      errNoAudio: "Tu navegador no puede leer audio. Usa Chrome o Safari actualizado.",
      errDecode: "No se pudo leer el audio de este archivo en este navegador. Prueba con un archivo más corto o conviértelo a MP3, WAV o MP4.",
      errTranscribeGeneric: "Ocurrió un error al transcribir el archivo.",
      errWorkerPrepare: "Ocurrió un error al preparar la transcripción.",
      errPrepare: "No se pudo preparar el archivo.",
      errModelDownload: "No se pudo descargar el modelo. Revisa tu conexión a internet e inténtalo de nuevo.",
      errOffline: "Sin conexión y el modelo no está guardado en este navegador. Conéctate a internet una vez para descargarlo (o instala los modelos locales). Después podrás usarlo sin conexión en el mismo puerto.",
      errLocalModel: "Falta un archivo del modelo local. Ejecuta python site/scripts/fetch_models.py y recarga la página.",
      offlineNotice: "Sin conexión: se usará la copia guardada del modelo si existe en este navegador. Si no existe, la primera descarga necesita internet.",
      modelSaved: "Modelo guardado en este navegador: puedes usarlo sin conexión.",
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
      heroP: "Upload an audio or video file, or record with your microphone, and download its subtitles in SRT, VTT or TXT.",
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
      cancel: "Cancel",
      cancelAria: "Cancel transcription",
      leaveWarning: "Transcription is in progress. If you leave the page, it will be lost.",
      progressTitleInit: "Preparing…",
      progressDetailInit: "Preparing the file…",
      resultH2: "Subtitles ready",
      dlSrt: "Download SRT",
      newJob: "Transcribe another file",
      sourceTabsAria: "Choose how to add the audio",
      tabFile: "File",
      tabFileDesc: "Upload an audio or video",
      tabFileMeta: "MP3, WAV, M4A, MP4, MOV, WebM and more · max. 300 MB · up to 10 min",
      tabRecord: "Record audio",
      tabRecordDesc: "Record with your microphone",
      tabRecordMeta: "Up to 10 minutes · transcribed in your browser",
      recordNote: "Record a voice note and transcribe it right here. The audio is not uploaded to any server.",
      recordStart: "Record",
      recordStop: "Stop",
      recordAria: "Record audio with the microphone",
      recordStopAria: "Stop recording",
      recordStatusStarting: "Getting the microphone ready…",
      recordStatusOn: "Recording…",
      recordConfirmText: "Recording ready. Do you want to transcribe it?",
      recordConfirm: "Yes, transcribe",
      recordDiscard: "Discard",
      recordFileBase: "recording",
      recordSaved: "{size} · {time}",
      recordMaxReached: "You reached the 10-minute limit. The recording stopped.",
      errMicUnsupported: "Your browser cannot record audio. Use an up-to-date Chrome, Edge or Safari.",
      errMicPermission: "You did not allow microphone access. Allow it in your browser and try again.",
      errMicNone: "No microphone was found. Connect one and try again.",
      errMicGeneric: "The microphone could not be used.",
      errRecordEmpty: "The recording is empty. Try again.",
      playerAria: "Recorded audio with subtitles",
      playerAriaFile: "Audio with subtitles",
      playerAriaVideo: "Video with subtitles",
      defaultFile: "file",
      defaultBase: "subtitles",
      errFormat: "Format not allowed. Use mp3, wav, m4a, aac, ogg, opus, flac, mp4, m4v, mov, webm or 3gp.",
      errEmpty: "The file is empty.",
      errTooBig: "The file is too large. The maximum is 300 MB.",
      errTooLong: "The file is {time} long. The maximum is 10 minutes.",
      errNoAudio: "Your browser cannot read audio. Use an up-to-date Chrome or Safari.",
      errDecode: "The audio in this file could not be read by this browser. Try a shorter file or convert it to MP3, WAV or MP4.",
      errTranscribeGeneric: "An error occurred while transcribing the file.",
      errWorkerPrepare: "An error occurred while preparing the transcription.",
      errPrepare: "The file could not be prepared.",
      errModelDownload: "The model could not be downloaded. Check your internet connection and try again.",
      errOffline: "No connection and the model is not saved in this browser. Connect to the internet once to download it (or install the local models). After that you can use it offline on the same port.",
      errLocalModel: "A local model file is missing. Run python site/scripts/fetch_models.py and reload the page.",
      offlineNotice: "No connection: the app will use the saved copy of the model if it exists in this browser. If it does not exist, the first download needs internet.",
      modelSaved: "Model saved in this browser: you can use it offline.",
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
  const offlineNotice = $("offlineNotice");
  const cacheHint = $("cacheHint");
  const progressCard = $("progressCard");
  const progressTitle = $("progressTitle");
  const progressFill = $("progressFill");
  const progressBarWrap = $("progressBarWrap");
  const progressDetail = $("progressDetail");
  const cancelBtn = $("cancelBtn");
  const resultCard = $("resultCard");
  const resultMeta = $("resultMeta");
  const segmentsList = $("segmentsList");
  const dlSrt = $("dlSrt");
  const dlVtt = $("dlVtt");
  const dlTxt = $("dlTxt");
  const newJobBtn = $("newJobBtn");
  const themeSelect = $("themeSelect");
  const uiLangSelect = $("uiLangSelect");
  const tabFile = $("tabFile");
  const tabRecord = $("tabRecord");
  const filePanel = $("filePanel");
  const recordPanel = $("recordPanel");
  const recordBtn = $("recordBtn");
  const recordBtnLabel = $("recordBtnLabel");
  const recordStopBtn = $("recordStopBtn");
  const recordTimer = $("recordTimer");
  const recordStatus = $("recordStatus");
  const recordError = $("recordError");
  const recordingBox = $("recordingBox");
  const recordingName = $("recordingName");
  const recordingInfo = $("recordingInfo");
  const recordingAudio = $("recordingAudio");
  const confirmRecordBtn = $("confirmRecordBtn");
  const discardRecordBtn = $("discardRecordBtn");
  const playerBox = $("playerBox");
  const resultAudio = $("resultAudio");
  const playerCaption = $("playerCaption");
  const captionWrap = $("captionWrap");
  const videoWrap = $("videoWrap");
  const resultVideo = $("resultVideo");
  const videoCaption = $("videoCaption");
  let videoTrack = null;

  // Recorder state.
  let recBlob = null;
  let recUrl = null;
  let recName = null;
  let recDuration = 0;
  let isRecording = false;
  let recordMaxReached = false;
  let mediaStream = null;
  let mediaRecorder = null;
  let recChunks = [];
  let recStartTime = 0;
  let recTimerId = null;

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
    if (recBlob) {
      recordingInfo.textContent = t("recordSaved", { size: formatBytes(recBlob.size), time: formatTime(recDuration) });
      if (recordMaxReached) recordStatus.textContent = t("recordMaxReached");
    }
    if (isRecording) recordStatus.textContent = t("recordStatusOn");
    resultAudio.setAttribute("aria-label", t(playerAriaKey()));
    resultVideo.setAttribute("aria-label", t("playerAriaVideo"));
  }
  function playerAriaKey() {
    return resultAudio.getAttribute("data-source") === "record" ? "playerAria" : "playerAriaFile";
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

  // Remember the last transcription options. Files and results are never saved.
  [
    ["audioLanguage", languageSelect],
    ["quality", modelSelect],
    ["targetLanguage", targetSelect],
  ].forEach(([key, select]) => {
    try {
      const value = localStorage.getItem(key);
      if (value && Array.prototype.some.call(select.options, (o) => o.value === value)) select.value = value;
    } catch (_) {}
    select.addEventListener("change", () => {
      try {
        localStorage.setItem(key, select.value);
      } catch (_) {}
    });
  });

  let selectedFile = null;
  let selectedName = null;
  let selectedIsVideo = false;
  let activeMedia = resultAudio;
  let busy = false;
  let runToken = 0;
  let worker = null;
  let resultBaseName = "subtitles";
  let currentSegments = [];
  let currentDuration = 0;
  let audioUrl = null;
  let isRecordingSource = false;
  let currentSourceName = null;
  let segmentRows = [];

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
    selectedIsVideo = false;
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
    segmentRows = [];
    playerCaption.textContent = "";
    videoCaption.textContent = "";
    videoCaption.classList.add("is-empty");
    playerBox.classList.add("hidden");
    videoWrap.classList.add("hidden");
    captionWrap.classList.remove("hidden");
    resultAudio.pause();
    resultAudio.removeAttribute("src");
    resultAudio.classList.remove("hidden");
    resultVideo.pause();
    resultVideo.removeAttribute("src");
    clearVideoCues();
    activeMedia = resultAudio;
    lastResultData = null;
    busy = false;
  }

  function resetAll() {
    resetResult();
    resetSelection();
    isRecordingSource = false;
    clearRecording();
    setSourceMode("file");
  }

  // The card has two tabs: upload a file or record with the microphone.
  function setSourceMode(mode) {
    if (isRecording) stopRecording();
    const isRec = mode === "record";
    tabFile.classList.toggle("is-active", !isRec);
    tabRecord.classList.toggle("is-active", isRec);
    tabFile.setAttribute("aria-selected", String(!isRec));
    tabRecord.setAttribute("aria-selected", String(isRec));
    tabFile.tabIndex = isRec ? -1 : 0;
    tabRecord.tabIndex = isRec ? 0 : -1;
    filePanel.classList.toggle("hidden", isRec);
    recordPanel.classList.toggle("hidden", !isRec);
    submitBtn.classList.toggle("hidden", isRec);
    clearError();
    clearRecordError();
  }
  tabFile.addEventListener("click", () => setSourceMode("file"));
  tabRecord.addEventListener("click", () => setSourceMode("record"));
  function onTabKeydown(e) {
    const modes = { ArrowLeft: "file", ArrowRight: "record", Home: "file", End: "record" };
    const mode = modes[e.key];
    if (!mode) return;
    e.preventDefault();
    setSourceMode(mode);
    (mode === "file" ? tabFile : tabRecord).focus();
  }
  tabFile.addEventListener("keydown", onTabKeydown);
  tabRecord.addEventListener("keydown", onTabKeydown);
  // Always start on the file option.
  setSourceMode("file");

  function isAllowedExt(name) {
    const ext = name.split(".").pop().toLowerCase();
    return ALLOWED_EXTS.includes(ext);
  }

  function isVideoFile(name, type) {
    const ext = (String(name || "").split(".").pop() || "").toLowerCase();
    if (!["mp4", "m4v", "mov", "webm", "3gp"].includes(ext)) return false;
    if (String(type || "").toLowerCase().indexOf("video/") === 0) return true;
    return ext !== "webm";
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
    if (recBlob || !recordingBox.classList.contains("hidden")) clearRecording();
    isRecordingSource = false;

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

    const isVideo = isVideoFile(uploadName, file.type);
    selectedIsVideo = isVideo;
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
  // Ask the browser to decode directly at 16 kHz when it can: then there is no
  // 48 kHz copy in memory and no OfflineAudioContext render. Older browsers
  // keep the old path (default rate + offline render).
  async function decodeAudio(file) {
    let bytes = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error(t("errNoAudio"));
    const rate = 16000;
    let ctx;
    try {
      ctx = new AudioCtx({ sampleRate: rate });
    } catch (_) {
      ctx = new AudioCtx();
    }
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
    bytes = null;

    const duration = buffer.duration;
    if (buffer.sampleRate === rate) {
      const channels = [];
      for (let i = 0; i < buffer.numberOfChannels; i++) channels.push(buffer.getChannelData(i));
      const audio = downmixChannels(channels);
      channels.length = 0;
      buffer = null;
      return { audio, duration };
    }

    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const offline = new OfflineCtx(1, Math.max(1, Math.ceil(duration * rate)), rate);
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    buffer = null;
    return { audio: rendered.getChannelData(0).slice(), duration };
  }

  function stopWorker() {
    if (worker) {
      worker.terminate();
      worker = null;
    }
  }

  function cancelTranscription() {
    if (!busy) return;
    runToken++;
    busy = false;
    stopWorker();
    progressCard.classList.add("hidden");
    submitBtn.disabled = !selectedFile;
    recordBtn.disabled = false;
    if (recBlob) confirmRecordBtn.disabled = false;
  }
  cancelBtn.addEventListener("click", cancelTranscription);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && busy) cancelTranscription();
  });
  window.addEventListener("beforeunload", (e) => {
    if (!busy) return;
    e.preventDefault();
    e.returnValue = t("leaveWarning");
    return e.returnValue;
  });

  // Show the offline notice only when the browser reports no connection.
  function updateOfflineNotice() {
    offlineNotice.classList.toggle("hidden", navigator.onLine !== false);
  }
  window.addEventListener("online", updateOfflineNotice);
  window.addEventListener("offline", updateOfflineNotice);
  updateOfflineNotice();

  // Show a hint when the chosen model is already in the browser cache.
  // Transformers.js keeps the files in the cache named "transformers-cache".
  const MODEL_IDS = { base: "onnx-community/whisper-base", small: "onnx-community/whisper-small" };
  async function isModelCached(key) {
    const id = MODEL_IDS[key];
    if (!id || typeof caches === "undefined") return false;
    try {
      const cache = await caches.open("transformers-cache");
      const local = new URL("/models/" + id + "/config.json", location.href).href;
      const remote = "https://huggingface.co/" + id + "/resolve/main/config.json";
      return !!(await cache.match(local)) || !!(await cache.match(remote));
    } catch (_) {
      return false;
    }
  }
  let cacheCheckToken = 0;
  async function refreshCacheHint() {
    const token = ++cacheCheckToken;
    const cached = await isModelCached(modelSelect.value);
    if (token !== cacheCheckToken) return;
    cacheHint.classList.toggle("hidden", !cached);
  }
  modelSelect.addEventListener("change", refreshCacheHint);
  refreshCacheHint();

  const ERROR_KEYS = { modelDownload: "errModelDownload", offline: "errOffline", localModel: "errLocalModel", transcribe: "errTranscribe", transcribeFailed: "errTranscribe" };
  function errorText(msg) {
    if (msg.code && ERROR_KEYS[msg.code]) return t(ERROR_KEYS[msg.code]);
    return msg.message || t("errTranscribeGeneric");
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
      recordBtn.disabled = false;
      submitBtn.disabled = !selectedFile;
      renderResult(msg);
      refreshCacheHint();
    } else if (msg.type === "error") {
      busy = false;
      stopWorker();
      recordBtn.disabled = false;
      if (recBlob) confirmRecordBtn.disabled = false;
      progressCard.classList.add("hidden");
      submitBtn.disabled = !selectedFile;
      showError(errorText(msg));
      refreshCacheHint();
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

    const playerUrl = isRecordingSource ? recUrl : audioUrl;
    const showPlayer = !!playerUrl;
    const showVideo = showPlayer && !isRecordingSource && selectedIsVideo;
    segmentsList.innerHTML = "";
    segmentRows = [];
    if (currentSegments.length === 0) {
      const p = document.createElement("p");
      p.className = "segment-empty";
      p.textContent = t("emptySegments");
      segmentsList.appendChild(p);
    } else {
      currentSegments.forEach((seg) => {
        const row = document.createElement(showPlayer ? "button" : "div");
        row.className = "segment" + (showPlayer ? " clickable" : "");
        if (showPlayer) row.type = "button";
        const time = document.createElement("span");
        time.className = "segment-time";
        time.textContent = formatTime(seg.start);
        const text = document.createElement("span");
        text.className = "segment-text";
        text.textContent = seg.text;
        row.appendChild(time);
        row.appendChild(text);
        if (showPlayer) {
          row.addEventListener("click", () => {
            activeMedia.currentTime = Math.max(0, seg.start);
            const p = activeMedia.play();
            if (p && typeof p.catch === "function") p.catch(() => {});
            syncPlayer();
          });
        }
        segmentRows.push(row);
        segmentsList.appendChild(row);
      });
    }

    playerBox.classList.toggle("hidden", !showPlayer);
    if (showVideo) {
      activeMedia = resultVideo;
      resultAudio.pause();
      resultAudio.classList.add("hidden");
      captionWrap.classList.add("hidden");
      videoWrap.classList.remove("hidden");
      resultAudio.setAttribute("data-source", "file");
      if (resultVideo.getAttribute("src") !== playerUrl) resultVideo.src = playerUrl;
      resultVideo.setAttribute("aria-label", t("playerAriaVideo"));
      fillVideoCues();
      syncPlayer();
    } else if (showPlayer) {
      activeMedia = resultAudio;
      resultVideo.pause();
      videoWrap.classList.add("hidden");
      captionWrap.classList.remove("hidden");
      resultAudio.classList.remove("hidden");
      resultAudio.setAttribute("data-source", isRecordingSource ? "record" : "file");
      if (resultAudio.getAttribute("src") !== playerUrl) resultAudio.src = playerUrl;
      resultAudio.setAttribute("aria-label", t(playerAriaKey()));
      syncPlayer();
    } else {
      playerCaption.textContent = "";
      playerCaption.classList.remove("is-empty");
      videoCaption.textContent = "";
      videoCaption.classList.add("is-empty");
    }

    const defaultBase = t("defaultBase");
    const rawName = currentSourceName || selectedName || defaultBase;
    const dot = rawName.lastIndexOf(".");
    resultBaseName = (dot > 0 ? rawName.slice(0, dot) : rawName) || defaultBase;

    progressCard.classList.add("hidden");
    resultCard.classList.remove("hidden");
    resultCard.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Show the subtitle of the line that is playing right now.
  function syncPlayer() {
    const now = activeMedia.currentTime || 0;
    let active = -1;
    for (let i = 0; i < currentSegments.length; i++) {
      const seg = currentSegments[i];
      if (now >= seg.start && now < seg.end) {
        active = i;
        break;
      }
    }
    for (let i = 0; i < segmentRows.length; i++) {
      segmentRows[i].classList.toggle("active", i === active);
    }
    const line = active >= 0 ? currentSegments[active].text : "";
    playerCaption.textContent = line;
    playerCaption.classList.toggle("is-empty", active < 0);
    videoCaption.textContent = line;
    videoCaption.classList.toggle("is-empty", active < 0);
  }

  // Native text track for video fullscreen: the overlay caption sits outside the
  // video element, so the browser hides it in native fullscreen. This track shows
  // the same line inside the video only while the video is in fullscreen.
  function videoTextTrack() {
    if (!videoTrack) {
      try {
        videoTrack = resultVideo.addTextTrack("subtitles", "Subtítulos", "es");
        videoTrack.mode = "hidden";
      } catch (_) {
        videoTrack = null;
      }
    }
    return videoTrack;
  }
  function clearVideoCues() {
    if (videoTrack && videoTrack.cues) {
      while (videoTrack.cues.length) videoTrack.removeCue(videoTrack.cues[0]);
    }
  }
  function isVideoFullscreen() {
    return document.fullscreenElement === resultVideo ||
      document.webkitFullscreenElement === resultVideo ||
      !!resultVideo.webkitDisplayingFullscreen;
  }
  function updateVideoCaptionMode() {
    if (!videoTrack) return;
    videoTrack.mode = isVideoFullscreen() ? "showing" : "hidden";
  }
  function fillVideoCues() {
    const track = videoTextTrack();
    if (!track) return;
    clearVideoCues();
    const Cue = window.VTTCue || window.TextTrackCue;
    if (Cue) {
      currentSegments.forEach((seg) => {
        const safe = String(seg.text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        try {
          track.addCue(new Cue(seg.start, seg.end, safe));
        } catch (_) {}
      });
    }
    updateVideoCaptionMode();
  }

  async function startTranscription(file, name) {
    if (busy || !file) return;
    clearError();
    resetResult();
    busy = true;
    const run = ++runToken;
    currentSourceName = name || null;
    submitBtn.disabled = true;
    recordBtn.disabled = true;
    confirmRecordBtn.disabled = true;
    progressCard.classList.remove("hidden");
    progressTitle.textContent = t("statusPreparing");
    progressDetail.textContent = t("detailReading");
    setProgress(1);

    try {
      const { audio, duration } = await decodeAudio(file);
      if (run !== runToken) return;
      if (duration > MAX_DURATION + 0.5) {
        throw new Error(t("errTooLong", { time: formatTime(duration) }));
      }
      currentDuration = duration;
      stopWorker();
      worker = new Worker("/transcribe-worker.js", { type: "module" });
      worker.onmessage = (e) => {
        if (run !== runToken) return;
        onWorkerMessage(e);
      };
      worker.onerror = (e) => {
        if (run !== runToken) return;
        busy = false;
        stopWorker();
        progressCard.classList.add("hidden");
        submitBtn.disabled = !selectedFile;
        recordBtn.disabled = false;
        if (recBlob) confirmRecordBtn.disabled = false;
        showError((e && e.message) || t("errWorkerPrepare"));
      };
      worker.postMessage(
        { type: "transcribe", audio, duration, language: languageSelect.value, model: modelSelect.value, target: targetSelect.value },
        [audio.buffer]
      );
    } catch (err) {
      if (run !== runToken) return;
      busy = false;
      submitBtn.disabled = !selectedFile;
      recordBtn.disabled = false;
      if (recBlob) confirmRecordBtn.disabled = false;
      progressCard.classList.add("hidden");
      showError(err.message || t("errPrepare"));
    }
  }

  submitBtn.addEventListener("click", () => {
    if (!selectedFile) return;
    startTranscription(selectedFile, selectedName);
  });

  // Microphone recorder.
  function showRecordError(message) {
    recordError.textContent = message;
    recordError.classList.remove("hidden");
  }

  function clearRecordError() {
    recordError.textContent = "";
    recordError.classList.add("hidden");
  }

  function stopMicTracks() {
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
      mediaStream = null;
    }
  }

  function recordingExtension(type) {
    const value = (type || "").toLowerCase();
    if (value.indexOf("mp4") !== -1) return "m4a";
    if (value.indexOf("ogg") !== -1) return "ogg";
    return "webm";
  }

  function clearRecording() {
    isRecording = false;
    if (recTimerId) {
      clearInterval(recTimerId);
      recTimerId = null;
    }
    stopMicTracks();
    mediaRecorder = null;
    recChunks = [];
    if (recUrl) {
      URL.revokeObjectURL(recUrl);
      recUrl = null;
    }
    recBlob = null;
    recName = null;
    recDuration = 0;
    recordMaxReached = false;
    recordingBox.classList.add("hidden");
    recordTimer.classList.add("hidden");
    recordTimer.textContent = "0:00";
    recordStatus.classList.add("hidden");
    recordStatus.classList.remove("is-live");
    recordStatus.textContent = "";
    recordBtn.classList.remove("hidden");
    recordBtn.disabled = false;
    recordStopBtn.classList.add("hidden");
    recordBtnLabel.textContent = t("recordStart");
    recordingAudio.removeAttribute("src");
    clearRecordError();
  }

  function finishRecording() {
    const seconds = Math.max(0, Math.min(MAX_DURATION, (Date.now() - recStartTime) / 1000));
    recDuration = seconds;
    if (recTimerId) {
      clearInterval(recTimerId);
      recTimerId = null;
    }
    stopMicTracks();
    recordBtn.classList.remove("hidden");
    recordBtn.disabled = false;
    recordStopBtn.classList.add("hidden");
    recordStatus.classList.remove("is-live");
    recordTimer.classList.add("hidden");
    const type = (mediaRecorder && mediaRecorder.mimeType) || "audio/webm";
    const blob = new Blob(recChunks, { type });
    recChunks = [];
    mediaRecorder = null;
    if (!blob.size || recDuration < 0.3) {
      recordStatus.classList.add("hidden");
      showRecordError(t("errRecordEmpty"));
      return;
    }
    if (recordMaxReached) {
      recordStatus.textContent = t("recordMaxReached");
      recordStatus.classList.remove("hidden");
    } else {
      recordStatus.classList.add("hidden");
    }
    const d = new Date();
    const pad2 = (n) => String(n).padStart(2, "0");
    const stamp = "" + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + "-" + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
    recName = t("recordFileBase") + "-" + stamp + "." + recordingExtension(type);
    recBlob = blob;
    if (recUrl) URL.revokeObjectURL(recUrl);
    recUrl = URL.createObjectURL(blob);
    recordingName.textContent = recName;
    recordingInfo.textContent = t("recordSaved", { size: formatBytes(blob.size), time: formatTime(recDuration) });
    recordingAudio.src = recUrl;
    recordingBox.classList.remove("hidden");
    confirmRecordBtn.disabled = false;
  }

  function stopRecording() {
    if (!isRecording) return;
    isRecording = false;
    if (recTimerId) {
      clearInterval(recTimerId);
      recTimerId = null;
    }
    try {
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
        return;
      }
    } catch (_) {}
    finishRecording();
  }

  async function startRecording() {
    if (isRecording || busy) return;
    clearRecordError();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof window.MediaRecorder === "undefined") {
      showRecordError(t("errMicUnsupported"));
      return;
    }
    resetResult();
    isRecordingSource = false;
    if (recBlob || !recordingBox.classList.contains("hidden")) clearRecording();
    recordBtn.disabled = true;
    recordStopBtn.classList.add("hidden");
    recordStatus.textContent = t("recordStatusStarting");
    recordStatus.classList.remove("is-live");
    recordStatus.classList.remove("hidden");
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      recordBtn.disabled = false;
      recordStatus.classList.add("hidden");
      const name = err && err.name;
      if (name === "NotAllowedError" || name === "SecurityError") showRecordError(t("errMicPermission"));
      else if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") showRecordError(t("errMicNone"));
      else showRecordError(t("errMicGeneric"));
      return;
    }
    mediaStream = stream;
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
    let mime = "";
    for (const m of candidates) {
      if (window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported(m)) {
        mime = m;
        break;
      }
    }
    try {
      mediaRecorder = mime ? new window.MediaRecorder(stream, { mimeType: mime }) : new window.MediaRecorder(stream);
    } catch (_) {
      stopMicTracks();
      recordBtn.disabled = false;
      recordStatus.classList.add("hidden");
      showRecordError(t("errMicGeneric"));
      return;
    }
    recChunks = [];
    recordMaxReached = false;
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size) recChunks.push(e.data);
    };
    mediaRecorder.onerror = () => {
      if (isRecording) stopRecording();
      showRecordError(t("errMicGeneric"));
    };
    mediaRecorder.onstop = finishRecording;
    try {
      mediaRecorder.start(250);
    } catch (_) {
      stopMicTracks();
      mediaRecorder = null;
      recordBtn.disabled = false;
      recordStatus.classList.add("hidden");
      showRecordError(t("errMicGeneric"));
      return;
    }
    isRecording = true;
    recStartTime = Date.now();
    recordBtnLabel.textContent = t("recordStop");
    recordBtn.classList.add("hidden");
    recordStopBtn.classList.remove("hidden");
    recordTimer.textContent = "0:00";
    recordTimer.classList.remove("hidden");
    recordStatus.textContent = t("recordStatusOn");
    recordStatus.classList.add("is-live");
    recordStatus.classList.remove("hidden");
    recTimerId = setInterval(() => {
      const seconds = (Date.now() - recStartTime) / 1000;
      recordTimer.textContent = formatTime(seconds);
      if (seconds >= MAX_DURATION) {
        recordMaxReached = true;
        stopRecording();
      }
    }, 200);
  }

  recordBtn.addEventListener("click", () => {
    if (!isRecording) startRecording();
  });
  recordStopBtn.addEventListener("click", () => stopRecording());
  confirmRecordBtn.addEventListener("click", () => {
    if (busy || !recBlob) return;
    clearRecordError();
    resetSelection();
    recordingBox.classList.add("hidden");
    isRecordingSource = true;
    const file = new File([recBlob], recName || (t("recordFileBase") + ".webm"), { type: recBlob.type || "audio/webm" });
    startTranscription(file, recName);
  });
  discardRecordBtn.addEventListener("click", () => {
    if (busy || isRecording) return;
    clearRecording();
    isRecordingSource = false;
  });
  resultAudio.addEventListener("timeupdate", syncPlayer);
  resultAudio.addEventListener("seeked", syncPlayer);
  resultVideo.addEventListener("timeupdate", syncPlayer);
  resultVideo.addEventListener("seeked", syncPlayer);
  document.addEventListener("fullscreenchange", updateVideoCaptionMode);
  document.addEventListener("webkitfullscreenchange", updateVideoCaptionMode);
  resultVideo.addEventListener("webkitbeginfullscreen", updateVideoCaptionMode);
  resultVideo.addEventListener("webkitendfullscreen", updateVideoCaptionMode);

  newJobBtn.addEventListener("click", () => {
    stopWorker();
    resetAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Formats come from lib/subtitles.js (shared with the worker and the tests).
  const BUILDERS = { srt: toSrt, vtt: toVtt, txt: toTxt };
  const MIME = { srt: "application/x-subrip", vtt: "text/vtt", txt: "text/plain" };

  // Download the subtitle as a file. On phones, use the share sheet when the
  // browser supports it (it can save to Files); otherwise use a blob link.
  async function saveSubtitle(fmt) {
    const filename = resultBaseName + "." + fmt;
    const content = BUILDERS[fmt](currentSegments);
    const blob = new Blob([content], { type: MIME[fmt] + ";charset=utf-8" });
    const file = new File([blob], filename, { type: MIME[fmt] });
    // Only phones and tablets get the share sheet; desktop always downloads.
    const isTouchDevice = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
    let canShare = false;
    if (isTouchDevice) {
      try {
        canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      } catch (_) {
        canShare = false;
      }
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
