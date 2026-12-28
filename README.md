# Chess Hub

A unified, zero-backend chess analytics suite hosted on **GitHub Pages**. Chess Hub brings three focused browser-based analysis tools together behind one dark glassmorphic interface with instant switching and synchronized English / Turkish (`EN / TR`) language support.

## Modules

### 1. Opening Profile [Check the Opening Stage](https://ahmetakif-dev.github.io/chess-hub/#/opening)
- **Platform:** Chess.com
- Analyze which openings earn or cost you the most rating points as White and Black.
- Filter results by time control and pinpoint weak variations in your repertoire.

### 2. Time Economy [Check the Time Economy Stage](https://ahmetakif-dev.github.io/chess-hub/#/time-economy)
- **Platforms:** Lichess & Chess.com
- Discover whether you spend too much time on straightforward moves or rush critical positions.
- Identify clock ranges where blunders and inaccuracies spike.

### 3. Endgame Analyzer [Check the Endgame Analyzer](https://ahmetakif-dev.github.io/chess-hub/#/endgame)
- **Platform:** Chess.com
- Classify your endgame types (Rook, Pawn, Minor Piece, Queen).
- Pinpoint which endgame conversions leak the most rating points.

## Key Features

### Shared Username Sync (`chess_hub_username`)
- Entering your username in any module automatically saves it to `localStorage` (`chess_hub_username`) and relays it across all other loaded modules via `postMessage` (`chess-hub:username-changed` → `chess-hub:set-username`).
- Switching modules keeps your username pre-filled without auto-submitting or overwriting a field you are actively editing.
- Also supports pre-filling from a host URL query parameter (`?user=<username>`) or a parent extension window.

### One-Glance Summary Card (Copy Text + PNG Export)
- Click **Summary / Özet** in the top bar (shows a live count badge once at least one module has results) to open a unified 3-phase summary card across Opening, Time Economy, and Endgame.
- **Copy Summary:** Copies a clean, formatted text recap to your clipboard.
- **Download PNG:** Renders a `1200×630` dark glassmorphic PNG card (`chess-hub-summary.png`) entirely client-side on an HTML5 `<canvas>` with a footer link back to `ahmetakif-dev.github.io/chess-hub`.
- **Clear:** Resets stored summaries (`chess_hub_summaries`) and returns the modal to its empty state.

### Browser Extension (with Fair-Play Lock)
- Chess Hub includes an optional Manifest V3 companion extension for **Chrome, Opera, Edge, and Brave**.
- Adds a floating right-edge tab on **Chess.com** and **Lichess** home/profile pages to open Chess Hub in a sleek slide-out drawer with your profile username pre-filled.
- **Fair-Play Lock:** Automatically disables and hides the drawer during live games and puzzles.
- Download the packaged archive directly from the **Extension / Eklenti** button on the Hub landing page (or `./downloads/chess-hub-extension-v1.2.0.zip`):
  1. Download and extract the ZIP archive.
  2. Open `chrome://extensions` (`opera://extensions` or `edge://extensions`) and enable **Developer mode**.
  3. Click **Load unpacked** and select the extracted folder.

## Architecture & Isolation

Each module lives in its own subdirectory under `modules/` and renders inside a full-viewport `iframe` stage. This keeps stylesheets, DOM IDs, JavaScript globals, and browser storage cleanly isolated while preserving smooth directional switching via URL hash routes:

- `#/` — Landing screen
- `#/opening` — `modules/opening/index.html`
- `#/time-economy` — `modules/time-economy/index.html`
- `#/endgame` — `modules/endgame/index.html`

### Language Synchronization (`EN / TR`)

- Default language: `en`
- Shared `localStorage` key: `chess_hub_lang` (`"en"` | `"tr"`)
- Cross-frame messaging via `window.postMessage`:
  - Hub → Module: `{ type: "chess-hub:set-lang", lang }`
  - Module → Hub: `{ type: "chess-hub:lang-changed", lang }`

When you switch language in the Hub top bar or inside any module, the Hub updates `chess_hub_lang`, refreshes its own UI, and broadcasts the new language to all loaded module frames.

## Project Structure

```text
chess-hub/
├── .gitignore                  # OS, log, and Python cache ignores
├── .nojekyll                   # Disables Jekyll processing on GitHub Pages
├── Chess-HubSkills.md          # Project rules and design system specification
├── README.md                   # This file
├── index.html                  # Hub shell: landing screen, slim bar, modals, iframe stage
├── hub.css                     # Shared dark glassmorphic theme & smooth transitions
├── hub.js                      # Hash router, lazy iframe loader, bridges, summary PNG
├── downloads/
│   └── chess-hub-extension-v1.2.0.zip
├── extension/                  # Manifest V3 companion browser extension source
└── modules/
    ├── opening/                # Isolated Opening Profile module
    ├── time-economy/           # Isolated Time Economy module
    └── endgame/                # Isolated Endgame Analyzer module
```

## Local Preview

Because browsers restrict some features (such as workers, WebAssembly, and cross-frame messaging) on `file://` URLs, preview Chess Hub over a local static HTTP server:

```bash
cd chess-hub
python -m http.server 8080
```

Then open `http://localhost:8080/` in your browser.

## Deploying to GitHub Pages

1. Push the contents of `chess-hub/` to the root of a GitHub repository (for example, `chess-hub`).
2. Keep the empty `.nojekyll` file at the repository root so GitHub Pages serves all static files directly without Jekyll processing.
3. In your repository on GitHub, open **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
5. Select your default branch (e.g., `main`) and folder `/ (root)`, then click **Save**.
6. Wait a moment for the deployment to finish. Your site will be available at:
   - `https://<username>.github.io/<repository>/` (subpath)
   - or `https://<username>.github.io/` (user/organization root site)

All asset links and module routes use relative paths (`./...`), so the app works identically at both `/` and `/chess-hub/`.
