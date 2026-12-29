const HISTORY_KEY = "framegrab.history.v2";
const LEGACY_HISTORY_KEY = "framegrab.recent.v1";
const PREFS_KEY = "framegrab.prefs.v1";
const MAX_HISTORY = 50;
const MAX_BATCH = 20;
const BATCH_CONCURRENCY = 2;

const DEFAULT_PREFS = {
  theme: "system",
  container: "mp4",
  audioQuality: "mp3-192",
  autoFetchOnPaste: true,
};

const PLATFORM_PATTERNS = [
  { key: "youtube", re: /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i },
  { key: "x", re: /(^|\.)(x\.com|twitter\.com|t\.co|vxtwitter\.com|fxtwitter\.com)$/i },
  { key: "instagram", re: /(^|\.)(instagram\.com|instagr\.am)$/i },
  { key: "tiktok", re: /(^|\.)(tiktok\.com|vm\.tiktok\.com)$/i },
  { key: "reddit", re: /(^|\.)(reddit\.com|redd\.it)$/i },
  { key: "vimeo", re: /(^|\.)(vimeo\.com)$/i },
  { key: "twitch", re: /(^|\.)(twitch\.tv)$/i },
  { key: "facebook", re: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/i },
];

const ICONS = {
  download: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5v9.5"/><path d="M6.5 9.75 10 13.25l3.5-3.5"/><path d="M4 16h12"/></svg>`,
  audio: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"/><path d="M17 13a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"/><path d="M9 14.5V5l8-1.5V13"/></svg>`,
  check: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 10.5 3.5 3.5 7.5-8"/></svg>`,
  alert: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M10 6.5v4"/><circle cx="10" cy="13.5" r="0.6" fill="currentColor" stroke="none"/></svg>`,
  offline: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l8 8M14 6l-8 8"/></svg>`,
};

const els = {
  brandHome: document.getElementById("brandHome"),
  tabs: Array.from(document.querySelectorAll(".mode-tab")),
  tabSingle: document.getElementById("tabSingle"),
  tabBatch: document.getElementById("tabBatch"),
  tabHistory: document.getElementById("tabHistory"),
  historyCount: document.getElementById("historyCount"),
  panels: {
    single: document.getElementById("panelSingle"),
    batch: document.getElementById("panelBatch"),
    history: document.getElementById("panelHistory"),
  },
  engineStatus: document.getElementById("engineStatus"),
  engineStatusIcon: document.getElementById("engineStatusIcon"),
  engineStatusText: document.getElementById("engineStatusText"),
  openSettingsBtn: document.getElementById("openSettingsBtn"),
  closeSettingsBtn: document.getElementById("closeSettingsBtn"),
  settingsDialog: document.getElementById("settingsDialog"),
  themeButtons: Array.from(document.querySelectorAll("[data-theme-choice]")),
  prefContainerSelect: document.getElementById("prefContainerSelect"),
  prefAudioSelect: document.getElementById("prefAudioSelect"),
  prefAutoFetch: document.getElementById("prefAutoFetch"),
  diagYtdlp: document.getElementById("diagYtdlp"),
  diagFfmpeg: document.getElementById("diagFfmpeg"),
  diagNode: document.getElementById("diagNode"),
  diagCookies: document.getElementById("diagCookies"),
  updateCmdText: document.getElementById("updateCmdText"),
  copyUpdateCmdBtn: document.getElementById("copyUpdateCmdBtn"),
  // Single
  fetchForm: document.getElementById("fetchForm"),
  inputShell: document.getElementById("inputShell"),
  platformIndicator: document.getElementById("platformIndicator"),
  urlInput: document.getElementById("urlInput"),
  clearBtn: document.getElementById("clearBtn"),
  pasteBtn: document.getElementById("pasteBtn"),
  fetchBtn: document.getElementById("fetchBtn"),
  formMessage: document.getElementById("formMessage"),
  platformChips: Array.from(document.querySelectorAll(".platform-chip")),
  loadingSkeleton: document.getElementById("loadingSkeleton"),
  resultDeck: document.getElementById("resultDeck"),
  thumbFrame: document.getElementById("thumbFrame"),
  videoThumb: document.getElementById("videoThumb"),
  thumbFallback: document.getElementById("thumbFallback"),
  durationBadge: document.getElementById("durationBadge"),
  sourcePlatform: document.getElementById("sourcePlatform"),
  orientationTag: document.getElementById("orientationTag"),
  thumbDownloadLink: document.getElementById("thumbDownloadLink"),
  refreshInfoBtn: document.getElementById("refreshInfoBtn"),
  videoTitle: document.getElementById("videoTitle"),
  videoCreator: document.getElementById("videoCreator"),
  videoFacts: document.getElementById("videoFacts"),
  trimDetails: document.getElementById("trimDetails"),
  trimStateLabel: document.getElementById("trimStateLabel"),
  clipStartInput: document.getElementById("clipStartInput"),
  clipEndInput: document.getElementById("clipEndInput"),
  trimQualitySelect: document.getElementById("trimQualitySelect"),
  resetTrimBtn: document.getElementById("resetTrimBtn"),
  downloadClipBtn: document.getElementById("downloadClipBtn"),
  trimError: document.getElementById("trimError"),
  subtitlesDetails: document.getElementById("subtitlesDetails"),
  subStateLabel: document.getElementById("subStateLabel"),
  subLangSelect: document.getElementById("subLangSelect"),
  downloadSubBtn: document.getElementById("downloadSubBtn"),
  embedSubsCheckbox: document.getElementById("embedSubsCheckbox"),
  containerButtons: Array.from(document.querySelectorAll("[data-container]")),
  qualityList: document.getElementById("qualityList"),
  progressPanel: document.getElementById("progressPanel"),
  progressTitle: document.getElementById("progressTitle"),
  progressStats: document.getElementById("progressStats"),
  progressFill: document.getElementById("progressFill"),
  progressActions: document.getElementById("progressActions"),
  saveAgainLink: document.getElementById("saveAgainLink"),
  copyFilenameBtn: document.getElementById("copyFilenameBtn"),
  cancelBtn: document.getElementById("cancelBtn"),
  miniHistorySection: document.getElementById("miniHistorySection"),
  miniHistoryList: document.getElementById("miniHistoryList"),
  viewAllHistoryBtn: document.getElementById("viewAllHistoryBtn"),
  // Batch
  batchUrlsInput: document.getElementById("batchUrlsInput"),
  batchPresetSelect: document.getElementById("batchPresetSelect"),
  clearBatchBtn: document.getElementById("clearBatchBtn"),
  startBatchBtn: document.getElementById("startBatchBtn"),
  batchError: document.getElementById("batchError"),
  batchQueueCard: document.getElementById("batchQueueCard"),
  batchSummary: document.getElementById("batchSummary"),
  downloadZipBtn: document.getElementById("downloadZipBtn"),
  batchList: document.getElementById("batchList"),
  // History
  historySearchInput: document.getElementById("historySearchInput"),
  historyFilterChips: document.getElementById("historyFilterChips"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),
  clearHistoryConfirm: document.getElementById("clearHistoryConfirm"),
  confirmClearHistoryBtn: document.getElementById("confirmClearHistoryBtn"),
  cancelClearHistoryBtn: document.getElementById("cancelClearHistoryBtn"),
  fullHistoryList: document.getElementById("fullHistoryList"),
  historyEmptyState: document.getElementById("historyEmptyState"),
  historyEmptyTitle: document.getElementById("historyEmptyTitle"),
  historyEmptySub: document.getElementById("historyEmptySub"),
  toastRegion: document.getElementById("toastRegion"),
};

