(() => {
  "use strict";

  const LANG_STORAGE_KEY = "chess_hub_lang";
  const USERNAME_STORAGE_KEY = "chess_hub_username";
  const SUMMARIES_STORAGE_KEY = "chess_hub_summaries";
  const DEFAULT_LANG = "en";
  const VALID_LANGS = new Set(["en", "tr"]);

  const MSG_SET_LANG = "chess-hub:set-lang";
  const MSG_LANG_CHANGED = "chess-hub:lang-changed";
  const MSG_SET_USERNAME = "chess-hub:set-username";
  const MSG_USERNAME_CHANGED = "chess-hub:username-changed";
  const MSG_MODULE_SUMMARY = "chess-hub:module-summary";
  const VALID_USERNAME_RE = /^[a-zA-Z0-9_-]{2,40}$/;

  const MODULES = {
    opening: {
      id: "opening",
      order: 0,
      route: "#/opening",
      src: "./modules/opening/index.html",
      slotId: "slot-opening",
      titleKey: "cards.opening.title",
    },
    "time-economy": {
      id: "time-economy",
      order: 1,
      route: "#/time-economy",
      src: "./modules/time-economy/index.html",
      slotId: "slot-time-economy",
      titleKey: "cards.timeEconomy.title",
    },
    endgame: {
      id: "endgame",
      order: 2,
      route: "#/endgame",
      src: "./modules/endgame/index.html",
      slotId: "slot-endgame",
      titleKey: "cards.endgame.title",
    },
  };

  const I18N = {
    en: {
      "nav.back": "Back to Hub",
      "nav.opening": "Opening",
      "nav.timeEconomy": "Time Economy",
      "nav.endgame": "Endgame",
      "hero.title": "Chess Hub",
      "hero.subtitle":
        "Explore your opening repertoire, clock management habits, and endgame conversion directly in your browser.",
      "cards.opening.title": "Opening Profile",
      "cards.opening.desc":
        "See which openings win or lose you the most points as White and Black, broken down by time control and weak lines.",
      "cards.timeEconomy.title": "Time Economy",
      "cards.timeEconomy.desc":
        "Discover whether you spend too much time on easy moves or rush critical positions, and spot the clock ranges where blunders spike.",
      "cards.endgame.title": "Endgame Analyzer",
      "cards.endgame.desc":
        "Classify your endgame types (Rook, Pawn, Minor Piece, Queen) and discover which conversions leak rating points the most.",
      "cards.cta": "Open Module",
      "stage.loading": "Loading module...",
      "doc.title": "Chess Hub",
      "summary.button": "Summary",
      "summary.title": "One-Glance Summary",
      "summary.player": "Player",
      "summary.copy": "Copy Summary",
      "summary.copied": "Copied!",
      "summary.downloadPng": "Download PNG",
      "summary.clear": "Clear",
      "summary.emptySubtitle": "Run an analysis in any module to build your summary card.",
      "summary.emptyHint": "Not analyzed yet. Run this module to include it in your summary card.",
      "summary.openModule": "Open module",
      "summary.games": "games",
      "summary.opening.best": "Best Opening",
      "summary.opening.weak": "Biggest Leak",
      "summary.time.allocation": "Allocation Score",
      "summary.time.riskiest": "Riskiest Clock Range",
      "summary.time.blunders": "Blunder Rate",
      "summary.endgame.strongest": "Strongest Type",
      "summary.endgame.leak": "Biggest Leak",
      "ext.button": "Extension",
      "ext.title": "Chess Hub Browser Extension",
      "ext.compat": "Chrome · Opera · Edge · Brave",
      "ext.desc":
        "Adds a floating right-edge tab on Chess.com and Lichess home & profile pages to launch Chess Hub instantly. Includes an automatic Fair-Play lock that hides the drawer during live games and puzzles.",
      "ext.step1": "Download and extract the ZIP archive to a folder.",
      "ext.step2":
        "Open chrome://extensions (or opera://extensions, edge://extensions) and enable Developer mode.",
      "ext.step3": "Click Load unpacked and select the extracted folder.",
      "ext.download": "Download Extension (.zip)",
      "ext.versionNote": "v1.2.0 · Local install",
    },
    tr: {
      "nav.back": "Hub'a Dön",
      "nav.opening": "Açılış",
      "nav.timeEconomy": "Zaman Ekonomisi",
      "nav.endgame": "Oyunsonu",
      "hero.title": "Chess Hub",
      "hero.subtitle":
        "Açılış repertuvarını, zaman yönetimi alışkanlıklarını ve oyunsonu dönüşümlerini doğrudan tarayıcında keşfet.",
      "cards.opening.title": "Açılış Profili",
      "cards.opening.desc":
        "Beyaz ve Siyah ile hangi açılışların sana en çok puan kazandırdığını veya kaybettirdiğini, tempo dağılımları ve zayıf varyantlarla gör.",
      "cards.timeEconomy.title": "Zaman Ekonomisi",
      "cards.timeEconomy.desc":
        "Kolay hamlelerde gereksiz vakit harcayıp harcamadığını veya kritik anlarda acele edip etmediğini keşfet; hataların arttığı süre aralıklarını gör.",
      "cards.endgame.title": "Oyunsonu Analizörü",
      "cards.endgame.desc":
        "Oyunsonu tiplerini (Kale, Piyon, Hafif Alet, Vezir) sınıflandır ve en çok puan kaybettiğin dönüşümleri keşfet.",
      "cards.cta": "Modülü Aç",
      "stage.loading": "Modül yükleniyor...",
      "doc.title": "Chess Hub",
      "summary.button": "Özet",
      "summary.title": "Tek Bakışta Özet",
      "summary.player": "Oyuncu",
      "summary.copy": "Özeti Kopyala",
      "summary.copied": "Kopyalandı!",
      "summary.downloadPng": "PNG İndir",
      "summary.clear": "Temizle",
      "summary.emptySubtitle": "Özet kartını oluşturmak için herhangi bir modülde analiz yap.",
      "summary.emptyHint": "Henüz analiz edilmedi. Özet kartına eklemek için bu modülü çalıştır.",
      "summary.openModule": "Modülü aç",
      "summary.games": "maç",
      "summary.opening.best": "En İyi Açılış",
      "summary.opening.weak": "En Büyük Kayıp",
      "summary.time.allocation": "Dağılım Skoru",
      "summary.time.riskiest": "En Riskli Süre",
      "summary.time.blunders": "Büyük Hata Oranı",
      "summary.endgame.strongest": "En Güçlü Tip",
      "summary.endgame.leak": "En Büyük Kayıp",
      "ext.button": "Eklenti",
      "ext.title": "Chess Hub Tarayıcı Eklentisi",
      "ext.compat": "Chrome · Opera · Edge · Brave",
      "ext.desc":
        "Chess.com ve Lichess ana sayfa ile profil sayfalarında sağ kenarda yüzen bir sekme ekleyerek Chess Hub'ı anında açmanı sağlar. Canlı maçlarda ve bulmacalarda çekmeceyi gizleyen otomatik Adil Oyun kilidi içerir.",
      "ext.step1": "ZIP arşivini indirip bir klasöre çıkart.",
      "ext.step2":
        "chrome://extensions (veya opera://extensions, edge://extensions) adresini açıp Geliştirici modunu etkinleştir.",
      "ext.step3": "Paketlenmemiş öğe yükle (Load unpacked) seçeneğine tıklayıp çıkarttığın klasörü seç.",
      "ext.download": "Eklentiyi İndir (.zip)",
      "ext.versionNote": "v1.2.0 · Yerel kurulum",
    },
  };

  /** @type {Map<string, HTMLIFrameElement>} */
  const loadedIframes = new Map();
  /** @type {Set<string>} */
  const readyIframes = new Set();
  /** @type {Map<string, number>} */
  const slotCleanupTimers = new Map();

  let currentLang = readStoredLang();
  let currentUsername = readStoredUsername();
  let summaries = readStoredSummaries();
  let activeModuleId = null;
  let switcherThumbInitialized = false;
  let langThumbsInitialized = false;
  let copyFeedbackTimer = null;

  const moduleBarEl = document.getElementById("module-bar");
  const moduleSwitcherEl = document.getElementById("module-switcher");
  const switcherThumbEl = moduleSwitcherEl
    ? moduleSwitcherEl.querySelector(".switcher-thumb")
    : null;
  const moduleStageEl = document.getElementById("module-stage");
  const stageLoaderEl = document.getElementById("stage-loader");
  const switcherPills = Array.from(document.querySelectorAll(".switcher-pill"));
  const langToggles = Array.from(document.querySelectorAll(".lang-toggle"));
  const langButtons = Array.from(document.querySelectorAll(".lang-btn"));

  const summaryModalEl = document.getElementById("summary-modal");
  const summaryGridEl = document.getElementById("summary-grid");
  const summaryPlayerLabelEl = document.getElementById("summary-player-label");
  const summaryCopyBtn = document.getElementById("summary-copy-btn");
  const summaryCopyLabelEl = document.getElementById("summary-copy-label");
  const summaryPngBtn = document.getElementById("summary-png-btn");
  const summaryClearBtn = document.getElementById("summary-clear-btn");
  const summaryBadges = Array.from(document.querySelectorAll("[data-summary-count]"));
  const summaryOpenButtons = Array.from(document.querySelectorAll("[data-open-summary]"));
  const summaryCloseButtons = Array.from(document.querySelectorAll("[data-close-summary]"));
  const extensionModalEl = document.getElementById("extension-modal");
  const extensionOpenButtons = Array.from(document.querySelectorAll("[data-open-extension]"));
  const extensionCloseButtons = Array.from(document.querySelectorAll("[data-close-extension]"));

  const reducedMotionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  function syncBarHeight() {
    if (!moduleBarEl) {
      return;
    }
    const rect = moduleBarEl.getBoundingClientRect();
    if (rect.height > 0) {
      document.documentElement.style.setProperty("--bar-height", `${Math.ceil(rect.height)}px`);
    }
  }

  function prefersReducedMotion() {
    return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function positionThumb(container, thumb, activeItem, { instant = false } = {}) {
    if (!container || !thumb) {
      return false;
    }
    if (!activeItem) {
      thumb.style.opacity = "0";
      return false;
    }

    const width = activeItem.offsetWidth;
    const left = activeItem.offsetLeft;
    if (width <= 0) {
      return false;
    }

    if (instant || prefersReducedMotion()) {
      container.classList.add("is-thumb-instant");
      thumb.style.width = `${width}px`;
      thumb.style.transform = `translate3d(${left}px, 0, 0)`;
      thumb.style.opacity = "1";
      void thumb.offsetWidth;
      requestAnimationFrame(() => {
        container.classList.remove("is-thumb-instant");
      });
    } else {
      thumb.style.width = `${width}px`;
      thumb.style.transform = `translate3d(${left}px, 0, 0)`;
      thumb.style.opacity = "1";
    }
    return true;
  }

  function updateSwitcherThumb({ instant = false } = {}) {
    if (!moduleSwitcherEl || !switcherThumbEl || !activeModuleId) {
      if (switcherThumbEl) {
        switcherThumbEl.style.opacity = "0";
      }
      return;
    }
    const activePill = switcherPills.find(
      (pill) => pill.getAttribute("data-module-id") === activeModuleId
    );
    const placed = positionThumb(moduleSwitcherEl, switcherThumbEl, activePill, {
      instant: instant || !switcherThumbInitialized,
    });
    if (placed) {
      switcherThumbInitialized = true;
    }
  }

  function updateLangThumbs({ instant = false } = {}) {
    let anyPlaced = false;
    for (const toggle of langToggles) {
      const thumb = toggle.querySelector(".lang-thumb");
      const activeBtn = toggle.querySelector(".lang-btn.is-active");
      const placed = positionThumb(toggle, thumb, activeBtn, {
        instant: instant || !langThumbsInitialized,
      });
      if (placed) {
        anyPlaced = true;
      }
    }
    if (anyPlaced) {
      langThumbsInitialized = true;
    }
  }

  function readStoredLang() {
    try {
      const value = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (value && VALID_LANGS.has(value)) {
        return value;
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }
    return DEFAULT_LANG;
  }

  function writeStoredLang(lang) {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }
  }

  function readStoredUsername() {
    try {
      const value = window.localStorage.getItem(USERNAME_STORAGE_KEY);
      return typeof value === "string" ? value.trim() : "";
    } catch {
      return "";
    }
  }

  function writeStoredUsername(username) {
    try {
      if (username) {
        window.localStorage.setItem(USERNAME_STORAGE_KEY, username);
      } else {
        window.localStorage.removeItem(USERNAME_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }
  }

  function readStoredSummaries() {
    try {
      const raw = window.localStorage.getItem(SUMMARIES_STORAGE_KEY);
      if (!raw) {
        return {};
      }
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeStoredSummaries(next) {
    try {
      if (Object.keys(next).length > 0) {
        window.localStorage.setItem(SUMMARIES_STORAGE_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(SUMMARIES_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }
  }

  function getPostMessageTargetOrigin() {
    const origin = window.location.origin;
    if (!origin || origin === "null") {
      return "*";
    }
    return origin;
  }

  function translate(key, lang = currentLang) {
    const dict = I18N[lang] || I18N[DEFAULT_LANG];
    return dict[key] || I18N[DEFAULT_LANG][key] || key;
  }

  function updateDocumentTitle() {
    const base = translate("doc.title");
    if (activeModuleId && MODULES[activeModuleId]) {
      document.title = `${translate(MODULES[activeModuleId].titleKey)} — ${base}`;
    } else {
      document.title = base;
    }
  }

  function applyLanguageToUI(lang) {
    document.documentElement.lang = lang;

    const nodes = document.querySelectorAll("[data-i18n]");
    for (const node of nodes) {
      const key = node.getAttribute("data-i18n");
      if (key) {
        node.textContent = translate(key, lang);
      }
    }

    for (const btn of langButtons) {
      const isMatch = btn.getAttribute("data-lang") === lang;
      btn.classList.toggle("is-active", isMatch);
      btn.setAttribute("aria-pressed", String(isMatch));
    }

    updateDocumentTitle();
    updateLangThumbs();
    renderSummaryUI();
    requestAnimationFrame(() => {
      syncBarHeight();
      updateSwitcherThumb();
      updateLangThumbs();
    });
  }

  function postMessageToIframe(iframe, payload) {
    if (!iframe || !iframe.contentWindow) {
      return;
    }
    try {
      iframe.contentWindow.postMessage(payload, getPostMessageTargetOrigin());
    } catch {
      // Ignore transient cross-frame posting errors during frame navigation.
    }
  }

  function postLangToIframe(iframe, lang) {
    postMessageToIframe(iframe, { type: MSG_SET_LANG, lang });
  }

  function postUsernameToIframe(iframe, username) {
    if (!username) {
      return;
    }
    postMessageToIframe(iframe, { type: MSG_SET_USERNAME, username });
  }

  function broadcastLang(lang, excludeWindow = null) {
    for (const iframe of loadedIframes.values()) {
      if (excludeWindow && iframe.contentWindow === excludeWindow) {
        continue;
      }
      postLangToIframe(iframe, lang);
    }
  }

  function broadcastUsername(username, excludeWindow = null) {
    if (!username) {
      return;
    }
    for (const iframe of loadedIframes.values()) {
      if (excludeWindow && iframe.contentWindow === excludeWindow) {
        continue;
      }
      postUsernameToIframe(iframe, username);
    }
  }

  function setUsername(rawUsername, { broadcast = true, excludeWindow = null } = {}) {
    if (typeof rawUsername !== "string") {
      return;
    }
    const cleaned = rawUsername.trim();
    if (!cleaned) {
      return;
    }
    currentUsername = cleaned;
    writeStoredUsername(cleaned);
    if (broadcast) {
      broadcastUsername(cleaned, excludeWindow);
    }
    renderSummaryUI();
  }

  function setLanguage(lang, { broadcast = true, excludeWindow = null } = {}) {
    if (!VALID_LANGS.has(lang)) {
      return;
    }
    currentLang = lang;
    writeStoredLang(lang);
    applyLanguageToUI(lang);
    if (broadcast) {
      broadcastLang(lang, excludeWindow);
    }
  }

  function parseRoute(hashValue) {
    const normalized = (hashValue || "").replace(/^#/, "").trim().toLowerCase();
    const cleaned = normalized.replace(/\/+$/, "");

    if (cleaned === "" || cleaned === "/") {
      return null;
    }
    if (cleaned === "/opening") {
      return "opening";
    }
    if (cleaned === "/time-economy") {
      return "time-economy";
    }
    if (cleaned === "/endgame") {
      return "endgame";
    }
    return null;
  }

  function updateLoaderVisibility() {
    if (!stageLoaderEl) {
      return;
    }
    const show = Boolean(activeModuleId) && !readyIframes.has(activeModuleId);
    stageLoaderEl.classList.toggle("is-visible", show);
    stageLoaderEl.setAttribute("aria-hidden", String(!show));
  }

  function ensureModuleIframe(moduleId) {
    const existing = loadedIframes.get(moduleId);
    if (existing) {
      return existing;
    }

    const config = MODULES[moduleId];
    const slot = document.getElementById(config.slotId);
    if (!slot) {
      return null;
    }

    const iframe = document.createElement("iframe");
    iframe.className = "module-iframe";
    iframe.src = config.src;
    iframe.title = translate(config.titleKey);
    iframe.loading = "eager";
    iframe.allow = "clipboard-read; clipboard-write";

    iframe.addEventListener("load", () => {
      readyIframes.add(moduleId);
      postLangToIframe(iframe, currentLang);
      if (currentUsername) {
        postUsernameToIframe(iframe, currentUsername);
      }
      if (activeModuleId === moduleId) {
        updateLoaderVisibility();
      }
    });

    loadedIframes.set(moduleId, iframe);
    slot.appendChild(iframe);
    return iframe;
  }

  function clearSlotTransitionClasses(slot) {
    slot.classList.remove(
      "no-transition",
      "is-enter-from-right",
      "is-enter-from-left",
      "is-leaving-left",
      "is-leaving-right"
    );
  }

  function scheduleSlotCleanup(moduleId, slot) {
    const existingTimer = slotCleanupTimers.get(moduleId);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
    }
    const timer = window.setTimeout(() => {
      slotCleanupTimers.delete(moduleId);
      if (activeModuleId !== moduleId) {
        clearSlotTransitionClasses(slot);
      }
    }, 360);
    slotCleanupTimers.set(moduleId, timer);
  }

  function renderRoute(moduleId) {
    const prevModuleId = activeModuleId;
    const wasModuleView = Boolean(prevModuleId && MODULES[prevModuleId]);
    const isModuleView = Boolean(moduleId && MODULES[moduleId]);
    const isModuleSwitch = wasModuleView && isModuleView && prevModuleId !== moduleId;

    activeModuleId = moduleId;

    document.body.classList.toggle("view-module", isModuleView);
    document.body.classList.toggle("view-landing", !isModuleView);

    if (moduleBarEl) {
      moduleBarEl.setAttribute("aria-hidden", String(!isModuleView));
    }
    if (moduleStageEl) {
      moduleStageEl.setAttribute("aria-hidden", String(!isModuleView));
    }

    for (const pill of switcherPills) {
      const isCurrent = pill.getAttribute("data-module-id") === moduleId;
      pill.classList.toggle("is-active", isCurrent);
      if (isCurrent) {
        pill.setAttribute("aria-current", "page");
      } else {
        pill.removeAttribute("aria-current");
      }
    }

    const direction = isModuleSwitch
      ? MODULES[moduleId].order > MODULES[prevModuleId].order
        ? 1
        : -1
      : 0;

    for (const config of Object.values(MODULES)) {
      const slot = document.getElementById(config.slotId);
      if (!slot) {
        continue;
      }

      const pendingTimer = slotCleanupTimers.get(config.id);
      if (pendingTimer) {
        window.clearTimeout(pendingTimer);
        slotCleanupTimers.delete(config.id);
      }

      if (config.id === moduleId) {
        if (isModuleSwitch && !prefersReducedMotion()) {
          clearSlotTransitionClasses(slot);
          slot.classList.add(
            "no-transition",
            direction > 0 ? "is-enter-from-right" : "is-enter-from-left"
          );
          void slot.offsetWidth;
          slot.classList.remove("no-transition");
          slot.classList.add("is-active");
          slot.classList.remove("is-enter-from-right", "is-enter-from-left");
        } else {
          clearSlotTransitionClasses(slot);
          slot.classList.add("is-active");
        }
      } else if (isModuleSwitch && config.id === prevModuleId && !prefersReducedMotion()) {
        clearSlotTransitionClasses(slot);
        slot.classList.remove("is-active");
        slot.classList.add(direction > 0 ? "is-leaving-left" : "is-leaving-right");
        scheduleSlotCleanup(config.id, slot);
      } else {
        clearSlotTransitionClasses(slot);
        slot.classList.remove("is-active");
      }
    }

    if (isModuleView) {
      const iframe = ensureModuleIframe(moduleId);
      if (iframe && readyIframes.has(moduleId)) {
        postLangToIframe(iframe, currentLang);
        if (currentUsername) {
          postUsernameToIframe(iframe, currentUsername);
        }
      }
      updateLoaderVisibility();
      syncBarHeight();
      updateSwitcherThumb({ instant: !wasModuleView });
      updateLangThumbs({ instant: !wasModuleView });
      requestAnimationFrame(() => {
        syncBarHeight();
        updateSwitcherThumb({ instant: !wasModuleView });
      });
    } else {
      if (stageLoaderEl) {
        stageLoaderEl.classList.remove("is-visible");
        stageLoaderEl.setAttribute("aria-hidden", "true");
      }
      switcherThumbInitialized = false;
      updateLangThumbs({ instant: true });
    }

    updateDocumentTitle();
  }

  /* ------------------------------------------------------------------------
     One-Glance Summary Card Modal + Copy Text + Canvas PNG Export
     ------------------------------------------------------------------------ */
  function formatMetricValue(val) {
    if (val === null || val === undefined || val === "") {
      return "—";
    }
    return String(val);
  }

  function formatSummaryRows(moduleId, data) {
    if (!data || typeof data !== "object") {
      return [];
    }
    if (moduleId === "opening") {
      const bestParts = [data.bestName, data.bestScore].filter((v) => v !== undefined && v !== null && v !== "");
      const weakParts = [data.weakName, data.weakLoss].filter((v) => v !== undefined && v !== null && v !== "");
      return [
        {
          label: translate("summary.opening.best"),
          value: bestParts.length ? bestParts.join(" · ") : "—",
          tone: "win",
        },
        {
          label: translate("summary.opening.weak"),
          value: weakParts.length ? weakParts.join(" · ") : "—",
          tone: "loss",
        },
      ];
    }
    if (moduleId === "time-economy") {
      const blunder =
        data.blunderRatePct !== undefined && data.blunderRatePct !== null && data.blunderRatePct !== ""
          ? String(data.blunderRatePct).endsWith("%")
            ? String(data.blunderRatePct)
            : `${data.blunderRatePct}%`
          : "—";
      return [
        {
          label: translate("summary.time.allocation"),
          value: formatMetricValue(data.allocationScore),
          tone: "neutral",
        },
        {
          label: translate("summary.time.riskiest"),
          value: formatMetricValue(data.riskiestBin),
          tone: "loss",
        },
        {
          label: translate("summary.time.blunders"),
          value: blunder,
          tone: "neutral",
        },
      ];
    }
    if (moduleId === "endgame") {
      const strongParts = [data.strongestTheme, data.strongestRate].filter((v) => v !== undefined && v !== null && v !== "");
      const leakParts = [data.biggestLeak, data.leakDetail].filter((v) => v !== undefined && v !== null && v !== "");
      return [
        {
          label: translate("summary.endgame.strongest"),
          value: strongParts.length ? strongParts.join(" · ") : "—",
          tone: "win",
        },
        {
          label: translate("summary.endgame.leak"),
          value: leakParts.length ? leakParts.join(" · ") : "—",
          tone: "loss",
        },
      ];
    }
    return [];
  }

  function getSummaryPlayerName() {
    if (currentUsername) {
      return currentUsername;
    }
    for (const id of Object.keys(MODULES)) {
      const entry = summaries[id];
      if (entry && typeof entry.username === "string" && entry.username.trim()) {
        return entry.username.trim();
      }
    }
    return "";
  }

  function getAvailableSummaryCount() {
    return Object.keys(MODULES).filter((id) => Boolean(summaries[id])).length;
  }

  function renderSummaryUI() {
    const count = getAvailableSummaryCount();

    for (const badge of summaryBadges) {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    }

    const playerName = getSummaryPlayerName();
    if (summaryPlayerLabelEl) {
      if (count === 0) {
        summaryPlayerLabelEl.textContent = translate("summary.emptySubtitle");
        summaryPlayerLabelEl.classList.add("is-empty");
        summaryPlayerLabelEl.hidden = false;
      } else if (playerName) {
        summaryPlayerLabelEl.textContent = `${translate("summary.player")}: ${playerName}`;
        summaryPlayerLabelEl.classList.remove("is-empty");
        summaryPlayerLabelEl.hidden = false;
      } else {
        summaryPlayerLabelEl.textContent = "";
        summaryPlayerLabelEl.classList.remove("is-empty");
        summaryPlayerLabelEl.hidden = true;
      }
    }

    const isEmpty = count === 0;
    for (const btn of [summaryCopyBtn, summaryPngBtn, summaryClearBtn]) {
      if (!btn) {
        continue;
      }
      btn.disabled = isEmpty;
      if (isEmpty) {
        btn.setAttribute("aria-disabled", "true");
      } else {
        btn.removeAttribute("aria-disabled");
      }
    }

    if (!summaryGridEl) {
      return;
    }
    summaryGridEl.innerHTML = "";

    for (const config of Object.values(MODULES)) {
      const card = document.createElement("article");
      card.className = "summary-card";

      const head = document.createElement("div");
      head.className = "summary-card__head";

      const title = document.createElement("h3");
      title.className = "summary-card__title";
      title.textContent = translate(config.titleKey);
      head.appendChild(title);

      const entry = summaries[config.id];
      if (entry && entry.gamesCount !== undefined && entry.gamesCount !== null && entry.gamesCount !== "") {
        const gamesPill = document.createElement("span");
        gamesPill.className = "summary-card__games";
        gamesPill.textContent = `${entry.gamesCount} ${translate("summary.games")}`;
        head.appendChild(gamesPill);
      }
      card.appendChild(head);

      if (entry) {
        const statsWrap = document.createElement("div");
        statsWrap.className = "summary-stats";
        for (const row of formatSummaryRows(config.id, entry)) {
          const stat = document.createElement("div");
          stat.className = "summary-stat";

          const lbl = document.createElement("span");
          lbl.className = "summary-stat__label";
          lbl.textContent = row.label;

          const val = document.createElement("span");
          val.className = "summary-stat__value";
          if (row.tone === "win") {
            val.classList.add("summary-stat__value--win");
          } else if (row.tone === "loss") {
            val.classList.add("summary-stat__value--loss");
          }
          val.textContent = row.value;

          stat.appendChild(lbl);
          stat.appendChild(val);
          statsWrap.appendChild(stat);
        }
        card.appendChild(statsWrap);
      } else {
        const empty = document.createElement("div");
        empty.className = "summary-empty";

        const hint = document.createElement("p");
        hint.style.margin = "0";
        hint.textContent = translate("summary.emptyHint");

        const link = document.createElement("a");
        link.className = "summary-empty-link";
        link.href = config.route;
        link.textContent = `${translate("summary.openModule")} →`;
        link.addEventListener("click", () => {
          closeSummaryModal();
        });

        empty.appendChild(hint);
        empty.appendChild(link);
        card.appendChild(empty);
      }

      summaryGridEl.appendChild(card);
    }
  }

  function openSummaryModal() {
    if (!summaryModalEl) {
      return;
    }
    renderSummaryUI();
    summaryModalEl.hidden = false;
  }

  function closeSummaryModal() {
    if (!summaryModalEl) {
      return;
    }
    summaryModalEl.hidden = true;
  }

  function openExtensionModal() {
    if (!extensionModalEl) {
      return;
    }
    extensionModalEl.hidden = false;
  }

  function closeExtensionModal() {
    if (!extensionModalEl) {
      return;
    }
    extensionModalEl.hidden = true;
  }

  function buildSummaryPlainText() {
    const player = getSummaryPlayerName();
    const lines = [player ? `Chess Hub — ${player}` : "Chess Hub"];
    lines.push("────────────────────────");

    for (const config of Object.values(MODULES)) {
      const entry = summaries[config.id];
      const header = translate(config.titleKey);
      if (!entry) {
        lines.push(`${header}: —`);
        continue;
      }
      const gamesSuffix =
        entry.gamesCount !== undefined && entry.gamesCount !== null && entry.gamesCount !== ""
          ? ` (${entry.gamesCount} ${translate("summary.games")})`
          : "";
      lines.push(`${header}${gamesSuffix}`);
      for (const row of formatSummaryRows(config.id, entry)) {
        lines.push(`  • ${row.label}: ${row.value}`);
      }
    }
    return lines.join("\n");
  }

  async function copySummaryText() {
    const text = buildSummaryPlainText();
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        // Ignore fallback copy failure.
      }
      document.body.removeChild(ta);
    }

    if (summaryCopyLabelEl) {
      summaryCopyLabelEl.textContent = translate("summary.copied");
      if (copyFeedbackTimer) {
        window.clearTimeout(copyFeedbackTimer);
      }
      copyFeedbackTimer = window.setTimeout(() => {
        summaryCopyLabelEl.textContent = translate("summary.copy");
        copyFeedbackTimer = null;
      }, 1800);
    }
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
    const words = String(text).split(/\s+/);
    let line = "";
    let lineIndex = 0;

    for (let i = 0; i < words.length; i += 1) {
      const testLine = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(testLine).width > maxWidth && line) {
        lineIndex += 1;
        if (lineIndex >= maxLines) {
          let clipped = line;
          while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
            clipped = clipped.slice(0, -1);
          }
          ctx.fillText(`${clipped}…`, x, y);
          return y + lineHeight;
        }
        ctx.fillText(line, x, y);
        line = words[i];
        y += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
    }
    return y;
  }

  function downloadSummaryPng() {
    const width = 1200;
    const height = 630;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, "#0a0d18");
    bgGrad.addColorStop(0.55, "#11162c");
    bgGrad.addColorStop(1, "#0b1022");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle aurora radial glows
    const glow1 = ctx.createRadialGradient(220, 90, 20, 220, 90, 420);
    glow1.addColorStop(0, "rgba(124, 109, 240, 0.30)");
    glow1.addColorStop(1, "rgba(124, 109, 240, 0)");
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, width, height);

    const glow2 = ctx.createRadialGradient(1020, 560, 20, 1020, 560, 400);
    glow2.addColorStop(0, "rgba(92, 141, 255, 0.25)");
    glow2.addColorStop(1, "rgba(92, 141, 255, 0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, width, height);

    // Subtle frame border
    drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 28);
    ctx.strokeStyle = "rgba(132, 144, 214, 0.24)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Header text
    ctx.fillStyle = "#eef1ff";
    ctx.font = '700 44px Georgia, "Times New Roman", serif';
    ctx.fillText("Chess Hub", 68, 104);

    const playerName = getSummaryPlayerName();
    ctx.fillStyle = "#9aa6cc";
    ctx.font = '500 22px Inter, system-ui, -apple-system, sans-serif';
    const subtitle = playerName
      ? `${translate("summary.title")}  ·  ${playerName}`
      : translate("summary.title");
    ctx.fillText(subtitle, 68, 142);

    // Accent divider line
    const lineGrad = ctx.createLinearGradient(68, 0, width - 68, 0);
    lineGrad.addColorStop(0, "#7c6df0");
    lineGrad.addColorStop(0.5, "#5c8dff");
    lineGrad.addColorStop(1, "rgba(92, 141, 255, 0.15)");
    ctx.fillStyle = lineGrad;
    ctx.fillRect(68, 168, width - 136, 2);

    // 3 Module Cards
    const modulesList = Object.values(MODULES);
    const gap = 24;
    const cardW = (width - 136 - gap * 2) / 3;
    const cardH = 340;
    const cardY = 204;

    modulesList.forEach((config, idx) => {
      const cardX = 68 + idx * (cardW + gap);
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
      ctx.fillStyle = "rgba(17, 21, 38, 0.84)";
      ctx.fill();
      ctx.strokeStyle = "rgba(132, 144, 214, 0.24)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#eef1ff";
      ctx.font = '600 24px Georgia, "Times New Roman", serif';
      ctx.fillText(translate(config.titleKey), cardX + 24, cardY + 48);

      const entry = summaries[config.id];
      if (!entry) {
        ctx.fillStyle = "#7d8ab3";
        ctx.font = '400 17px Inter, system-ui, -apple-system, sans-serif';
        drawWrappedText(ctx, translate("summary.emptyHint"), cardX + 24, cardY + 104, cardW - 48, 26, 4);
        return;
      }

      if (entry.gamesCount !== undefined && entry.gamesCount !== null && entry.gamesCount !== "") {
        ctx.fillStyle = "#b7c4ff";
        ctx.font = '600 14px Inter, system-ui, -apple-system, sans-serif';
        ctx.fillText(`${entry.gamesCount} ${translate("summary.games")}`, cardX + 24, cardY + 76);
      }

      let cursorY = cardY + 124;
      for (const row of formatSummaryRows(config.id, entry)) {
        ctx.fillStyle = "#9aa6cc";
        ctx.font = '600 12px Inter, system-ui, -apple-system, sans-serif';
        ctx.fillText(row.label.toUpperCase(), cardX + 24, cursorY);

        cursorY += 24;
        ctx.fillStyle = row.tone === "win" ? "#34d399" : row.tone === "loss" ? "#f87171" : "#eef1ff";
        ctx.font = '600 19px Inter, system-ui, -apple-system, sans-serif';
        cursorY = drawWrappedText(ctx, row.value, cardX + 24, cursorY, cardW - 48, 24, 2);
        cursorY += 18;
      }
    });

    // Footer mark
    ctx.fillStyle = "#7e8ab3";
    ctx.font = '500 14px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = "left";
    ctx.fillText("chess-hub", 68, height - 48);
    ctx.textAlign = "right";
    ctx.fillStyle = "#9aa6cc";
    ctx.fillText("ahmetakif-dev.github.io/chess-hub", width - 68, height - 48);
    ctx.textAlign = "left";

    const link = document.createElement("a");
    link.download = "chess-hub-summary.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function clearSummaries() {
    summaries = {};
    writeStoredSummaries(summaries);
    renderSummaryUI();
  }

  function handleWindowMessage(event) {
    const data = event.data;
    if (!data || typeof data !== "object") {
      return;
    }

    // Accept username pushed by an extension/host parent window (e.g. Side Panel).
    if (
      data.type === MSG_SET_USERNAME &&
      window.parent &&
      window.parent !== window &&
      event.source === window.parent
    ) {
      const candidate = typeof data.username === "string" ? data.username.trim() : "";
      if (VALID_USERNAME_RE.test(candidate)) {
        setUsername(candidate, { broadcast: true });
      }
      return;
    }

    const expectedOrigin = window.location.origin;
    if (
      expectedOrigin &&
      expectedOrigin !== "null" &&
      event.origin !== expectedOrigin &&
      event.origin !== "null"
    ) {
      return;
    }

    const isFromKnownIframe = Array.from(loadedIframes.values()).some(
      (iframe) => iframe.contentWindow === event.source
    );
    if (!isFromKnownIframe) {
      return;
    }

    if (data.type === MSG_LANG_CHANGED) {
      const nextLang = data.lang;
      if (VALID_LANGS.has(nextLang) && nextLang !== currentLang) {
        setLanguage(nextLang, { broadcast: true, excludeWindow: event.source });
      }
      return;
    }

    if (data.type === MSG_USERNAME_CHANGED) {
      setUsername(data.username, { broadcast: true, excludeWindow: event.source });
      return;
    }

    if (data.type === MSG_MODULE_SUMMARY) {
      const { moduleId, username, summary } = data;
      if (!MODULES[moduleId] || !summary || typeof summary !== "object" || Array.isArray(summary)) {
        return;
      }
      const nextEntry = {
        ...summary,
        username:
          typeof username === "string" && username.trim()
            ? username.trim()
            : typeof summary.username === "string"
              ? summary.username.trim()
              : currentUsername,
        updatedAt: Date.now(),
      };
      summaries = {
        ...summaries,
        [moduleId]: nextEntry,
      };
      writeStoredSummaries(summaries);

      if (nextEntry.username && nextEntry.username !== currentUsername) {
        setUsername(nextEntry.username, { broadcast: true, excludeWindow: event.source });
      } else {
        renderSummaryUI();
      }
    }
  }

  function bindEvents() {
    window.addEventListener("hashchange", () => {
      renderRoute(parseRoute(window.location.hash));
    });

    window.addEventListener("message", handleWindowMessage);

    window.addEventListener("storage", (event) => {
      if (event.key === LANG_STORAGE_KEY && event.newValue && VALID_LANGS.has(event.newValue)) {
        if (event.newValue !== currentLang) {
          setLanguage(event.newValue, { broadcast: true });
        }
      } else if (event.key === USERNAME_STORAGE_KEY && typeof event.newValue === "string") {
        const cleaned = event.newValue.trim();
        if (cleaned && cleaned !== currentUsername) {
          currentUsername = cleaned;
          broadcastUsername(cleaned);
          renderSummaryUI();
        }
      } else if (event.key === SUMMARIES_STORAGE_KEY) {
        summaries = readStoredSummaries();
        renderSummaryUI();
      }
    });

    for (const btn of langButtons) {
      btn.addEventListener("click", () => {
        const lang = btn.getAttribute("data-lang");
        if (lang && lang !== currentLang) {
          setLanguage(lang, { broadcast: true });
        }
      });
    }

    for (const btn of summaryOpenButtons) {
      btn.addEventListener("click", openSummaryModal);
    }

    for (const btn of summaryCloseButtons) {
      btn.addEventListener("click", closeSummaryModal);
    }

    for (const btn of extensionOpenButtons) {
      btn.addEventListener("click", openExtensionModal);
    }

    for (const btn of extensionCloseButtons) {
      btn.addEventListener("click", closeExtensionModal);
    }

    if (summaryCopyBtn) {
      summaryCopyBtn.addEventListener("click", copySummaryText);
    }
    if (summaryPngBtn) {
      summaryPngBtn.addEventListener("click", downloadSummaryPng);
    }
    if (summaryClearBtn) {
      summaryClearBtn.addEventListener("click", clearSummaries);
    }

    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (extensionModalEl && !extensionModalEl.hidden) {
          closeExtensionModal();
        } else if (summaryModalEl && !summaryModalEl.hidden) {
          closeSummaryModal();
        }
      }
    });

    if (moduleSwitcherEl) {
      moduleSwitcherEl.addEventListener("scroll", () => {
        updateSwitcherThumb({ instant: true });
      });
    }

    const handleResize = () => {
      syncBarHeight();
      updateSwitcherThumb({ instant: true });
      updateLangThumbs({ instant: true });
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    if (typeof ResizeObserver === "function") {
      const resizeObserver = new ResizeObserver(handleResize);
      if (moduleBarEl) {
        resizeObserver.observe(moduleBarEl);
      }
      if (moduleSwitcherEl) {
        resizeObserver.observe(moduleSwitcherEl);
      }
      for (const toggle of langToggles) {
        resizeObserver.observe(toggle);
      }
    }

    if (document.fonts && typeof document.fonts.ready?.then === "function") {
      document.fonts.ready.then(handleResize);
    }
  }

  function applyQueryUsername() {
    try {
      const params = new URLSearchParams(window.location.search);
      const rawUser = params.get("user");
      if (typeof rawUser === "string") {
        const cleaned = rawUser.trim();
        if (VALID_USERNAME_RE.test(cleaned)) {
          currentUsername = cleaned;
          writeStoredUsername(cleaned);
        }
      }
    } catch {
      // Ignore URL parsing or storage errors.
    }
  }

  function init() {
    applyQueryUsername();
    applyLanguageToUI(currentLang);
    bindEvents();
    renderRoute(parseRoute(window.location.hash));
  }

  init();
})();
