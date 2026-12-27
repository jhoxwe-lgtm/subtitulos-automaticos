(function () {
  "use strict";

  const MAX_DURATION = 600;
  const ALLOWED_EXTS = ["mp3", "wav", "m4a", "mp4", "mov", "webm"];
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
  };

  const $ = (id) => document.getElementById(id);
  const dropzone = $("dropzone");
  const fileInput = $("fileInput");
  const fileBox = $("fileBox");
  const fileName = $("fileName");
  const fileInfo = $("fileInfo");
  const fileTypeIcon = $("fileTypeIcon");
  const removeFileBtn = $("removeFile");
  const languageSelect = $("language");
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
  const browserTip = $("browserTip");
  const browserTipText = $("browserTipText");
  const openExternal = $("openExternal");
  const copyLink = $("copyLink");

  let selectedFile = null;
  let selectedName = null;
  let selectedDuration = null;
  let resultBaseName = "subtitulos";
  let previewUrl = null;
  let pollTimer = null;
  let busy = false;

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

  function capitalize(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
  }

  function languageName(code) {
    const names = { es: "español", en: "inglés", pt: "portugués", fr: "francés", it: "italiano", de: "alemán" };
    return names[code] || code;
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
    selectedDuration = null;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
    fileInput.value = "";
    fileBox.classList.add("hidden");
    dropzone.classList.remove("hidden");
    submitBtn.disabled = true;
    clearError();
  }

  function resetResult() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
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
    const name = file.name || "archivo";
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
      showError("Formato no permitido. Usa mp3, wav, m4a, mp4, mov o webm.");
      return;
    }
    if (file.size === 0) {
      resetSelection();
      showError("El archivo está vacío.");
      return;
    }
    if (file.size > 300 * 1024 * 1024) {
      resetSelection();
      showError("El archivo es demasiado grande. El máximo es 300 MB.");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    selectedFile = file;
    selectedName = uploadName;
    selectedDuration = null;
    previewUrl = URL.createObjectURL(file);

    const ext = uploadName.split(".").pop().toLowerCase();
    const isVideo = ["mp4", "mov", "webm"].includes(ext) && (file.type.startsWith("video/") || ext !== "webm" || file.type.startsWith("video/"));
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
      if (!selectedFile || selectedFile !== file) return;
      const d = media.duration;
      if (isFinite(d) && d > 0) {
        selectedDuration = d;
        fileInfo.textContent = formatBytes(file.size) + " · " + formatTime(d);
        if (d > MAX_DURATION) {
          submitBtn.disabled = true;
          showError("El archivo dura " + formatTime(d) + ". El máximo es 10 minutos.");
          return;
        }
      }
      submitBtn.disabled = false;
    };
    media.onerror = function () {
      if (!selectedFile || selectedFile !== file) return;
      // The server still checks the duration, so allow trying.
      submitBtn.disabled = false;
    };
    media.src = previewUrl;
  }

  // The browser inside some apps (like the Freebuff app) cannot open a file
  // picker or save downloads. Tell the user how to open the page elsewhere.
  function setupBrowserTip() {
    const ua = navigator.userAgent || "";
    const isAndroid = /android/i.test(ua);
    const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!isAndroid && !isIOS) return;

    const inApp = /freebuff/i.test(ua) || (isAndroid && /; wv\)/i.test(ua)) || (isIOS && !/safari/i.test(ua));
    browserTipText.textContent = inApp
      ? "Estás en el navegador de la app. Ahí no se abre el selector de archivos ni se descargan archivos. Abre esta página en Chrome o Safari."
      : "Si tocas la zona de subir y no se abre el selector, abre esta página en Chrome o Safari.";
    browserTip.classList.add(inApp ? "notice-strong" : "notice-soft");
    browserTip.classList.remove("hidden");

    const url = window.location.href;
    if (isAndroid) {
      const scheme = url.startsWith("http://") ? "http" : "https";
      const rest = url.replace(/^https?:\/\//, "");
      openExternal.textContent = "Abrir en Chrome";
      openExternal.href =
        "intent://" + rest + "#Intent;scheme=" + scheme + ";package=com.android.chrome;" +
        "S.browser_fallback_url=" + encodeURIComponent(url) + ";end";
      openExternal.classList.remove("hidden");
    } else {
      openExternal.textContent = "Abrir en Safari";
      openExternal.href = "x-safari-" + url;
      openExternal.classList.remove("hidden");
    }

    copyLink.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url);
        copyLink.textContent = "Enlace copiado";
      } catch (_) {
        window.prompt("Copia este enlace:", url);
      }
      setTimeout(() => { copyLink.textContent = "Copiar enlace"; }, 2000);
    });
  }
  setupBrowserTip();

  // The file input covers the dropzone, so clicks hit the real input directly.
  // Keyboard users can press Enter or Space while the input is focused.
  dropzone.addEventListener("keydown", (e) => {
    if (e.target === fileInput && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      fileInput.click();
    }
  });
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    if (e.dataTransfer.files && e.dataTransfer.files.length) {
      handleFile(e.dataTransfer.files[0]);
    }
  });
  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files.length) handleFile(fileInput.files[0]);
  });
  removeFileBtn.addEventListener("click", () => {
    if (!busy) resetSelection();
  });

  function uploadFile(file, language) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/jobs");
      xhr.responseType = "json";

      xhr.upload.onprogress = function (e) {
        if (e.lengthComputable) {
          const pct = Math.round((e.loaded / e.total) * 100);
          progressTitle.textContent = "Subiendo archivo…";
          setProgress(pct);
          progressDetail.textContent = pct + "%";
        }
      };
      xhr.onload = function () {
        let data = xhr.response;
        if (!data) {
          try { data = JSON.parse(xhr.responseText); } catch (_) { data = null; }
        }
        if (xhr.status >= 200 && xhr.status < 300 && data && data.id) {
          resolve(data.id);
        } else {
          const msg = (data && (data.detail || data.message)) || "No se pudo subir el archivo. Inténtalo de nuevo.";
          reject(new Error(typeof msg === "string" ? msg : "No se pudo subir el archivo."));
        }
      };
      xhr.onerror = function () {
        reject(new Error("No se pudo conectar con el servidor. Revisa tu conexión."));
      };

      const form = new FormData();
      form.append("file", file, selectedName || file.name || "archivo");
      form.append("language", language);
      xhr.send(form);
    });
  }

  function setProgress(pct) {
    const value = Math.max(0, Math.min(100, pct));
    progressFill.style.width = value + "%";
    progressBarWrap.setAttribute("aria-valuenow", String(value));
  }

  function describeProgress(job) {
    if (job.status === "queued" || job.phase === "queued") {
      progressTitle.textContent = "En cola…";
      progressDetail.textContent = "Otro archivo se está transcribiendo. Empezamos en un momento.";
      setProgress(0);
    } else if (job.phase === "loading_model") {
      progressTitle.textContent = "Preparando el modelo de voz…";
      progressDetail.textContent = "La primera vez puede tardar un poco más.";
      setProgress(5);
    } else {
      progressTitle.textContent = "Transcribiendo…";
      const p = Math.max(5, job.progress || 0);
      setProgress(p);
      progressDetail.textContent = p + "%";
    }
  }

  function renderResult(job) {
    const langLabel = job.detected_language ? languageName(job.detected_language) : "";
    const parts = [];
    if (langLabel) parts.push("Idioma detectado: " + langLabel);
    if (isFinite(job.duration)) parts.push("Duración: " + formatTime(job.duration));
    parts.push((job.segments || []).length + " segmentos");
    resultMeta.textContent = parts.join(" · ");

    segmentsList.innerHTML = "";
    if (!job.segments || job.segments.length === 0) {
      const p = document.createElement("p");
      p.className = "segment-empty";
      p.textContent = "No se detectó voz en el archivo. Prueba con otro idioma o revisa que el audio tenga sonido.";
      segmentsList.appendChild(p);
    } else {
      job.segments.forEach((seg) => {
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

    const rawName = job.filename || "subtitulos";
    const dot = rawName.lastIndexOf(".");
    resultBaseName = (dot > 0 ? rawName.slice(0, dot) : rawName) || "subtitulos";

    dlSrt.href = "/api/jobs/" + job.id + "/download/srt";
    dlVtt.href = "/api/jobs/" + job.id + "/download/vtt";
    dlTxt.href = "/api/jobs/" + job.id + "/download/txt";

    progressCard.classList.add("hidden");
    resultCard.classList.remove("hidden");
    resultCard.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function pollJob(jobId) {
    let failures = 0;
    pollTimer = setInterval(async () => {
      try {
        const res = await fetch("/api/jobs/" + jobId);
        if (res.status === 404) {
          throw new Error("El trabajo ya no existe. Inténtalo de nuevo.");
        }
        if (!res.ok) throw new Error("Error de conexión con el servidor.");
        const job = await res.json();
        failures = 0;

        if (job.status === "done") {
          clearInterval(pollTimer);
          pollTimer = null;
          busy = false;
          renderResult(job);
        } else if (job.status === "error") {
          clearInterval(pollTimer);
          pollTimer = null;
          busy = false;
          progressCard.classList.add("hidden");
          submitBtn.disabled = !selectedFile;
          showError(job.error || "Ocurrió un error al transcribir el archivo.");
        } else {
          describeProgress(job);
        }
      } catch (err) {
        failures += 1;
        if (failures >= 5) {
          clearInterval(pollTimer);
          pollTimer = null;
          busy = false;
          progressCard.classList.add("hidden");
          submitBtn.disabled = !selectedFile;
          showError(err.message || "Se perdió la conexión con el servidor.");
        }
      }
    }, 1000);
  }

  submitBtn.addEventListener("click", async () => {
    if (busy || !selectedFile) return;
    clearError();
    resetResult();
    busy = true;
    submitBtn.disabled = true;
    progressCard.classList.remove("hidden");
    progressTitle.textContent = "Subiendo archivo…";
    progressDetail.textContent = "0%";
    setProgress(0);

    try {
      const jobId = await uploadFile(selectedFile, languageSelect.value);
      progressTitle.textContent = "En cola…";
      progressDetail.textContent = "Empezando la transcripción…";
      pollJob(jobId);
    } catch (err) {
      busy = false;
      submitBtn.disabled = !selectedFile;
      progressCard.classList.add("hidden");
      showError(err.message || "No se pudo subir el archivo.");
    }
  });

  newJobBtn.addEventListener("click", () => {
    resetAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Download the subtitle as a file. On phones, use the share sheet when the
  // browser supports it (it can save to Files); otherwise use a blob link.
  async function saveSubtitle(anchor, fmt) {
    const url = anchor.href;
    const filename = resultBaseName + "." + fmt;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("download failed");
      const blob = await res.blob();
      const type = fmt === "srt" ? "application/x-subrip" : fmt === "vtt" ? "text/vtt" : "text/plain";
      const file = new File([blob], filename, { type });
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
    } catch (err) {
      window.location.href = url;
    }
  }

  [
    [dlSrt, "srt"],
    [dlVtt, "vtt"],
    [dlTxt, "txt"],
  ].forEach(([anchor, fmt]) => {
    anchor.addEventListener("click", (e) => {
      e.preventDefault();
      saveSubtitle(anchor, fmt);
    });
  });
})();