// State
let prefs = loadPrefs();
let activeTab = "single";
let currentVideo = null;
let selectedContainer = prefs.container;
let selectedAudioQuality = prefs.audioQuality;
let activeJobId = null;
let lastSavedFilename = "";
let pollTimer = null;
let isFetching = false;

let historyFilterPlatform = "All";
let undoHistorySnapshot = null;

let batchItems = [];
let batchRunning = false;
let batchNextId = 1;

// ---------------------------------------------------------------------------
// Preferences & Theme (with transition suppression per better-motion)
// ---------------------------------------------------------------------------

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function resolveTheme(choice) {
  if (choice === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return choice === "dark" ? "dark" : "light";
}

function applyTheme(choice, suppressTransitions = true) {
  const root = document.documentElement;
  if (suppressTransitions) {
    root.classList.add("theme-switching");
  }
  root.dataset.theme = resolveTheme(choice);
  if (suppressTransitions) {
    void root.offsetHeight; // force style flush
    requestAnimationFrame(() => root.classList.remove("theme-switching"));
  }
  for (const btn of els.themeButtons) {
    btn.setAttribute("aria-pressed", String(btn.dataset.themeChoice === choice));
  }
}

window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (prefs.theme === "system") applyTheme("system", true);
});

// ---------------------------------------------------------------------------
// Toast notifications
// ---------------------------------------------------------------------------

let toastTimeout = null;

function showToast(message, actionLabel = null, onAction = null, durationMs = 3200) {
  if (toastTimeout) {
    clearTimeout(toastTimeout);
    toastTimeout = null;
  }
  const toast = document.createElement("div");
  toast.className = "toast";

  const span = document.createElement("span");
  span.textContent = message;
  toast.appendChild(span);

  if (actionLabel && onAction) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-undo-btn";
    btn.textContent = actionLabel;
    btn.addEventListener("click", () => {
      onAction();
      els.toastRegion.replaceChildren();
    });
    toast.appendChild(btn);
  }

  els.toastRegion.replaceChildren(toast);
  if (durationMs > 0) {
    toastTimeout = window.setTimeout(() => {
      els.toastRegion.replaceChildren();
    }, durationMs);
  }
}

// ---------------------------------------------------------------------------
// Formatters & helpers
// ---------------------------------------------------------------------------

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value.toFixed(value >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatCompactCount(num) {
  if (!Number.isFinite(num) || num <= 0) return "";
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B views`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M views`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K views`;
  return `${num} views`;
}

function formatIsoDate(iso) {
  if (!iso) return "";
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function formatRelativeTime(ts) {
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatEta(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  if (seconds < 60) return `${Math.round(seconds)}s left`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m ${s}s left`;
}

function parseTimestamp(raw) {
  const val = raw.trim();
  if (!val) return null;
  if (/^\d+(\.\d+)?$/.test(val)) return Number(val);
  const parts = val.split(":");
  if (parts.length < 2 || parts.length > 3) return NaN;
  const nums = parts.map((p) => (/^\d+(\.\d+)?$/.test(p.trim()) ? Number(p.trim()) : NaN));
  if (nums.some((n) => Number.isNaN(n) || n < 0)) return NaN;
  if (nums.length === 2) return nums[0] * 60 + nums[1];
  return nums[0] * 3600 + nums[1] * 60 + nums[2];
}

function looksLikeUrl(raw) {
  const value = raw.trim();
  if (!value || /\s/.test(value)) return false;
  try {
    const candidate = value.includes("://") ? value : `https://${value}`;
    const parsed = new URL(candidate);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname.includes(".");
  } catch {
    return false;
  }
}

function detectPlatformKey(raw) {
  const value = raw.trim();
  if (!value) return null;
  try {
    const parsed = new URL(value.includes("://") ? value : `https://${value}`);
    const host = parsed.hostname.replace(/^www\./i, "");
    for (const entry of PLATFORM_PATTERNS) {
      if (entry.re.test(host)) return entry.key;
    }
  } catch {
    return null;
  }
  return null;
}

function bdi(text) {
  const el = document.createElement("bdi");
  el.textContent = text;
  return el;
}

function triggerFileDownload(url, filename) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "download";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// ---------------------------------------------------------------------------
// Tab navigation (ARIA APG roving tabindex + Arrow keys)
// ---------------------------------------------------------------------------

function switchTab(name, focusTab = false) {
  activeTab = name;
  const tabMap = { single: els.tabSingle, batch: els.tabBatch, history: els.tabHistory };
  for (const [key, panel] of Object.entries(els.panels)) {
    const active = key === name;
    panel.hidden = !active;
    tabMap[key].setAttribute("aria-selected", String(active));
    tabMap[key].tabIndex = active ? 0 : -1;
  }
  if (focusTab) tabMap[name].focus();
  if (name === "history") renderHistoryViews();
}

els.tabs.forEach((tab, idx) => {
  tab.addEventListener("click", () => {
    const target = tab === els.tabSingle ? "single" : tab === els.tabBatch ? "batch" : "history";
    switchTab(target, false);
  });
  tab.addEventListener("keydown", (event) => {
    let nextIdx = null;
    if (event.key === "ArrowRight") nextIdx = (idx + 1) % els.tabs.length;
    else if (event.key === "ArrowLeft") nextIdx = (idx - 1 + els.tabs.length) % els.tabs.length;
    else if (event.key === "Home") nextIdx = 0;
    else if (event.key === "End") nextIdx = els.tabs.length - 1;
    if (nextIdx !== null) {
      event.preventDefault();
      const targetTab = els.tabs[nextIdx];
      const name = targetTab === els.tabSingle ? "single" : targetTab === els.tabBatch ? "batch" : "history";
      switchTab(name, true);
    }
  });
});

els.brandHome.addEventListener("click", (e) => {
  e.preventDefault();
  switchTab("single", false);
  els.urlInput.focus();
});

els.viewAllHistoryBtn.addEventListener("click", () => switchTab("history", false));

// ---------------------------------------------------------------------------
// Engine health & Settings dialog
// ---------------------------------------------------------------------------

async function checkEngineHealth() {
  try {
    const resp = await fetch("/api/health");
    if (!resp.ok) throw new Error("offline");
    const data = await resp.json();
    els.diagYtdlp.textContent = data.ytdlp_version || "Unknown";
    els.diagFfmpeg.textContent = data.ffmpeg_available ? "Available" : "Missing";
    els.diagNode.textContent = data.node_available ? "Available" : "Missing";
    els.diagCookies.textContent = data.cookies_configured ? "Detected" : "Not set";

    if (data.ffmpeg_available) {
      els.engineStatus.hidden = true;
      els.engineStatus.className = "engine-status";
      els.engineStatusIcon.innerHTML = "";
      els.engineStatusText.textContent = "";
    } else {
      els.engineStatus.hidden = false;
      els.engineStatus.className = "engine-status warn";
      els.engineStatusIcon.innerHTML = ICONS.alert;
      els.engineStatusText.textContent = "No FFmpeg";
    }
  } catch {
    els.engineStatus.hidden = false;
    els.engineStatus.className = "engine-status offline";
    els.engineStatusIcon.innerHTML = ICONS.offline;
    els.engineStatusText.textContent = "Offline";
    els.diagYtdlp.textContent = "Offline";
  }
}

function syncPrefsToUi() {
  els.prefContainerSelect.value = prefs.container;
  els.prefAudioSelect.value = prefs.audioQuality;
  els.prefAutoFetch.checked = Boolean(prefs.autoFetchOnPaste);
  selectedContainer = prefs.container;
  selectedAudioQuality = prefs.audioQuality;
  updateContainerButtons();
  applyTheme(prefs.theme, false);
}

els.openSettingsBtn.addEventListener("click", () => {
  checkEngineHealth();
  els.settingsDialog.showModal();
});

els.closeSettingsBtn.addEventListener("click", () => els.settingsDialog.close());

els.settingsDialog.addEventListener("click", (e) => {
  const rect = els.settingsDialog.getBoundingClientRect();
  const inDialog =
    e.clientX >= rect.left &&
    e.clientX <= rect.right &&
    e.clientY >= rect.top &&
    e.clientY <= rect.bottom;
  if (!inDialog) els.settingsDialog.close();
});

for (const btn of els.themeButtons) {
  btn.addEventListener("click", () => {
    prefs.theme = btn.dataset.themeChoice;
    savePrefs();
    applyTheme(prefs.theme, true);
  });
}

els.prefContainerSelect.addEventListener("change", () => {
  prefs.container = els.prefContainerSelect.value;
  selectedContainer = prefs.container;
  savePrefs();
  updateContainerButtons();
  if (currentVideo) renderQualities();
});

els.prefAudioSelect.addEventListener("change", () => {
  prefs.audioQuality = els.prefAudioSelect.value;
  selectedAudioQuality = prefs.audioQuality;
  savePrefs();
  if (currentVideo) renderQualities();
});

els.prefAutoFetch.addEventListener("change", () => {
  prefs.autoFetchOnPaste = els.prefAutoFetch.checked;
  savePrefs();
});

els.copyUpdateCmdBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(els.updateCmdText.textContent.trim());
    showToast("Update command copied.");
  } catch {
    showToast("Select and copy the command manually.");
  }
});

