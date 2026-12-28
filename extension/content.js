/**
 * Chess Hub - Content Script (Shadow DOM Floating Edge Tab & Overlay Drawer)
 *
 * Injects a Grammarly-style draggable floating tab on the right edge of
 * allowed Chess.com and Lichess home/profile pages. Clicking the tab slides
 * open a spacious, resizable overlay drawer hosting the CSP-safe
 * chrome-extension:// drawer_frame.html page.
 *
 * Works identically on Opera, Chrome, and Edge.
 */

const USERNAME_RE = /^[a-zA-Z0-9_-]{2,40}$/;

/**
 * Strict URL allowlist evaluator.
 *
 * Allowed:
 *  - Chess.com home/landing: https://www.chess.com/ or /home
 *  - Chess.com profile:      https://www.chess.com/member/<username>[/...]
 *  - Lichess home/landing:   https://lichess.org/
 *  - Lichess profile:        https://lichess.org/@/<username>[/...]
 *
 * Denied: all live games, play, puzzles, training, tournaments, TV, and other sites.
 *
 * @param {string | undefined | null} rawUrl
 * @returns {{ allowed: boolean, platform: "chess.com" | "lichess" | null, pageType: "home" | "profile" | null, username: string | null }}
 */
function evaluateUrl(rawUrl) {
  const denied = {
    allowed: false,
    platform: null,
    pageType: null,
    username: null,
  };

  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return denied;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return denied;
  }

  if (parsed.protocol !== "https:") {
    return denied;
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (host === "www.chess.com") {
    if (/^\/(?:home\/?)?$/i.test(path)) {
      return {
        allowed: true,
        platform: "chess.com",
        pageType: "home",
        username: null,
      };
    }

    const memberMatch = path.match(/^\/member\/([^/]+)(?:\/.*)?$/i);
    if (memberMatch) {
      let username;
      try {
        username = decodeURIComponent(memberMatch[1]);
      } catch {
        return denied;
      }
      if (USERNAME_RE.test(username)) {
        return {
          allowed: true,
          platform: "chess.com",
          pageType: "profile",
          username,
        };
      }
    }
    return denied;
  }

  if (host === "lichess.org") {
    if (path === "/") {
      return {
        allowed: true,
        platform: "lichess",
        pageType: "home",
        username: null,
      };
    }

    const profileMatch = path.match(/^\/@\/([^/]+)(?:\/.*)?$/);
    if (profileMatch) {
      let username;
      try {
        username = decodeURIComponent(profileMatch[1]);
      } catch {
        return denied;
      }
      if (USERNAME_RE.test(username)) {
        return {
          allowed: true,
          platform: "lichess",
          pageType: "profile",
          username,
        };
      }
    }
    return denied;
  }

  return denied;
}

if (typeof window !== "undefined" && typeof document !== "undefined" && typeof chrome !== "undefined" && chrome.runtime) {
  if (!window.__chessHubOverlayInjected) {
    window.__chessHubOverlayInjected = true;
    initOverlay();
  }
}

