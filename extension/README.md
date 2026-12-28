# Chess Hub Browser Extension

A **Grammarly-style floating right-edge tab** that slides open a **spacious, resizable overlay drawer** for **Chess Hub** on Chess.com and Lichess home and profile pages. Works identically on **Opera, Chrome, and Edge**.

## Features

- **Floating Right-Edge Tab** — Sleek dark pill pinned to the right edge of allowed pages, vertically draggable (position persisted in `chrome.storage.local`).
- **Spacious Resizable Overlay Drawer** — Opens over the page without squishing Chess.com or Lichess. Default width `min(880px, 92vw)`, left-edge drag resize (`420px`–`96vw`), plus one-click width toggle (`880px` ↔ `92vw`).
- **CSP-Safe Architecture** — `content.js` renders inside a closed-off **Shadow DOM** (zero CSS leakage) and embeds `drawer_frame.html` (`chrome-extension://` origin via `web_accessible_resources`) so host `frame-src` Content Security Policies never block loading Chess Hub.
- **Strict Fair-Play Allowlist (Locked Tab State)** — Active and clickable only on home and profile pages. On live games, puzzles, training, tournaments, or TV routes, the drawer closes immediately via SPA navigation guards (`popstate`, `hashchange`, and 500ms URL polling), while the floating edge tab stays visible in a **locked, muted, non-clickable state** displaying the Fair-Play shield-pause icon and a bilingual hover tooltip (`"Paused here — available on Home & Profile"` / `"Burada kilitli — Ana sayfa ve profilde aktif"`).
- **Live Username Sync** — Extracts the username from `/member/<username>` (Chess.com) or `/@/<username>` (Lichess) and passes it to Chess Hub via `?user=<username>` and `chess-hub:set-username` `postMessage`.
- **Configurable Hub URL** — Switch between **GitHub Pages** and **Localhost** in one click from the inline settings drawer (persisted in `chrome.storage.local` key `hub_url`).
- **Bilingual EN/TR Chrome** — Stays synced with Chess Hub's language toggle (`chess-hub:lang-changed`).

## Installation / Reload (Opera, Chrome, Edge)

1. Open your browser's extensions page:
   - **Opera:** `opera://extensions`
   - **Chrome:** `chrome://extensions`
   - **Edge:** `edge://extensions`
2. Enable **Developer mode**.
3. Click **Load unpacked** (or click the **Reload** icon if already installed from v1.0.0).
4. Select the `extension/` folder inside this repository (`chess-hub/extension`).
5. Visit a Chess.com or Lichess home or profile page — the floating tab appears on the right edge. You can also click the extension's toolbar icon to toggle the drawer.

## Using the Floating Tab & Drawer

- **Open / Close:** Click the floating right-edge tab (or toolbar icon). Press `Escape`, click the backdrop, or click the `×` button to close.
- **Reposition Tab:** Drag the right-edge tab vertically; its position is saved automatically (`edge_tab_top_pct`).
- **Resize Drawer:** Drag the left edge of the open drawer (`420px`–`96vw`); width is saved automatically (`drawer_width_px`).
- **Quick Width Toggle:** Click the expand/restore button in the drawer header to toggle between `880px` and `92vw`.

## Local Testing

1. Start a local static server from the root of `chess-hub/`:

   ```bash
   python -m http.server 8000
   ```

2. Open the Chess Hub drawer on a Chess.com or Lichess home/profile page.
3. Click the **Settings (gear)** icon in the drawer header.
4. Click **Localhost** (`http://localhost:8000/`).
5. Click **Save & Reload**.

## Fair-Play & Privacy

This extension is strictly for **post-game analysis and profile review** — never for live game assistance.

### Allowed URLs (Tab & Drawer Enabled)

- **Chess.com Home:** `https://www.chess.com/` and `https://www.chess.com/home`
- **Chess.com Profile:** `https://www.chess.com/member/<username>` (and subpaths under `/member/<username>/...`)
- **Lichess Home:** `https://lichess.org/`
- **Lichess Profile:** `https://lichess.org/@/<username>` (and subpaths under `/@/<username>/...`)

Profile usernames must match `/^[a-zA-Z0-9_-]{2,40}$/`.

### Blocked URLs (Hidden & Closed Automatically)

- **Chess.com live & training routes:** `/play/*`, `/game/*`, `/live*`, `/puzzles/*`, and all non-home/non-profile routes.
- **Lichess live & training routes:** `/<gameId>`, `/training/*`, `/tournament/*`, `/tv/*`, and all non-home/non-profile routes.
- **All other websites & browser pages.**

### Privacy

- **Minimal permissions:** `storage` only (no `tabs`, no `sidePanel`, no history access).
- **Zero DOM scraping / zero game-board reading:** only `window.location.href` is checked against the allowlist.
- **No tracking or telemetry:** only `hub_url`, `ext_lang`, `edge_tab_top_pct`, and `drawer_width_px` are stored locally in `chrome.storage.local`.

## File Structure

```text
extension/
├── manifest.json       # MV3 config (storage permission, content script, WAR)
├── background.js       # Toolbar icon click relay (ext:toggle-drawer)
├── content.js          # Shadow DOM floating tab, resizable drawer, SPA guard, allowlist
├── drawer_frame.html   # CSP-safe extension page hosting the Chess Hub iframe
├── drawer_frame.css    # Dark #0a0d18 glassmorphic drawer header & settings styles
├── drawer_frame.js     # Drawer frame controller, Hub URL presets, EN/TR sync
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```