// ---------------------------------------------------------------------------
// Single mode: Input, info fetch, trim, subtitles, qualities
// ---------------------------------------------------------------------------

function updateInputUi() {
  const value = els.urlInput.value;
  els.clearBtn.hidden = !value;
  const key = detectPlatformKey(value);
  els.platformIndicator.classList.toggle("detected", Boolean(key));
  for (const chip of els.platformChips) {
    chip.classList.toggle("active", chip.dataset.platform === key);
  }
}

function showError(message) {
  els.formMessage.textContent = message;
  els.formMessage.hidden = false;
  els.inputShell.classList.add("invalid");
  els.urlInput.setAttribute("aria-invalid", "true");
}

function clearError() {
  els.formMessage.hidden = true;
  els.formMessage.textContent = "";
  els.inputShell.classList.remove("invalid");
  els.urlInput.removeAttribute("aria-invalid");
}

function setFetchingState(loading) {
  isFetching = loading;
  els.fetchBtn.disabled = loading;
  els.fetchBtn.classList.toggle("loading", loading);
  if (loading) {
    els.resultDeck.hidden = true;
    els.loadingSkeleton.hidden = false;
  } else {
    els.loadingSkeleton.hidden = true;
  }
}

function updateContainerButtons() {
  for (const btn of els.containerButtons) {
    const active = btn.dataset.container === selectedContainer;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
}

for (const btn of els.containerButtons) {
  btn.addEventListener("click", () => {
    selectedContainer = btn.dataset.container;
    updateContainerButtons();
    if (currentVideo) renderQualities();
  });
}

function getValidatedTrim() {
  const startRaw = els.clipStartInput.value.trim();
  const endRaw = els.clipEndInput.value.trim();
  els.trimError.hidden = true;
  els.trimError.textContent = "";
  els.clipStartInput.removeAttribute("aria-invalid");
  els.clipEndInput.removeAttribute("aria-invalid");

  if (!startRaw && !endRaw) {
    els.trimStateLabel.textContent = "Full video";
    els.trimStateLabel.classList.remove("active");
    return { valid: true, start: null, end: null };
  }

  if (!startRaw || !endRaw) {
    els.trimStateLabel.textContent = "Incomplete range";
    els.trimStateLabel.classList.remove("active");
    return { valid: false, start: null, end: null, error: "Enter both a start time and an end time." };
  }

  const start = parseTimestamp(startRaw);
  const end = parseTimestamp(endRaw);
  if (Number.isNaN(start) || start < 0) {
    els.clipStartInput.setAttribute("aria-invalid", "true");
    return { valid: false, start: null, end: null, error: "Start time must look like 0:30 or 1:05:00." };
  }
  if (Number.isNaN(end) || end <= start) {
    els.clipEndInput.setAttribute("aria-invalid", "true");
    return { valid: false, start: null, end: null, error: "End time must be after the start time." };
  }
  if (currentVideo?.duration && end > currentVideo.duration + 1) {
    els.clipEndInput.setAttribute("aria-invalid", "true");
    return { valid: false, start: null, end: null, error: `End time exceeds the video length (${formatDuration(currentVideo.duration)}).` };
  }

  els.trimStateLabel.textContent = `${formatDuration(start)}–${formatDuration(end)} (${formatDuration(end - start)})`;
  els.trimStateLabel.classList.add("active");
  return { valid: true, start, end };
}

function renderTrimQualities(qualities) {
  const opts = (qualities || []).map((q) => {
    const opt = document.createElement("option");
    opt.value = q.id;
    opt.textContent = q.mode === "audio" ? `${q.label} (audio)` : `${q.label} ${q.resolution}`;
    if (q.recommended) opt.selected = true;
    return opt;
  });
  els.trimQualitySelect.replaceChildren(...opts);
}

[els.clipStartInput, els.clipEndInput].forEach((input) => {
  input.addEventListener("input", () => {
    const res = getValidatedTrim();
    if (!res.valid && els.clipStartInput.value.trim() && els.clipEndInput.value.trim()) {
      els.trimError.textContent = res.error;
      els.trimError.hidden = false;
    }
  });
});

els.resetTrimBtn.addEventListener("click", () => {
  els.clipStartInput.value = "";
  els.clipEndInput.value = "";
  getValidatedTrim();
});

els.downloadClipBtn.addEventListener("click", () => {
  if (!currentVideo) return;
  const startRaw = els.clipStartInput.value.trim();
  const endRaw = els.clipEndInput.value.trim();
  if (!startRaw && !endRaw) {
    els.trimError.textContent = "Enter a start time and an end time first.";
    els.trimError.hidden = false;
    els.clipStartInput.focus();
    return;
  }
  const trim = getValidatedTrim();
  if (!trim.valid) {
    els.trimError.textContent = trim.error;
    els.trimError.hidden = false;
    const target = !startRaw || els.clipStartInput.getAttribute("aria-invalid") ? els.clipStartInput : els.clipEndInput;
    target.focus();
    return;
  }
  const chosenId = els.trimQualitySelect.value;
  const quality = (currentVideo.qualities || []).find((q) => q.id === chosenId) || currentVideo.qualities?.[0];
  if (quality) startSingleDownload(quality, true);
});

function buildQualityRow(quality) {
  const li = document.createElement("li");
  li.className = "quality-row";
  li.dataset.qualityId = quality.id;
  if (quality.recommended) li.classList.add("recommended");
  if (quality.mode === "audio") li.classList.add("audio-row");

  const details = document.createElement("div");
  details.className = "quality-details";

  const primary = document.createElement("span");
  primary.className = "quality-primary";
  primary.textContent = quality.label;

  const resBadge = document.createElement("span");
  resBadge.className = "quality-res";
  if (quality.mode === "audio") {
    resBadge.textContent =
      selectedAudioQuality === "mp3-320" ? "320 kbps" : selectedAudioQuality === "m4a" ? "Original" : "192 kbps";
  } else {
    resBadge.textContent = quality.fps ? `${quality.resolution} ${quality.fps} fps` : quality.resolution;
  }
  primary.appendChild(resBadge);

  if (quality.recommended) {
    const rec = document.createElement("span");
    rec.className = "rec-badge";
    rec.textContent = "Recommended";
    primary.appendChild(rec);
  }

  const subParts = [];
  if (quality.mode === "audio") {
    subParts.push(selectedAudioQuality === "m4a" ? "M4A (no re-encode)" : "MP3");
    if (currentVideo?.duration) {
      const bps = selectedAudioQuality === "mp3-320" ? 320_000 : selectedAudioQuality === "m4a" ? 128_000 : 192_000;
      subParts.push(`~${formatBytes((bps / 8) * currentVideo.duration)}`);
    }
  } else {
    subParts.push(selectedContainer === "webm" ? "WebM" : selectedContainer === "best" ? "Best codec" : "MP4");
    if (selectedContainer === "mp4" && quality.codec) subParts.push(quality.codec);
    if (quality.dimensions) subParts.push(quality.dimensions);
    if (quality.estimated_bytes) subParts.push(`~${formatBytes(quality.estimated_bytes)}`);
  }

  const sub = document.createElement("span");
  sub.className = "quality-sub";
  sub.textContent = subParts.join(", ");

  details.append(primary, sub);

  if (quality.mode === "audio" && currentVideo?.ffmpeg_available) {
    const wrap = document.createElement("div");
    wrap.className = "audio-controls";

    const select = document.createElement("select");
    select.className = "audio-format-select";
    select.setAttribute("aria-label", "Audio format and bitrate");
    select.innerHTML = `
      <option value="mp3-192">MP3 192 kbps</option>
      <option value="mp3-320">MP3 320 kbps</option>
      <option value="m4a">M4A original</option>
    `;
    select.value = selectedAudioQuality;
    select.addEventListener("change", () => {
      selectedAudioQuality = select.value;
      renderQualities();
    });

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "row-dl-btn";
    btn.innerHTML = `${ICONS.audio}<span>Download</span>`;
    btn.addEventListener("click", () => startSingleDownload(quality, false));

    wrap.append(select, btn);
    li.append(details, wrap);
  } else {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "row-dl-btn";
    btn.innerHTML = `${quality.mode === "audio" ? ICONS.audio : ICONS.download}<span>Download</span>`;
    btn.addEventListener("click", () => startSingleDownload(quality, false));
    li.append(details, btn);
  }

  return li;
}

function renderQualities() {
  if (!currentVideo) return;
  els.qualityList.replaceChildren(...(currentVideo.qualities || []).map(buildQualityRow));
}

function renderSubtitles(subtitles) {
  if (!subtitles || !subtitles.length) {
    els.subtitlesDetails.hidden = true;
    els.embedSubsCheckbox.checked = false;
    return;
  }
  const options = subtitles.map((s) => {
    const opt = document.createElement("option");
    opt.value = s.code;
    opt.dataset.auto = s.is_auto ? "1" : "0";
    opt.textContent = s.is_auto ? `${s.name} (auto)` : s.name;
    return opt;
  });
  els.subLangSelect.replaceChildren(...options);
  els.subStateLabel.textContent = `${subtitles.length} language${subtitles.length === 1 ? "" : "s"}`;
  els.embedSubsCheckbox.checked = false;
  els.subtitlesDetails.hidden = false;
}

function renderVideo(data) {
  currentVideo = data;
  resetProgressPanel();

  els.sourcePlatform.textContent = data.platform || "Web Video";
  els.orientationTag.hidden = !data.is_vertical;
  els.thumbFrame.classList.toggle("vertical", Boolean(data.is_vertical));

  els.videoTitle.classList.remove("expanded");
  els.videoTitle.replaceChildren(bdi(data.title || "Untitled video"));
  els.videoTitle.title = data.title || "";

  if (data.uploader) {
    els.videoCreator.replaceChildren(bdi(data.uploader));
    els.videoCreator.hidden = false;
  } else {
    els.videoCreator.hidden = true;
  }

  const facts = [];
  if (data.view_count) facts.push(formatCompactCount(data.view_count));
  if (data.upload_date) facts.push(formatIsoDate(data.upload_date));
  if (facts.length) {
    els.videoFacts.textContent = facts.join(", ");
    els.videoFacts.hidden = false;
  } else {
    els.videoFacts.hidden = true;
  }

  const dur = formatDuration(data.duration);
  els.durationBadge.textContent = dur;
  els.durationBadge.hidden = !dur;

  if (data.thumbnail) {
    els.thumbFallback.hidden = true;
    els.videoThumb.hidden = false;
    els.videoThumb.alt = data.title ? `Thumbnail for ${data.title}` : "Video thumbnail";
    els.videoThumb.onerror = () => {
      els.videoThumb.hidden = true;
      els.thumbFallback.hidden = false;
    };
    els.videoThumb.src = data.thumbnail;
  } else {
    els.videoThumb.hidden = true;
    els.thumbFallback.hidden = false;
  }

  if (data.thumbnail_download) {
    els.thumbDownloadLink.href = data.thumbnail_download;
    els.thumbDownloadLink.hidden = false;
  } else {
    els.thumbDownloadLink.hidden = true;
  }

  els.clipStartInput.value = "";
  els.clipEndInput.value = "";
  els.clipEndInput.placeholder = dur || "1:00";
  els.trimDetails.open = false;
  els.trimDetails.hidden = !data.ffmpeg_available;
  renderTrimQualities(data.qualities || []);
  getValidatedTrim();

  renderSubtitles(data.subtitles || []);
  renderQualities();
  els.resultDeck.hidden = false;
}

els.videoTitle.addEventListener("click", () => {
  els.videoTitle.classList.toggle("expanded");
});

els.refreshInfoBtn.addEventListener("click", () => {
  if (currentVideo?.url) fetchVideoInfo(currentVideo.url, true);
});

async function fetchVideoInfo(rawUrl, refresh = false) {
  const url = (rawUrl ?? els.urlInput.value).trim();
  clearError();

  if (!url) {
    showError("Paste a video link from YouTube, X, Instagram, TikTok, or another supported site.");
    els.urlInput.focus();
    return;
  }
  if (!looksLikeUrl(url)) {
    showError("That doesn’t look like a valid link. Paste the full URL starting with https://.");
    els.urlInput.focus();
    return;
  }

  if (activeJobId) await cancelActiveDownload(true);

  setFetchingState(true);
  try {
    const resp = await fetch("/api/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, refresh }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      showError(data.detail || "Could not fetch details for this link. Check the URL and try again.");
      els.urlInput.focus();
      return;
    }
    renderVideo(data);
    if (refresh) showToast("Video details refreshed.");
  } catch {
    showError("Could not reach the local Framegrab server. Make sure it is still running.");
  } finally {
    setFetchingState(false);
  }
}

function stopPolling() {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

function setQualityButtonsDisabled(disabled, activeQualityId = null) {
  const rows = els.qualityList.querySelectorAll(".quality-row");
  for (const row of rows) {
    row.classList.toggle("downloading", Boolean(activeQualityId && row.dataset.qualityId === activeQualityId));
    const btn = row.querySelector(".row-dl-btn");
    if (btn) btn.disabled = disabled;
  }
  els.downloadSubBtn.disabled = disabled;
  els.downloadClipBtn.disabled = disabled;
}

function resetProgressPanel() {
  stopPolling();
  els.progressPanel.hidden = true;
  els.progressPanel.classList.remove("done", "error");
  els.progressFill.style.width = "0%";
  els.progressStats.textContent = "";
  els.progressActions.hidden = true;
  els.cancelBtn.hidden = false;
  setQualityButtonsDisabled(false, null);
}

async function startSingleDownload(quality, useTrim = false) {
  if (!currentVideo) return;
  clearError();

  let trim = { valid: true, start: null, end: null };
  if (useTrim && quality.mode !== "subtitle") {
    trim = getValidatedTrim();
    if (!trim.valid) {
      els.trimDetails.open = true;
      els.trimError.textContent = trim.error;
      els.trimError.hidden = false;
      (els.clipStartInput.getAttribute("aria-invalid") ? els.clipStartInput : els.clipEndInput).focus();
      return;
    }
  }

  stopPolling();
  if (activeJobId) await cancelActiveDownload(true);

  const subOpt = els.subLangSelect.selectedOptions[0];
  const subLang = subOpt ? subOpt.value : null;
  const isAutoSub = subOpt ? subOpt.dataset.auto === "1" : false;
  const embedSubs = quality.mode === "video" && els.embedSubsCheckbox.checked && Boolean(subLang);

  const labelText =
    quality.mode === "subtitle"
      ? `Subtitles (${subLang})`
      : quality.mode === "audio"
        ? `Audio (${selectedAudioQuality})`
        : `${quality.label} ${quality.resolution}`;

  setQualityButtonsDisabled(true, quality.id);
  els.progressPanel.hidden = false;
  els.progressPanel.classList.remove("done", "error");
  els.progressActions.hidden = true;
  els.cancelBtn.hidden = false;
  els.progressFill.style.width = "4%";
  els.progressTitle.textContent = `Starting ${labelText}…`;
  els.progressStats.textContent = trim.start !== null ? `Clip ${formatDuration(trim.start)}–${formatDuration(trim.end)}` : "Connecting to source";

  try {
    const body = {
      url: currentVideo.url,
      mode: quality.mode,
      short_side: quality.short_side || null,
      is_vertical: Boolean(currentVideo.is_vertical),
      container: selectedContainer,
      audio_quality: selectedAudioQuality,
      clip_start: trim.start,
      clip_end: trim.end,
      sub_lang: quality.mode === "subtitle" || embedSubs ? subLang : null,
      embed_subs: embedSubs,
      is_auto_sub: isAutoSub,
      quality_label: labelText,
    };

    const resp = await fetch("/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.job_id) throw new Error(data.detail || "Could not start download.");

    activeJobId = data.job_id;
    pollTimer = window.setInterval(() => pollProgress(activeJobId, labelText), 250);
    await pollProgress(activeJobId, labelText);
  } catch (err) {
    els.progressPanel.classList.add("error");
    els.progressTitle.textContent = err.message || "Could not start download.";
    els.progressStats.textContent = "";
    els.cancelBtn.hidden = true;
    setQualityButtonsDisabled(false, null);
  }
}

els.downloadSubBtn.addEventListener("click", () => {
  startSingleDownload({ id: "sub", mode: "subtitle", label: "Subtitles", resolution: "SRT" });
});

async function pollProgress(jobId, labelText) {
  if (!jobId || jobId !== activeJobId) return;
  try {
    const resp = await fetch(`/api/progress/${jobId}`);
    if (!resp.ok) throw new Error("Download session expired. Click Download again.");
    const job = await resp.json();
    const pct = Math.max(0, Math.min(100, Number(job.percent || 0)));
    els.progressFill.style.width = `${Math.max(4, pct)}%`;

    if (job.status === "queued" || job.status === "starting") {
      els.progressTitle.textContent = job.message || "Preparing download…";
      els.progressStats.textContent = labelText;
      return;
    }

    if (job.status === "downloading") {
      els.progressTitle.textContent = `${job.message || "Downloading…"} ${pct.toFixed(0)}%`;
      const parts = [];
      if (job.progress_note) {
        parts.push(job.progress_note);
      } else if (job.downloaded_bytes) {
        parts.push(
          job.total_bytes
            ? `${formatBytes(job.downloaded_bytes)} / ${formatBytes(job.total_bytes)}`
            : formatBytes(job.downloaded_bytes)
        );
      }
      if (job.speed) parts.push(`${formatBytes(job.speed)}/s`);
      const eta = formatEta(job.eta);
      if (eta) parts.push(eta);
      els.progressStats.textContent = parts.join(" — ");
      return;
    }

    if (job.status === "processing") {
      els.progressFill.style.width = "99%";
      els.progressTitle.textContent = job.message || "Finalizing file…";
      els.progressStats.textContent = "Almost done";
      return;
    }

    if (job.status === "ready") {
      stopPolling();
      activeJobId = null;
      lastSavedFilename = job.filename || "video.mp4";
      els.progressPanel.classList.add("done");
      els.progressFill.style.width = "100%";
      els.progressTitle.textContent = `Downloaded ${lastSavedFilename}`;
      els.progressStats.textContent = job.filesize ? `${formatBytes(job.filesize)} saved` : "Saved";
      els.cancelBtn.hidden = true;
      setQualityButtonsDisabled(false, null);

      const fileUrl = `/api/file/${jobId}`;
      els.saveAgainLink.href = fileUrl;
      els.saveAgainLink.download = lastSavedFilename;
      els.progressActions.hidden = false;

      triggerFileDownload(fileUrl, lastSavedFilename);

      addHistoryEntry({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        url: currentVideo.url,
        title: currentVideo.title,
        platform: currentVideo.platform,
        quality: labelText,
        size: job.filesize ? formatBytes(job.filesize) : "",
        time: Date.now(),
      });
      return;
    }

    if (job.status === "error") {
      stopPolling();
      activeJobId = null;
      els.progressPanel.classList.add("error");
      els.progressTitle.textContent = job.error || "Download failed.";
      els.progressStats.textContent = "Try another quality option or confirm the link is public.";
      els.cancelBtn.hidden = true;
      setQualityButtonsDisabled(false, null);
    }
  } catch (err) {
    stopPolling();
    activeJobId = null;
    els.progressPanel.classList.add("error");
    els.progressTitle.textContent = err.message || "Lost connection to download.";
    els.progressStats.textContent = "";
    els.cancelBtn.hidden = true;
    setQualityButtonsDisabled(false, null);
  }
}

els.copyFilenameBtn.addEventListener("click", async () => {
  if (!lastSavedFilename) return;
  try {
    await navigator.clipboard.writeText(lastSavedFilename);
    showToast("Filename copied.");
  } catch {
    showToast("Could not access clipboard.");
  }
});

async function cancelActiveDownload(silent = false) {
  const jobId = activeJobId;
  stopPolling();
  activeJobId = null;
  if (jobId) {
    try {
      await fetch(`/api/jobs/${jobId}`, { method: "DELETE" });
    } catch {
      // ignore
    }
  }
  if (!silent) resetProgressPanel();
}

// Single events
els.fetchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  fetchVideoInfo();
});

els.urlInput.addEventListener("input", () => {
  clearError();
  updateInputUi();
});

els.urlInput.addEventListener("paste", () => {
  window.setTimeout(() => {
    updateInputUi();
    if (prefs.autoFetchOnPaste && looksLikeUrl(els.urlInput.value) && !isFetching) {
      fetchVideoInfo();
    }
  }, 40);
});

els.clearBtn.addEventListener("click", () => {
  els.urlInput.value = "";
  updateInputUi();
  clearError();
  els.urlInput.focus();
});

els.pasteBtn.addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) {
      showError("Your clipboard is empty. Copy a video link first.");
      return;
    }
    els.urlInput.value = text.trim();
    updateInputUi();
    fetchVideoInfo();
  } catch {
    els.urlInput.focus();
    showError("Clipboard access was blocked by the browser. Press Ctrl+V inside the box.");
  }
});

