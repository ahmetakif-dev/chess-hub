# Chess Hub — Project Rules & Skills (`Chess-HubSkills.md`)

This document defines the mandatory engineering, design, language, and deployment rules for the unified **Chess Hub** project. Every contributor and AI agent working on this repository must follow these guidelines.

---

## 1. Mandatory Preview Before Changes

- **Never apply UI, layout, visual design, or major structural changes directly to production files without presenting a preview first.**
- Before modifying or creating user-facing pages, styles, or navigation flows, provide a preview (an interactive HTML mockup, visual artifact, or screenshot) and wait for **explicit user approval**.
- This ensures the project stays completely under the user's control and prevents unapproved design drift.
- After approval, implement only what was previewed and approved. If a new design idea arises during implementation, propose it with a preview before changing code.

---

## 2. Language Policy

- **Documentation & Code (English Only):**
  - `README.md`, `Chess-HubSkills.md`, and all technical documentation MUST be written in **English**.
  - All source code — file names, identifiers, variables, functions, comments, error logs, and commit messages — MUST be written in **English**.
- **Web UI (Bilingual EN/TR — Must Be Preserved):**
  - The user-facing web application MUST preserve a working **EN / TR language toggle** across the Hub landing screen and all three modules.
  - **Default language:** `en` (English).
  - **Shared persistence key:** `localStorage` key `chess_hub_lang` (`"en"` | `"tr"`).
  - **Synchronization:** Switching the language inside the Hub header or inside any module immediately synchronizes the Hub shell and the active module via `postMessage` (`{ type: "chess-hub:set-lang", lang }`) and `chess_hub_lang`.

---

## 3. Hosting & Zero-Backend Constraint

- **GitHub Pages Only:** This project is hosted exclusively on **GitHub Pages** (free static hosting). No paid servers, hosted APIs, or external backend dependencies may be introduced.
- **100% Client-Side Execution:** All three modules — including PGN parsing, position feature extraction, LightGBM difficulty inference, and Stockfish WASM evaluation for Time Economy — run strictly in the user's browser.
- **No Server Secrets:** Never require API keys, `.env` files, or private tokens.
- **Relative Asset Paths Only:** All links, scripts, stylesheets, WASM/worker assets, and module routes must use relative paths so the site works identically under a subpath (e.g. `https://<user>.github.io/chess-hub/`) and at a root path (`/`).
- **`.nojekyll` Required:** Always keep an empty `.nojekyll` file at the repository root so GitHub Pages serves static files without Jekyll processing.

---

## 4. Unified Design System Tokens (Dark Glassmorphic Indigo/Violet)

All views — the Hub welcome screen, the persistent slim module bar, and all three modules — share one cohesive visual identity:

| Token | Value | Purpose |
| --- | --- | --- |
| `--bg-base` | `#0a0d18` | Deep midnight canvas background |
| `--bg-mid` | `#11162c` | Subtle secondary radial gradient layer |
| `--surface` | `rgba(17, 21, 38, 0.78)` | Glassmorphic card surface (`backdrop-filter: blur(14px)`) |
| `--surface-strong` | `rgba(14, 18, 34, 0.90)` | Elevated panels, sticky bars, overlays |
| `--border-subtle` | `rgba(132, 144, 214, 0.18)` | Default hairline card/divider border |
| `--border-strong` | `rgba(124, 131, 255, 0.38)` | Hover/focus/active border |
| `--text` | `#eef1ff` | Primary high-contrast foreground text |
| `--text-muted` | `#9aa6cc` | Secondary/helper copy |
| `--accent` | `#7c6df0` | Primary violet accent (also `#7480ff` gradient pair) |
| `--accent-2` | `#5c8dff` | Secondary indigo-blue accent |
| `--win` | `#34d399` | Positive / win / optimal semantic color |
| `--warn` | `#f6c177` | Caution / inaccuracy semantic color |
| `--loss` | `#f87171` | Negative / blunder / loss semantic color |

### Typography
- **Display / Headings:** `"Source Serif 4", Georgia, "Times New Roman", serif`
- **UI / Body:** `"Inter", "IBM Plex Sans", system-ui, -apple-system, sans-serif`

### Theme Rules
- Dark mode is the unified default across the Hub and all three modules (including `modules/opening/`, which must align to the dark glassmorphic palette when embedded).
- Use subtle animated indigo/violet aurora radial gradients in the background without harming readability or CPU usage. Respect `prefers-reduced-motion`.

---

## 5. Module Isolation & Smooth Transition Architecture

To combine three independent web apps cleanly without CSS, DOM ID, or JavaScript collisions:

```text
chess-hub/
├── .nojekyll
├── Chess-HubSkills.md
├── README.md
├── index.html                  # Hub shell: Welcome screen + slim module bar + iframe stage
├── hub.css                     # Shared dark glassmorphic tokens & transitions
├── hub.js                      # Hash router, smooth transitions, EN/TR postMessage bridge
└── modules/
    ├── opening/                # Isolated Chess Opening Profile (Chess.com, client-side)
    ├── time-economy/           # Isolated Chess Time Economy (Lichess & Chess.com, WASM + JS LightGBM)
    └── endgame/                # Isolated Chess Endgame Analyzer (Chess.com, client-side)
```

- **Isolation:** Each module lives in its own subdirectory and renders inside a full-viewport `iframe` stage. This guarantees Tailwind Play CDN Preflight, bare element styles, DOM IDs, and top-level JS globals never collide across modules.
- **URL Hash Routing:**
  - `#/` (or empty) → Hub Welcome / Landing Screen
  - `#/opening` → Opening Profile
  - `#/time-economy` → Time Economy
  - `#/endgame` → Endgame Analyzer
- **Smooth Transitions:**
  - Entering a module: Hub landing view smoothly fades and scales out while the slim Hub top bar and module stage fade/slide in (no jarring white flash).
  - Exiting a module: Clicking **← Back to Hub** smoothly returns to the welcome screen while preserving visual continuity.
  - Switching directly between modules via the slim top bar pills transitions smoothly without flashing back to the landing page.
- **Persistent Slim Module Bar:** Shown only when inside a module. Contains:
  1. `← Back to Hub` button
  2. Quick switcher pills (`Opening`, `Time Economy`, `Endgame`)
  3. Synced `EN / TR` language toggle
- **`localStorage` & Cache Hygiene:**
  - Use explicit prefixes for every storage namespace:
    - Hub shell: `chess_hub_*` (`chess_hub_lang`)
    - Opening module: `sop:*` (never write unscoped `v4:*` keys or run cross-origin eviction regexes like `/^v[1-3]:/`)
    - Time Economy module: `cte:*` (IndexedDB: `cte_wasm_cache`)
    - Endgame module: `cea:*`
- **Original Repositories:** Keep the three original standalone repositories untouched inside their own folders. All unified development happens inside `chess-hub/`.
