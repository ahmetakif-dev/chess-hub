/**
 * Chess Hub Drawer Frame Controller (CSP-safe extension page)
 *
 * Runs inside the chrome-extension:// drawer_frame.html iframe so the
 * host page's frame-src CSP never blocks embedding Chess Hub.
 */

const DEFAULT_HUB_URL = "https://ahmetakif-dev.github.io/chess-hub/";
const LOCALHOST_HUB_URL = "http://localhost:8000/";

const I18N = {
  en: {
    standby: "Standby",
    pausedPill: "Paused",
    home: "Home",
    expandWidth: "Expand drawer width",
    restoreWidth: "Restore drawer width",
    reload: "Reload Chess Hub",
    settings: "Settings",
    close: "Close drawer",
    hubUrl: "Hub URL",
    presetGithub: "GitHub Pages",
    presetLocalhost: "Localhost",
    saveReload: "Save & Reload",
    saved: "Saved",
    invalidUrl: "Enter a valid http:// or https:// URL.",
    pauseTitle: "Fair-Play Pause",
    pauseSubtitle: "Paused on live games & other sites",
    pauseDetail:
      "Return to a Chess.com or Lichess home or profile page to resume.",
  },
  tr: {
    standby: "Beklemede",
    pausedPill: "Duraklatıldı",
    home: "Ana Sayfa",
    expandWidth: "Paneli genişlet",
    restoreWidth: "Varsayılan genişliğe dön",
    reload: "Chess Hub'ı Yenile",
    settings: "Ayarlar",
    close: "Paneli kapat",
    hubUrl: "Hub Adresi",
    presetGithub: "GitHub Pages",
    presetLocalhost: "Localhost",
    saveReload: "Kaydet ve Yenile",
    saved: "Kaydedildi",
    invalidUrl: "Geçerli bir http:// veya https:// adresi girin.",
    pauseTitle: "Adil Oyun Molası",
    pauseSubtitle: "Canlı oyunlarda ve diğer sitelerde duraklatıldı",
    pauseDetail:
      "Devam etmek için Chess.com veya Lichess ana sayfasına ya da profil sayfasına dönün.",
  },
};

const els = {
  statusPill: document.getElementById("statusPill"),
  statusText: document.getElementById("statusText"),
  widthToggleBtn: document.getElementById("widthToggleBtn"),
  widthIconExpand: document.getElementById("widthIconExpand"),
  widthIconRestore: document.getElementById("widthIconRestore"),
  reloadBtn: document.getElementById("reloadBtn"),
  settingsBtn: document.getElementById("settingsBtn"),
  closeBtn: document.getElementById("closeBtn"),
  settingsDrawer: document.getElementById("settingsDrawer"),
  settingsForm: document.getElementById("settingsForm"),
  hubUrlLabel: document.getElementById("hubUrlLabel"),
  hubUrlInput: document.getElementById("hubUrlInput"),
  presetGithub: document.getElementById("presetGithub"),
  presetLocalhost: document.getElementById("presetLocalhost"),
  settingsError: document.getElementById("settingsError"),
  settingsFeedback: document.getElementById("settingsFeedback"),
  saveBtn: document.getElementById("saveBtn"),
  hubIframe: document.getElementById("hub-iframe"),
  pauseOverlay: document.getElementById("pauseOverlay"),
  pauseTitle: document.getElementById("pauseTitle"),
  pauseSubtitle: document.getElementById("pauseSubtitle"),
  pauseDetail: document.getElementById("pauseDetail"),
};

const state = {
  lang: "en",
  hubUrl: DEFAULT_HUB_URL,
  isWide: false,
  context: {
    allowed: false,
    platform: null,
    pageType: null,
    username: null,
  },
  hasLoadedFrame: false,
  lastSentUsername: null,
};

function t() {
  return I18N[state.lang] || I18N.en;
}

function normalizeHubUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function getOrigin(raw) {
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

function buildFrameUrl(baseUrl, username) {
  const url = new URL(baseUrl);
  if (username) {
    url.searchParams.set("user", username);
  }
  return url.toString();
}

function syncPresetActiveState() {
  const normalized = normalizeHubUrl(els.hubUrlInput.value);
  for (const btn of [els.presetGithub, els.presetLocalhost]) {
    const btnUrl = normalizeHubUrl(btn.dataset.url || "");
    btn.classList.toggle("is-active", Boolean(normalized && btnUrl === normalized));
  }
}

function renderWidthToggle() {
  const dict = t();
  const label = state.isWide ? dict.restoreWidth : dict.expandWidth;
  els.widthToggleBtn.setAttribute("aria-label", label);
  els.widthToggleBtn.title = label;
  els.widthIconExpand.hidden = state.isWide;
  els.widthIconRestore.hidden = !state.isWide;
}

function applyTranslations() {
  const dict = t();
  document.documentElement.lang = state.lang;

  renderWidthToggle();
  els.reloadBtn.setAttribute("aria-label", dict.reload);
  els.reloadBtn.title = dict.reload;
  els.settingsBtn.setAttribute("aria-label", dict.settings);
  els.settingsBtn.title = dict.settings;
  els.closeBtn.setAttribute("aria-label", dict.close);
  els.closeBtn.title = dict.close;

  els.hubUrlLabel.textContent = dict.hubUrl;
  els.presetGithub.textContent = dict.presetGithub;
  els.presetLocalhost.textContent = dict.presetLocalhost;
  els.saveBtn.textContent = dict.saveReload;

  els.pauseTitle.textContent = dict.pauseTitle;
  els.pauseSubtitle.textContent = dict.pauseSubtitle;
  els.pauseDetail.textContent = dict.pauseDetail;

  renderContext();
}

function renderContext() {
  const dict = t();
  const ctx = state.context;

  if (!ctx || !ctx.allowed) {
    els.statusPill.dataset.state = "paused";
    els.statusText.textContent = dict.pausedPill;
    els.pauseOverlay.hidden = false;
    return;
  }

  els.pauseOverlay.hidden = true;
  const platformLabel =
    ctx.platform === "chess.com"
      ? "Chess.com"
      : ctx.platform === "lichess"
        ? "Lichess"
        : dict.standby;

  els.statusPill.dataset.state = ctx.platform || "standby";

  if (ctx.pageType === "profile" && ctx.username) {
    els.statusText.textContent = `${platformLabel} · ${ctx.username}`;
  } else if (ctx.pageType === "home") {
    els.statusText.textContent = `${platformLabel} · ${dict.home}`;
  } else {
    els.statusText.textContent = dict.standby;
  }
}

function postUsernameToHub(username) {
  if (!username || !els.hubIframe.contentWindow) {
    return;
  }
  const targetOrigin = getOrigin(state.hubUrl) || "*";
  try {
    els.hubIframe.contentWindow.postMessage(
      { type: "chess-hub:set-username", username },
      targetOrigin
    );
    state.lastSentUsername = username;
  } catch {
    // Ignore cross-origin errors while iframe is navigating.
  }
}

function postToHost(message) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(message, "*");
    }
  } catch {
    // Ignore if parent frame is unavailable.
  }
}

function onHubIframeLoad() {
  if (state.context && state.context.allowed && state.context.username) {
    postUsernameToHub(state.context.username);
  }
}

function ensureHubIframePolicy(needsCredentialless) {
  const current = els.hubIframe;
  if (!current || current.hasAttribute("credentialless") === needsCredentialless) {
    return;
  }

  const nextFrame = document.createElement("iframe");
  nextFrame.id = "hub-iframe";
  nextFrame.className = "hub-frame";
  nextFrame.title = "Chess Hub";
  nextFrame.allow = "clipboard-write";
  nextFrame.referrerPolicy = "no-referrer-when-downgrade";

  if (needsCredentialless) {
    // Bypass Lichess's COEP: require-corp header without requiring CORP headers from GitHub Pages.
    nextFrame.credentialless = true;
    nextFrame.setAttribute("credentialless", "");
  }

  nextFrame.addEventListener("load", onHubIframeLoad);
  current.replaceWith(nextFrame);
  els.hubIframe = nextFrame;
}

function loadFrame(options = {}) {
  const force = Boolean(options.force);
  const needsCredentialless = Boolean(
    window.crossOriginIsolated ||
      (state.context && state.context.platform === "lichess")
  );
  ensureHubIframePolicy(needsCredentialless);

  const username =
    state.context && state.context.allowed ? state.context.username : null;
  const target = buildFrameUrl(state.hubUrl, username);

  if (force || !state.hasLoadedFrame || els.hubIframe.src !== target) {
    els.hubIframe.src = target;
    state.hasLoadedFrame = true;
    state.lastSentUsername = username;
  }
}

function applyContextUpdate(nextCtx) {
  const prevAllowed = Boolean(state.context && state.context.allowed);
  const prevUsername = state.context ? state.context.username : null;

  state.context = {
    allowed: Boolean(nextCtx && nextCtx.allowed),
    platform: (nextCtx && nextCtx.platform) || null,
    pageType: (nextCtx && nextCtx.pageType) || null,
    username: (nextCtx && nextCtx.username) || null,
  };

  renderContext();

  if (!state.context.allowed) {
    return;
  }

  if (!state.hasLoadedFrame) {
    loadFrame();
    return;
  }

  if (
    state.context.username &&
    (state.context.username !== prevUsername ||
      state.context.username !== state.lastSentUsername ||
      !prevAllowed)
  ) {
    postUsernameToHub(state.context.username);
  }
}