els.cancelBtn.addEventListener("click", () => cancelActiveDownload(false));

// Global keyboard shortcuts ("/" focuses URL, paste anywhere on Single tab)
document.addEventListener("keydown", (event) => {
  const target = event.target;
  const typing =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target?.isContentEditable;
  if (event.key === "/" && !typing && !els.settingsDialog.open && activeTab === "single") {
    event.preventDefault();
    els.urlInput.focus();
  }
});

document.addEventListener("paste", (event) => {
  if (activeTab !== "single" || els.settingsDialog.open) return;
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
  const pasted = event.clipboardData?.getData("text")?.trim();
  if (pasted && looksLikeUrl(pasted)) {
    els.urlInput.value = pasted;
    updateInputUi();
    if (prefs.autoFetchOnPaste) {
      fetchVideoInfo(pasted);
    } else {
      showToast("Link pasted — click Fetch video.");
    }
  }
});

// ---------------------------------------------------------------------------
// Batch Download Queue
// ---------------------------------------------------------------------------

function presetToRequest(preset) {
  if (preset === "audio-mp3") return { mode: "audio", short_side: null, audio_quality: "mp3-192", label: "Audio MP3 192" };
  if (preset === "audio-m4a") return { mode: "audio", short_side: null, audio_quality: "m4a", label: "Audio M4A" };
  if (preset === "best") return { mode: "video", short_side: null, audio_quality: "mp3-192", label: "Best MP4" };
  return { mode: "video", short_side: Number(preset), audio_quality: "mp3-192", label: `${preset}p MP4` };
}

