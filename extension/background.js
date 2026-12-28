/**
 * Chess Hub - Background Service Worker (Manifest V3)
 *
 * Relays toolbar icon clicks to the active tab's content script to toggle
 * the floating overlay drawer. Works identically across Opera, Chrome, and Edge.
 */

if (typeof chrome !== "undefined" && chrome.action && chrome.action.onClicked) {
  chrome.action.onClicked.addListener((tab) => {
    if (!tab || typeof tab.id !== "number") {
      return;
    }
    try {
      chrome.tabs
        .sendMessage(tab.id, { type: "ext:toggle-drawer" })
        .catch(() => {
          // Active tab is not an allowed Chess.com / Lichess page.
        });
    } catch {
      // Ignore messaging failures on unsupported pages.
    }
  });
}