function initOverlay() {
  const MIN_WIDTH = 420;
  const DEFAULT_WIDTH = 880;
  const MAX_WIDTH_RATIO = 0.96;
  const WIDE_RATIO = 0.92;
  const MIN_TAB_TOP_PCT = 10;
  const MAX_TAB_TOP_PCT = 90;

  const TOOLTIPS = {
    en: {
      open: "Open Chess Hub",
      locked: "Paused here — available on Home & Profile",
    },
    tr: {
      open: "Chess Hub'ı Aç",
      locked: "Burada kilitli — Ana sayfa ve profilde aktif",
    },
  };

  const state = {
    context: evaluateUrl(window.location.href),
    lastUrl: window.location.href,
    lang: "en",
    isOpen: false,
    isWide: false,
    drawerWidthPx: DEFAULT_WIDTH,
    tabTopPct: 50,
    frameMounted: false,
  };

  // Shadow DOM host element isolated from host page styles
  const host = document.createElement("div");
  host.id = "chess-hub-extension-root";
  host.style.cssText =
    "all:initial;position:fixed;inset:0;z-index:2147483640;pointer-events:none;";

  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      all: initial;
      font-family: "IBM Plex Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    * {
      box-sizing: border-box;
    }

    .ch-tab {
      position: fixed;
      right: 0;
      top: 50%;
      transform: translateY(-50%);
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 10px 9px 10px 10px;
      border-radius: 14px 0 0 14px;
      border: 1px solid rgba(124, 109, 240, 0.42);
      border-right: none;
      background: rgba(13, 17, 32, 0.94);
      color: #eef0fa;
      box-shadow: -6px 6px 24px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      cursor: grab;
      pointer-events: auto;
      user-select: none;
      touch-action: none;
      transition: padding-right 180ms cubic-bezier(0.22, 1, 0.36, 1),
        border-color 160ms ease,
        background-color 160ms ease,
        opacity 180ms ease;
    }

    .ch-tab:hover {
      padding-right: 15px;
      border-color: rgba(124, 109, 240, 0.78);
      background: rgba(18, 24, 44, 0.98);
    }

    .ch-tab.is-dragging {
      cursor: grabbing;
      transition: none;
    }

    .ch-tab.is-hidden {
      opacity: 0;
      pointer-events: none;
      transform: translate(100%, -50%);
    }

    .ch-tab.is-locked {
      opacity: 0.58;
      background: rgba(18, 22, 34, 0.9);
      border-color: rgba(148, 163, 184, 0.28);
      color: #94a3b8;
      box-shadow: -4px 4px 14px rgba(0, 0, 0, 0.28);
      cursor: not-allowed;
    }

    .ch-tab.is-locked:hover {
      padding-right: 9px;
      border-color: rgba(148, 163, 184, 0.36);
      background: rgba(18, 22, 34, 0.92);
    }

    .ch-tab.is-locked .ch-icon-active {
      display: none;
    }

    .ch-tab .ch-icon-lock {
      display: none;
    }

    .ch-tab.is-locked .ch-icon-lock {
      display: block;
    }

    .ch-tab.is-locked .ch-tab-dot {
      display: none;
    }

    /* Sleek hover tooltip positioned to the left of the locked tab */
    .ch-tab.is-locked::after {
      content: attr(data-tooltip);
      position: absolute;
      right: calc(100% + 10px);
      top: 50%;
      transform: translateY(-50%) translateX(4px);
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.28);
      background: rgba(10, 13, 24, 0.96);
      color: #e2e8f0;
      font-size: 11px;
      font-weight: 500;
      line-height: 1.3;
      white-space: nowrap;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
      opacity: 0;
      pointer-events: none;
      transition: opacity 160ms ease, transform 160ms ease;
    }

    .ch-tab.is-locked:hover::after {
      opacity: 1;
      transform: translateY(-50%) translateX(0);
    }

    .ch-tab-icon {
      position: relative;
      width: 24px;
      height: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .ch-tab-dot {
      position: absolute;
      right: -2px;
      bottom: -2px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      border: 1.5px solid #0d1120;
      background: #64748b;
    }

    .ch-tab[data-platform="chess.com"] .ch-tab-dot {
      background: #34d399;
      box-shadow: 0 0 7px rgba(52, 211, 153, 0.7);
    }

    .ch-tab[data-platform="lichess"] .ch-tab-dot {
      background: #cbd5e1;
      box-shadow: 0 0 6px rgba(203, 213, 225, 0.55);
    }

    .ch-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(5, 8, 18, 0.48);
      opacity: 0;
      pointer-events: none;
      transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .ch-backdrop.is-open {
      opacity: 1;
      pointer-events: auto;
    }

    .ch-drawer {
      position: fixed;
      top: 0;
      right: 0;
      height: 100vh;
      height: 100dvh;
      width: min(880px, 92vw);
      max-width: 96vw;
      min-width: 320px;
      background: #0a0d18;
      border-left: 1px solid rgba(130, 146, 214, 0.28);
      box-shadow: -18px 0 56px rgba(0, 0, 0, 0.62);
      transform: translateX(100%);
      transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1),
        width 220ms cubic-bezier(0.22, 1, 0.36, 1);
      pointer-events: none;
      display: flex;
      flex-direction: row;
    }

    .ch-drawer.is-open {
      transform: translateX(0);
      pointer-events: auto;
    }

    .ch-drawer.is-resizing {
      transition: none;
    }

    .ch-resize-handle {
      position: absolute;
      left: -5px;
      top: 0;
      bottom: 0;
      width: 10px;
      cursor: ew-resize;
      z-index: 5;
      background: transparent;
    }

    .ch-resize-handle::after {
      content: "";
      position: absolute;
      left: 4px;
      top: 50%;
      transform: translateY(-50%);
      width: 3px;
      height: 44px;
      border-radius: 999px;
      background: rgba(124, 109, 240, 0);
      transition: background-color 150ms ease;
    }

    .ch-resize-handle:hover::after,
    .ch-drawer.is-resizing .ch-resize-handle::after {
      background: rgba(124, 109, 240, 0.8);
    }

    .ch-frame {
      width: 100%;
      height: 100%;
      border: 0;
      display: block;
      background: #0a0d18;
    }

    .ch-drawer.is-resizing .ch-frame {
      pointer-events: none;
    }
  `;
  shadow.appendChild(style);

  // Floating Grammarly-style right-edge tab
  const tabBtn = document.createElement("button");
  tabBtn.type = "button";
  tabBtn.className = "ch-tab";
  tabBtn.setAttribute("aria-label", "Open Chess Hub");
  tabBtn.title = "Open Chess Hub";
  tabBtn.innerHTML = `
    <span class="ch-tab-icon" aria-hidden="true">
      <svg class="ch-icon-active" width="22" height="22" viewBox="0 0 24 24" fill="none">
        <defs>
          <linearGradient id="chGrad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#7c6df0" />
            <stop offset="100%" stop-color="#5c8dff" />
          </linearGradient>
        </defs>
        <path d="M12 2L22 12L12 22L2 12L12 2Z" fill="url(#chGrad)" />
        <path d="M12 6.2L17.8 12L12 17.8L6.2 12L12 6.2Z" fill="#0d1120" />
        <path d="M12 9.1L14.9 12L12 14.9L9.1 12L12 9.1Z" fill="#c7d2fe" />
      </svg>
      <svg class="ch-icon-lock" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <line x1="10" y1="9" x2="10" y2="15" />
        <line x1="14" y1="9" x2="14" y2="15" />
      </svg>
      <span class="ch-tab-dot"></span>
    </span>
  `;

  // Subtle backdrop
  const backdrop = document.createElement("div");
  backdrop.className = "ch-backdrop";

  // Slide-out overlay drawer
  const drawer = document.createElement("aside");
  drawer.className = "ch-drawer";
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-label", "Chess Hub Overlay Drawer");

  const resizeHandle = document.createElement("div");
  resizeHandle.className = "ch-resize-handle";
  resizeHandle.title = "Drag to resize";

  const frame = document.createElement("iframe");
  frame.className = "ch-frame";
  frame.title = "Chess Hub";
  frame.setAttribute("allow", "clipboard-write");

  drawer.appendChild(resizeHandle);
  drawer.appendChild(frame);

  shadow.appendChild(backdrop);
  shadow.appendChild(drawer);
  shadow.appendChild(tabBtn);

  function clampTabTop(pct) {
    return Math.min(MAX_TAB_TOP_PCT, Math.max(MIN_TAB_TOP_PCT, pct));
  }

  function clampDrawerWidth(px) {
    const maxPx = Math.max(MIN_WIDTH, Math.floor(window.innerWidth * MAX_WIDTH_RATIO));
    return Math.min(maxPx, Math.max(MIN_WIDTH, Math.round(px)));
  }

  function applyTabPosition() {
    tabBtn.style.top = `${state.tabTopPct}%`;
  }

  function applyDrawerWidth() {
    if (state.isWide) {
      drawer.style.width = `${Math.round(WIDE_RATIO * 100)}vw`;
    } else {
      const clamped = clampDrawerWidth(state.drawerWidthPx);
      drawer.style.width = `min(${clamped}px, 92vw)`;
    }
    postToFrame({ type: "ext:width-state", isWide: state.isWide });
  }

  function postToFrame(message) {
    if (!state.frameMounted || !frame.contentWindow) {
      return;
    }
    try {
      frame.contentWindow.postMessage(message, "*");
    } catch {
      // Ignore if frame is unloading.
    }
  }

  function mountFrameIfNeeded() {
    if (state.frameMounted) {
      return;
    }
    frame.src = chrome.runtime.getURL("drawer_frame.html");
    state.frameMounted = true;
  }

  function renderVisibility() {
    const allowed = Boolean(state.context && state.context.allowed);
    const dict = TOOLTIPS[state.lang] || TOOLTIPS.en;

    tabBtn.dataset.platform = allowed ? state.context.platform || "" : "";
    tabBtn.classList.toggle("is-locked", !allowed);
    tabBtn.classList.toggle("is-hidden", state.isOpen && allowed);
    tabBtn.setAttribute("aria-disabled", String(!allowed));

    if (allowed) {
      tabBtn.setAttribute("aria-label", dict.open);
      tabBtn.title = dict.open;
      tabBtn.removeAttribute("data-tooltip");
    } else {
      tabBtn.setAttribute("aria-label", dict.locked);
      tabBtn.title = dict.locked;
      tabBtn.dataset.tooltip = dict.locked;
    }

    if (!allowed && state.isOpen) {
      state.isOpen = false;
    }

    backdrop.classList.toggle("is-open", state.isOpen && allowed);
    drawer.classList.toggle("is-open", state.isOpen && allowed);
  }

  function openDrawer() {
    if (!state.context || !state.context.allowed) {
      return;
    }
    mountFrameIfNeeded();
    state.isOpen = true;
    applyDrawerWidth();
    renderVisibility();
    postToFrame({ type: "ext:context-update", ...state.context });
  }

  function closeDrawer() {
    if (!state.isOpen) {
      return;
    }
    state.isOpen = false;
    renderVisibility();
  }

  function toggleDrawer() {
    if (!state.context || !state.context.allowed) {
      return;
    }
    if (state.isOpen) {
      closeDrawer();
    } else {
      openDrawer();
    }
  }

  function toggleDrawerWidth() {
    state.isWide = !state.isWide;
    applyDrawerWidth();
  }

  function handleUrlChange() {
    const href = window.location.href;
    if (href === state.lastUrl) {
      return;
    }
    state.lastUrl = href;
    const prevAllowed = state.context.allowed;
    const prevUser = state.context.username;
    state.context = evaluateUrl(href);

    if (!state.context.allowed) {
      closeDrawer();
    }

    renderVisibility();

    if (
      state.frameMounted &&
      (prevAllowed !== state.context.allowed || prevUser !== state.context.username)
    ) {
      postToFrame({ type: "ext:context-update", ...state.context });
    }
  }

  // Draggable right-edge tab (click vs drag detection; disabled when locked)
  let tabDrag = null;
  tabBtn.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !state.context || !state.context.allowed) {
      return;
    }
    tabDrag = {
      startY: event.clientY,
      startTopPct: state.tabTopPct,
      moved: false,
    };
    tabBtn.setPointerCapture(event.pointerId);
    tabBtn.classList.add("is-dragging");
  });

  tabBtn.addEventListener("pointermove", (event) => {
    if (!tabDrag) {
      return;
    }
    const deltaY = event.clientY - tabDrag.startY;
    if (Math.abs(deltaY) > 4) {
      tabDrag.moved = true;
    }
    if (tabDrag.moved) {
      const deltaPct = (deltaY / Math.max(1, window.innerHeight)) * 100;
      state.tabTopPct = clampTabTop(tabDrag.startTopPct + deltaPct);
      applyTabPosition();
    }
  });

  tabBtn.addEventListener("pointerup", (event) => {
    if (!tabDrag) {
      return;
    }
    const wasMoved = tabDrag.moved;
    tabDrag = null;
    tabBtn.classList.remove("is-dragging");
    try {
      tabBtn.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if already released.
    }

    if (wasMoved) {
      try {
        chrome.storage.local.set({ edge_tab_top_pct: state.tabTopPct });
      } catch {
        // Non-fatal storage error.
      }
    } else {
      openDrawer();
    }
  });

  // Left-edge drag resize handle
  let resizeDrag = null;
  resizeHandle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    resizeDrag = {
      startX: event.clientX,
      startWidth: drawer.getBoundingClientRect().width,
    };
    drawer.classList.add("is-resizing");
    resizeHandle.setPointerCapture(event.pointerId);
  });

  resizeHandle.addEventListener("pointermove", (event) => {
    if (!resizeDrag) {
      return;
    }
    const deltaX = resizeDrag.startX - event.clientX;
    state.isWide = false;
    state.drawerWidthPx = clampDrawerWidth(resizeDrag.startWidth + deltaX);
    drawer.style.width = `${state.drawerWidthPx}px`;
  });

  resizeHandle.addEventListener("pointerup", (event) => {
    if (!resizeDrag) {
      return;
    }
    resizeDrag = null;
    drawer.classList.remove("is-resizing");
    try {
      resizeHandle.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if already released.
    }
    postToFrame({ type: "ext:width-state", isWide: state.isWide });
    try {
      chrome.storage.local.set({ drawer_width_px: state.drawerWidthPx });
    } catch {
      // Non-fatal storage error.
    }
  });

  // Backdrop click and Escape key close the drawer
  backdrop.addEventListener("click", closeDrawer);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.isOpen) {
      closeDrawer();
    }
  });

  window.addEventListener("resize", () => {
    if (state.isOpen && !state.isWide) {
      applyDrawerWidth();
    }
  });

  // Messages from drawer_frame.html
  window.addEventListener("message", (event) => {
    if (event.source !== frame.contentWindow) {
      return;
    }
    const data = event.data;
    if (!data || typeof data !== "object") {
      return;
    }
    if (data.type === "ext:close-drawer") {
      closeDrawer();
    } else if (data.type === "ext:toggle-width") {
      toggleDrawerWidth();
    } else if (data.type === "ext:frame-ready") {
      postToFrame({ type: "ext:width-state", isWide: state.isWide });
      postToFrame({ type: "ext:context-update", ...state.context });
    }
  });

  // Toolbar icon toggle message from background.js
  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === "ext:toggle-drawer") {
      toggleDrawer();
    }
  });

  // Keep locked tooltip language synced when changed inside drawer_frame.js
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local" || !changes.ext_lang) {
        return;
      }
      const nextLang = changes.ext_lang.newValue;
      if (nextLang === "en" || nextLang === "tr") {
        state.lang = nextLang;
        renderVisibility();
      }
    });
  }

  // SPA navigation guards
  window.addEventListener("popstate", handleUrlChange);
  window.addEventListener("hashchange", handleUrlChange);
  setInterval(handleUrlChange, 500);

  // Restore saved tab vertical position, drawer width, and language, then mount
  chrome.storage.local
    .get(["edge_tab_top_pct", "drawer_width_px", "ext_lang"])
    .then((stored) => {
      if (typeof stored.edge_tab_top_pct === "number") {
        state.tabTopPct = clampTabTop(stored.edge_tab_top_pct);
      }
      if (typeof stored.drawer_width_px === "number") {
        state.drawerWidthPx = clampDrawerWidth(stored.drawer_width_px);
      }
      if (stored.ext_lang === "en" || stored.ext_lang === "tr") {
        state.lang = stored.ext_lang;
      }
      applyTabPosition();
      applyDrawerWidth();
      renderVisibility();
    })
    .catch(() => {
      applyTabPosition();
      applyDrawerWidth();
      renderVisibility();
    });

  document.documentElement.appendChild(host);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { evaluateUrl };
}