function renderBatchQueue() {
  if (!batchItems.length) {
    els.batchQueueCard.hidden = true;
    els.clearBatchBtn.hidden = true;
    return;
  }
  els.batchQueueCard.hidden = false;
  els.clearBatchBtn.hidden = false;

  const doneCount = batchItems.filter((i) => i.status === "ready").length;
  const errCount = batchItems.filter((i) => i.status === "error").length;
  const parts = [`${doneCount} of ${batchItems.length} finished`];
  if (errCount) parts.push(`${errCount} failed`);
  els.batchSummary.textContent = parts.join(", ");
  els.downloadZipBtn.hidden = doneCount < 2;

  const nodes = batchItems.map((item) => {
    const li = document.createElement("li");
    li.className = `batch-item ${item.status}`;

    const info = document.createElement("div");
    info.style.minWidth = "0";

    const title = document.createElement("div");
    title.className = "batch-item-title";
    title.replaceChildren(bdi(item.title || item.url));
    title.title = item.title || item.url;

    const meta = document.createElement("div");
    meta.className = `batch-item-meta ${item.status}`;
    meta.textContent = item.message || item.status;

    const bar = document.createElement("div");
    bar.className = "batch-item-bar";
    const fill = document.createElement("span");
    fill.style.width = `${Math.max(item.status === "queued" ? 0 : 4, Math.min(100, item.percent || 0))}%`;
    bar.appendChild(fill);

    info.append(title, meta, bar);

    const actions = document.createElement("div");
    actions.className = "batch-item-actions";

    if (item.status === "ready" && item.jobId) {
      const save = document.createElement("a");
      save.className = "secondary-btn";
      save.href = `/api/file/${item.jobId}`;
      save.download = item.filename || "video.mp4";
      save.textContent = "Save";
      actions.appendChild(save);
    } else if (item.status === "error") {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "secondary-btn";
      retry.textContent = "Retry";
      retry.addEventListener("click", () => {
        item.status = "queued";
        item.percent = 0;
        item.message = "Queued";
        renderBatchQueue();
        pumpBatchQueue();
      });
      actions.appendChild(retry);
    }

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "text-link-btn";
    remove.textContent = "Remove";
    remove.addEventListener("click", async () => {
      if (item.jobId) {
        try {
          await fetch(`/api/jobs/${item.jobId}`, { method: "DELETE" });
        } catch {
          // ignore
        }
      }
      batchItems = batchItems.filter((x) => x.id !== item.id);
      renderBatchQueue();
    });
    actions.appendChild(remove);

    li.append(info, actions);
    return li;
  });

  els.batchList.replaceChildren(...nodes);
}