function toggleSettingsDrawer(forceOpen) {
  const isOpen =
    typeof forceOpen === "boolean"
      ? forceOpen
      : els.settingsDrawer.hidden === true;

  els.settingsDrawer.hidden = !isOpen;
  els.settingsBtn.setAttribute("aria-expanded", String(isOpen));
  els.settingsError.hidden = true;
  els.settingsFeedback.textContent = "";

  if (isOpen) {
    els.hubUrlInput.value = state.hubUrl;
    syncPresetActiveState();
    els.hubUrlInput.focus();
  }
}

async function handleSaveSettings(event) {
  event.preventDefault();
  const dict = t();
  const normalized = normalizeHubUrl(els.hubUrlInput.value);

  if (!normalized) {
    els.settingsError.textContent = dict.invalidUrl;
    els.settingsError.hidden = false;
    els.settingsFeedback.textContent = "";
    return;
  }

  els.settingsError.hidden = true;
  state.hubUrl = normalized;
  els.hubUrlInput.value = normalized;
  syncPresetActiveState();

  try {
    await chrome.storage.local.set({ hub_url: normalized });
  } catch {
    // Non-fatal storage error.
  }

  loadFrame({ force: true });
  els.settingsFeedback.textContent = dict.saved;
  setTimeout(() => {
    els.settingsFeedback.textContent = "";
  }, 1500);
}

function bindEvents() {
  els.widthToggleBtn.addEventListener("click", () => {
    postToHost({ type: "ext:toggle-width" });
  });

  els.reloadBtn.addEventListener("click", () => {
    loadFrame({ force: true });
  });

  els.settingsBtn.addEventListener("click", () => {
    toggleSettingsDrawer();
  });

  els.closeBtn.addEventListener("click", () => {
    postToHost({ type: "ext:close-drawer" });
  });

  els.hubUrlInput.addEventListener("input", () => {
    els.settingsError.hidden = true;
    syncPresetActiveState();
  });

  els.presetGithub.addEventListener("click", () => {
    els.hubUrlInput.value = DEFAULT_HUB_URL;
    els.settingsError.hidden = true;
    syncPresetActiveState();
  });

  els.presetLocalhost.addEventListener("click", () => {
    els.hubUrlInput.value = LOCALHOST_HUB_URL;
    els.settingsError.hidden = true;
    syncPresetActiveState();
  });

  els.settingsForm.addEventListener("submit", handleSaveSettings);

  els.hubIframe.addEventListener("load", onHubIframeLoad);

  window.addEventListener("message", async (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") {
      return;
    }

    // Messages from content.js parent shell
    if (event.source === window.parent) {
      if (data.type === "ext:context-update") {
        applyContextUpdate(data);
        return;
      }
      if (data.type === "ext:width-state") {
        state.isWide = Boolean(data.isWide);
        renderWidthToggle();
        return;
      }
      if (data.type === "chess-hub:set-username" && data.username) {
        postUsernameToHub(data.username);
        return;
      }
    }

    // Messages from the embedded Chess Hub iframe
    if (event.source === els.hubIframe.contentWindow) {
      const hubOrigin = getOrigin(state.hubUrl);
      if (hubOrigin && event.origin !== hubOrigin) {
        return;
      }
      if (
        data.type === "chess-hub:lang-changed" &&
        (data.lang === "en" || data.lang === "tr")
      ) {
        if (state.lang !== data.lang) {
          state.lang = data.lang;
          applyTranslations();
        }
        try {
          await chrome.storage.local.set({ ext_lang: data.lang });
        } catch {
          // Non-fatal storage error.
        }
      }
    }
  });
}

async function init() {
  bindEvents();

  let stored = {};
  try {
    stored = await chrome.storage.local.get(["hub_url", "ext_lang"]);
  } catch {
    stored = {};
  }

  const savedHubUrl = normalizeHubUrl(stored.hub_url);
  if (savedHubUrl) {
    state.hubUrl = savedHubUrl;
  }

  if (stored.ext_lang === "en" || stored.ext_lang === "tr") {
    state.lang = stored.ext_lang;
  }

  els.hubUrlInput.value = state.hubUrl;
  syncPresetActiveState();
  applyTranslations();

  // Notify content.js we are ready to receive the live tab context.
  postToHost({ type: "ext:frame-ready" });
}

init();