async function runSingleBatchItem(item) {
  const p = presetToRequest(item.preset);
  item.status = "active";
  item.percent = 5;
  item.message = "Fetching details…";
  renderBatchQueue();

  try {
    const infoResp = await fetch("/api/info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: item.url }),
    });
    const info = await infoResp.json().catch(() => ({}));
    if (!infoResp.ok) throw new Error(info.detail || "Could not fetch video details.");

    item.title = info.title || item.url;
    item.platform = info.platform || "";
    item.message = "Starting download…";
    renderBatchQueue();

    const dlResp = await fetch("/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: info.url || item.url,
        mode: p.mode,
        short_side: p.short_side,
        is_vertical: Boolean(info.is_vertical),
        container: prefs.container,
        audio_quality: p.audio_quality,
        quality_label: p.label,
      }),
    });
    const dlData = await dlResp.json().catch(() => ({}));
    if (!dlResp.ok || !dlData.job_id) throw new Error(dlData.detail || "Could not start download.");
    item.jobId = dlData.job_id;

    while (true) {
      await new Promise((r) => setTimeout(r, 400));
      const pr = await fetch(`/api/progress/${item.jobId}`);
      if (!pr.ok) throw new Error("Download session expired.");
      const job = await pr.json();
      item.percent = Number(job.percent || 0);
      if (job.status === "ready") {
        item.status = "ready";
        item.percent = 100;
        item.filename = job.filename;
        item.message = job.filesize ? `Saved — ${formatBytes(job.filesize)}` : "Saved";
        addHistoryEntry({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url: info.url || item.url,
          title: item.title,
          platform: item.platform,
          quality: p.label,
          size: job.filesize ? formatBytes(job.filesize) : "",
          time: Date.now(),
        });
        break;
      }
      if (job.status === "error") {
        throw new Error(job.error || "Download failed.");
      }
      item.message =
        job.status === "downloading"
          ? `${job.message || "Downloading"} ${item.percent.toFixed(0)}%`
          : job.message || "Processing…";
      renderBatchQueue();
    }
  } catch (err) {
    item.status = "error";
    item.message = err.message || "Failed";
  }
  renderBatchQueue();
}

async function pumpBatchQueue() {
  if (batchRunning) return;
  batchRunning = true;
  try {
    const workers = Array.from({ length: BATCH_CONCURRENCY }, async () => {
      while (true) {
        const next = batchItems.find((i) => i.status === "queued");
        if (!next) break;
        await runSingleBatchItem(next);
      }
    });
    await Promise.all(workers);
  } finally {
    batchRunning = false;
  }
}

els.batchUrlsInput.addEventListener("paste", (event) => {
  const pasted = event.clipboardData?.getData("text");
  if (!pasted) return;
  const lines = pasted
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length || !lines.some(looksLikeUrl)) return;

  event.preventDefault();
  const el = els.batchUrlsInput;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const before = el.value.slice(0, start);
  const after = el.value.slice(end);

  const needsLeadingNewline = before.length > 0 && !before.endsWith("\n");
  const needsTrailingNewline = !after.startsWith("\n");
  const insertText = `${needsLeadingNewline ? "\n" : ""}${lines.join("\n")}${needsTrailingNewline ? "\n" : ""}`;

  el.value = `${before}${insertText}${after}`;
  const cursor = before.length + insertText.length + (needsTrailingNewline ? 0 : 1);
  el.setSelectionRange(cursor, cursor);
  if (!after.length) el.scrollTop = el.scrollHeight;
  els.batchError.hidden = true;
});

els.startBatchBtn.addEventListener("click", () => {
  els.batchError.hidden = true;
  const rawLines = els.batchUrlsInput.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (!rawLines.length) {
    els.batchError.textContent = "Paste at least one video link (one per line).";
    els.batchError.hidden = false;
    els.batchUrlsInput.focus();
    return;
  }

  const valid = [...new Set(rawLines)].filter(looksLikeUrl);
  if (!valid.length) {
    els.batchError.textContent = "No valid links were found. Check that each line is a full URL.";
    els.batchError.hidden = false;
    return;
  }
  if (valid.length > MAX_BATCH) {
    els.batchError.textContent = `Queue up to ${MAX_BATCH} links at a time (found ${valid.length}).`;
    els.batchError.hidden = false;
    return;
  }

  const preset = els.batchPresetSelect.value;
  for (const url of valid) {
    batchItems.push({
      id: batchNextId++,
      url,
      preset,
      title: "",
      platform: "",
      status: "queued",
      percent: 0,
      message: "Queued",
      jobId: null,
      filename: null,
    });
  }
  els.batchUrlsInput.value = "";
  renderBatchQueue();
  pumpBatchQueue();
});

els.clearBatchBtn.addEventListener("click", async () => {
  for (const item of batchItems) {
    if (item.jobId) {
      try {
        await fetch(`/api/jobs/${item.jobId}`, { method: "DELETE" });
      } catch {
        // ignore
      }
    }
  }
  batchItems = [];
  renderBatchQueue();
});

els.downloadZipBtn.addEventListener("click", async () => {
  const readyIds = batchItems.filter((i) => i.status === "ready" && i.jobId).map((i) => i.jobId);
  if (!readyIds.length) return;
  els.downloadZipBtn.disabled = true;
  els.downloadZipBtn.textContent = "Creating ZIP…";
  try {
    const resp = await fetch("/api/zip", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ job_ids: readyIds }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.download_url) throw new Error(data.detail || "Could not create ZIP.");
    triggerFileDownload(data.download_url, `framegrab-batch-${readyIds.length}.zip`);
    showToast(`Bundled ${data.count} files into ZIP.`);
  } catch (err) {
    showToast(err.message || "Could not create ZIP.");
  } finally {
    els.downloadZipBtn.disabled = false;
    els.downloadZipBtn.textContent = "Download all (.zip)";
  }
});

// ---------------------------------------------------------------------------
// History (localStorage v2 with search, filter, confirm clear, undo)
// ---------------------------------------------------------------------------

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    }
    // Migrate v1 history smoothly if present
    const legacy = localStorage.getItem(LEGACY_HISTORY_KEY);
    if (legacy) {
      const oldList = JSON.parse(legacy);
      if (Array.isArray(oldList) && oldList.length) {
        const migrated = oldList.map((item, idx) => ({
          id: `m-${idx}-${item.time || Date.now()}`,
          ...item,
        }));
        localStorage.setItem(HISTORY_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
    return [];
  } catch {
    return [];
  }
}

function saveHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)));
  } catch {
    // ignore
  }
}

function addHistoryEntry(entry) {
  const existing = loadHistory().filter((i) => !(i.url === entry.url && i.quality === entry.quality));
  existing.unshift(entry);
  saveHistory(existing);
  renderHistoryViews();
}

function buildHistoryItem(item, compact = false) {
  const li = document.createElement("li");
  li.className = "history-item";

  const meta = document.createElement("div");
  meta.className = "history-meta";

  const title = document.createElement("div");
  title.className = "history-title";
  title.replaceChildren(bdi(item.title || item.url));
  title.title = item.title || item.url;

  const sub = document.createElement("div");
  sub.className = "history-sub";
  const parts = [item.platform, item.quality, item.size];
  if (item.time) parts.push(formatRelativeTime(item.time));
  sub.textContent = parts.filter(Boolean).join(", ");

  meta.append(title, sub);

  const actions = document.createElement("div");
  actions.className = "history-actions";

  if (!compact) {
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "text-link-btn";
    copyBtn.textContent = "Copy link";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(item.url);
        showToast("Link copied.");
      } catch {
        showToast("Clipboard access blocked.");
      }
    });
    actions.appendChild(copyBtn);
  }

  const reuseBtn = document.createElement("button");
  reuseBtn.type = "button";
  reuseBtn.className = "secondary-btn";
  reuseBtn.textContent = "Fetch again";
  reuseBtn.addEventListener("click", () => {
    switchTab("single", false);
    els.urlInput.value = item.url;
    updateInputUi();
    fetchVideoInfo(item.url);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  actions.appendChild(reuseBtn);

  if (!compact) {
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "text-link-btn";
    removeBtn.setAttribute("aria-label", `Remove ${item.title || "item"} from history`);
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => {
      const all = loadHistory();
      const filtered = all.filter((x) => x.id !== item.id);
      saveHistory(filtered);
      renderHistoryViews();
      showToast("Removed from history.", "Undo", () => {
        saveHistory(all);
        renderHistoryViews();
      });
    });
    actions.appendChild(removeBtn);
  }

  li.append(meta, actions);
  return li;
}

function renderFilterChips(items) {
  const counts = new Map();
  for (const item of items) {
    const p = item.platform || "Other";
    counts.set(p, (counts.get(p) || 0) + 1);
  }
  const labels = ["All", ...Array.from(counts.keys()).sort()];
  if (!labels.includes(historyFilterPlatform)) historyFilterPlatform = "All";

  const nodes = labels.map((label) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-chip";
    if (label === historyFilterPlatform) btn.classList.add("active");
    btn.textContent = label === "All" ? `All (${items.length})` : `${label} (${counts.get(label)})`;
    btn.addEventListener("click", () => {
      historyFilterPlatform = label;
      renderHistoryViews();
    });
    return btn;
  });
  els.historyFilterChips.replaceChildren(...nodes);
}

function renderHistoryViews() {
  const all = loadHistory();
  els.historyCount.textContent = String(all.length);
  els.historyCount.hidden = all.length === 0;

  // Mini list on Single tab (top 4)
  if (all.length) {
    els.miniHistorySection.hidden = false;
    els.miniHistoryList.replaceChildren(...all.slice(0, 4).map((item) => buildHistoryItem(item, true)));
  } else {
    els.miniHistorySection.hidden = true;
  }

  // Full list on History tab
  els.clearHistoryBtn.hidden = all.length === 0 || !els.clearHistoryConfirm.hidden;
  renderFilterChips(all);

  const query = els.historySearchInput.value.trim().toLowerCase();
  const filtered = all.filter((item) => {
    if (historyFilterPlatform !== "All" && (item.platform || "Other") !== historyFilterPlatform) return false;
    if (!query) return true;
    return `${item.title || ""} ${item.url || ""} ${item.platform || ""}`.toLowerCase().includes(query);
  });

  if (filtered.length) {
    els.fullHistoryList.hidden = false;
    els.historyEmptyState.hidden = true;
    els.fullHistoryList.replaceChildren(...filtered.map((item) => buildHistoryItem(item, false)));
  } else {
    els.fullHistoryList.hidden = true;
    els.historyEmptyState.hidden = false;
    if (all.length === 0) {
      els.historyEmptyTitle.textContent = "No downloads yet";
      els.historyEmptySub.textContent = "Videos you save in Single or Batch mode will appear here for quick access.";
    } else {
      els.historyEmptyTitle.textContent = "No matching entries";
      els.historyEmptySub.textContent = "Try clearing your search or choosing a different platform filter.";
    }
  }
}

els.historySearchInput.addEventListener("input", renderHistoryViews);

els.clearHistoryBtn.addEventListener("click", () => {
  els.clearHistoryBtn.hidden = true;
  els.clearHistoryConfirm.hidden = false;
  els.confirmClearHistoryBtn.focus();
});

els.cancelClearHistoryBtn.addEventListener("click", () => {
  els.clearHistoryConfirm.hidden = true;
  els.clearHistoryBtn.hidden = loadHistory().length === 0;
  els.clearHistoryBtn.focus();
});

els.confirmClearHistoryBtn.addEventListener("click", () => {
  undoHistorySnapshot = loadHistory();
  saveHistory([]);
  els.clearHistoryConfirm.hidden = true;
  renderHistoryViews();
  showToast(
    `Cleared ${undoHistorySnapshot.length} history entr${undoHistorySnapshot.length === 1 ? "y" : "ies"}.`,
    "Undo",
    () => {
      if (undoHistorySnapshot) {
        saveHistory(undoHistorySnapshot);
        undoHistorySnapshot = null;
        renderHistoryViews();
      }
    },
    6000
  );
});

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

syncPrefsToUi();
updateInputUi();
renderHistoryViews();
checkEngineHealth();
