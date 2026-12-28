/**
 * Chess Time Economy — Pure JavaScript Analysis Engine
 *
 * 100% client-side port of time_economy.py + api/main.py.
 * Runs in both Browser (window.TimeEconomyEngine) and Node.js (module.exports).
 *
 * Model conversion note:
 *   model/difficulty_model.json was converted once from cache/difficulty_model.txt
 *   (LightGBM v4 binary sigmoid, 200 trees, 31 leaves/tree, 10 numeric features)
 *   into compact arrays { sf, th, lc, rc, lv } per tree with max_abs_diff = 0.0 vs LightGBM.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.TimeEconomyEngine = api;
  }
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CHESS_JS_ESM = "https://cdn.jsdelivr.net/npm/chess.js@1.0.0-beta.8/+esm";
  const DEFAULT_MODEL_URL = "model/difficulty_model.json";

  const BLUNDER_WIN_LOSS = 15.0; // percentage-point loss in winning probability
  const MIN_EFFECT = 0.01; // minimum 1 pp excess blunder (95% CI lower bound > MIN_EFFECT)

  const PIECE_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

  const FEATURES = [
    "legal",
    "captures",
    "checks",
    "in_check",
    "hanging",
    "material",
    "ply",
    "win_before",
    "recapture",
    "elo",
  ];

  const CLOCK_BINS = [0, 5, 10, 20, 30, 60, 120, Infinity];
  const CLOCK_LABELS = [
    "0–5 sn",
    "5–10 sn",
    "10–20 sn",
    "20–30 sn",
    "30–60 sn",
    "60–120 sn",
    "120+ sn",
  ];

  const LOW_CLOCK_LABELS = new Set(["0–5 sn", "5–10 sn", "10–20 sn", "20–30 sn"]);
  const CAT_ORDER = ["Best/Good", "Inaccuracy", "Mistake", "Blunder"];
  const PHASE_ORDER = ["opening", "middlegame", "endgame"];

  let _chessClassPromise = null;
  let _cachedModel = null;
  let _modelPromise = null;

  async function loadChessClass() {
    if (!_chessClassPromise) {
      _chessClassPromise = import(CHESS_JS_ESM).then((mod) => mod.Chess);
    }
    return _chessClassPromise;
  }

  async function loadDifficultyModel(modelUrl = DEFAULT_MODEL_URL) {
    if (_cachedModel) return _cachedModel;
    if (!_modelPromise) {
      _modelPromise = fetch(modelUrl)
        .then((resp) => {
          if (!resp.ok) {
            throw new Error(`Failed to load difficulty model (${resp.status})`);
          }
          return resp.json();
        })
        .then((json) => {
          _cachedModel = json;
          return json;
        })
        .catch((err) => {
          _modelPromise = null;
          throw err;
        });
    }
    return _modelPromise;
  }

  // ---------------------------------------------------------------------------
  // Core scoring and classification helpers (exact parity with time_economy.py)
  // ---------------------------------------------------------------------------

  function whiteCpFromEval(ev) {
    if (ev.mate !== null && ev.mate !== undefined) {
      if (ev.mate > 0 || (ev.mate === 0 && !ev.mateNeg)) {
        return 10000 - ev.mate;
      }
      return -10000 - ev.mate;
    }
    return ev.cp;
  }

  function winPct(ev) {
    const cp = Math.max(-1500, Math.min(1500, whiteCpFromEval(ev)));
    return 100.0 / (1.0 + Math.exp(-0.00368208 * cp));
  }

  function evalCp(ev, isWhite) {
    const wcp = whiteCpFromEval(ev);
    const pov = isWhite ? wcp : -wcp;
    return Math.max(-1500, Math.min(1500, pov));
  }

  function errorCategoryFromCpl(cpl) {
    if (cpl >= 200) return "Blunder";
    if (cpl >= 100) return "Mistake";
    if (cpl >= 50) return "Inaccuracy";
    return "Best/Good";
  }

  function gamePhase(fullmove, nonKingMaterial) {
    if (nonKingMaterial <= 13) return "endgame";
    if (fullmove <= 10) return "opening";
    return "middlegame";
  }

  function clockBinIndex(clockSec) {
    for (let i = 0; i < CLOCK_BINS.length - 1; i++) {
      if (clockSec >= CLOCK_BINS[i] && clockSec < CLOCK_BINS[i + 1]) {
        return i;
      }
    }
    return -1;
  }

  function roundTo(val, decimals) {
    const f = Math.pow(10, decimals);
    return Math.round((val + Number.EPSILON) * f) / f;
  }

  // ---------------------------------------------------------------------------
  // Board attack & position features (exact parity with python-chess)
  // ---------------------------------------------------------------------------

  const KNIGHT_OFFSETS = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  const KING_OFFSETS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1],
  ];
  const DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ORTHO_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  /**
   * Pseudo-legal square attack check on chess.js 8x8 board() matrix.
   * Row 0 = rank 8, Row 7 = rank 1; Col 0 = file a, Col 7 = file h.
   * Matches python-chess Board.is_attacked_by(color, square) exactly.
   */
  function isSquareAttacked(grid, r, c, byColor) {
    // 1. Pawns
    const pawnRow = byColor === "w" ? r + 1 : r - 1;
    if (pawnRow >= 0 && pawnRow < 8) {
      if (c > 0) {
        const p = grid[pawnRow][c - 1];
        if (p && p.color === byColor && p.type === "p") return true;
      }
      if (c < 7) {
        const p = grid[pawnRow][c + 1];
        if (p && p.color === byColor && p.type === "p") return true;
      }
    }

    // 2. Knights
    for (let i = 0; i < 8; i++) {
      const nr = r + KNIGHT_OFFSETS[i][0];
      const nc = c + KNIGHT_OFFSETS[i][1];
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = grid[nr][nc];
        if (p && p.color === byColor && p.type === "n") return true;
      }
    }

    // 3. King
    for (let i = 0; i < 8; i++) {
      const kr = r + KING_OFFSETS[i][0];
      const kc = c + KING_OFFSETS[i][1];
      if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8) {
        const p = grid[kr][kc];
        if (p && p.color === byColor && p.type === "k") return true;
      }
    }

    // 4. Bishops / Queens (diagonals)
    for (let d = 0; d < 4; d++) {
      const dr = DIAG_DIRS[d][0];
      const dc = DIAG_DIRS[d][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = grid[nr][nc];
        if (p) {
          if (p.color === byColor && (p.type === "b" || p.type === "q")) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    // 5. Rooks / Queens (ranks & files)
    for (let d = 0; d < 4; d++) {
      const dr = ORTHO_DIRS[d][0];
      const dc = ORTHO_DIRS[d][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
        const p = grid[nr][nc];
        if (p) {
          if (p.color === byColor && (p.type === "r" || p.type === "q")) return true;
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return false;
  }

  function positionFeatures(chess, legalMoves, prevCaptureSq, ply) {
    const turn = chess.turn();
    const opp = turn === "w" ? "b" : "w";
    const grid = chess.board();

    let hanging = 0;
    let material = 0;

    for (let r = 0; r < 8; r++) {
      const row = grid[r];
      for (let c = 0; c < 8; c++) {
        const p = row[c];
        if (!p) continue;
        const val = PIECE_VAL[p.type] || 0;
        material += val;
        if (p.color === turn && p.type !== "k") {
          if (isSquareAttacked(grid, r, c, opp) && !isSquareAttacked(grid, r, c, turn)) {
            hanging += val;
          }
        }
      }
    }

    let captures = 0;
    let checks = 0;
    let recapture = 0;

    for (let i = 0; i < legalMoves.length; i++) {
      const m = legalMoves[i];
      if (m.flags.includes("c") || m.flags.includes("e")) captures += 1;
      if (m.san.includes("+") || m.san.includes("#")) checks += 1;
      if (prevCaptureSq !== null && m.to === prevCaptureSq) recapture = 1;
    }

    const inCheck = (typeof chess.isCheck === "function" ? chess.isCheck() : chess.inCheck()) ? 1 : 0;

    return {
      legal: legalMoves.length,
      captures,
      checks,
      in_check: inCheck,
      hanging,
      material,
      ply,
      recapture,
    };
  }

  // ---------------------------------------------------------------------------
  // PGN parser (headers, mainline SAN moves, [%clk], [%eval])
  // ---------------------------------------------------------------------------

  const CLK_RE = /\[%clk\s+(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)\s*\]/;
  const EVAL_RE = /\[%eval\s+(?:(#([+-]?)(\d+))|([+-]?(?:\d+(?:\.\d*)?|\.\d+)))(?:,\d+)?\s*\]/;

  function parseClockTag(comment) {
    if (!comment) return null;
    const m = CLK_RE.exec(comment);
    if (!m) return null;
    const hours = m[1] ? parseInt(m[1], 10) : 0;
    const minutes = parseInt(m[2], 10);
    const seconds = parseFloat(m[3]);
    return hours * 3600 + minutes * 60 + seconds;
  }

  function parseEvalTag(comment) {
    if (!comment) return null;
    const m = EVAL_RE.exec(comment);
    if (!m) return null;
    if (m[1]) {
      const neg = m[2] === "-";
      const moves = parseInt(m[3], 10);
      return { cp: null, mate: neg ? -moves : moves, mateNeg: neg };
    }
    const pawns = parseFloat(m[4]);
    return { cp: Math.round(pawns * 100), mate: null, mateNeg: false };
  }

  /**
   * Splits a multi-game PGN string into { headers, moves: [{ san, comment }] }.
   */
  function splitAndTokenizePgn(pgnText) {
    const games = [];
    const lines = String(pgnText || "").split(/\r?\n/);
    let headers = {};
    let hasHeaders = false;
    let bodyLines = [];
    let inBody = false;

    function flushGame() {
      if (!hasHeaders && bodyLines.length === 0) return;
      const body = bodyLines.join("\n").trim();
      if (hasHeaders || body.length > 0) {
        games.push({ headers, moves: tokenizeMainline(body) });
      }
      headers = {};
      hasHeaders = false;
      bodyLines = [];
      inBody = false;
    }

    const headerRe = /^\[([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\]\s*$/;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith("[") && line.endsWith("]")) {
        const hm = headerRe.exec(line);
        if (hm) {
          if (inBody) {
            flushGame();
          }
          headers[hm[1]] = hm[2].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
          hasHeaders = true;
          continue;
        }
      }
      if (line === "") {
        if (inBody && bodyLines.length > 0) {
          // Keep blank lines inside body until next header block
          bodyLines.push("");
        }
      } else {
        inBody = true;
        bodyLines.push(line);
      }
    }
    flushGame();
    return games;
  }

  function tokenizeMainline(body) {
    const moves = [];
    const len = body.length;
    let i = 0;
    let parenDepth = 0;

    while (i < len) {
      const ch = body[i];

      // Whitespace
      if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
        i++;
        continue;
      }

      // Line comment ;...
      if (ch === ";") {
        while (i < len && body[i] !== "\n") i++;
        continue;
      }

      // Variation parentheses (...)
      if (ch === "(") {
        parenDepth++;
        i++;
        continue;
      }
      if (ch === ")") {
        if (parenDepth > 0) parenDepth--;
        i++;
        continue;
      }

      // Brace comment {...}
      if (ch === "{") {
        const start = i + 1;
        i++;
        while (i < len && body[i] !== "}") i++;
        const comment = body.slice(start, i);
        if (i < len && body[i] === "}") i++;
        if (parenDepth === 0 && moves.length > 0) {
          moves[moves.length - 1].comment = moves[moves.length - 1].comment
            ? moves[moves.length - 1].comment + " " + comment
            : comment;
        }
        continue;
      }

      // Read token
      const start = i;
      while (
        i < len &&
        body[i] !== " " &&
        body[i] !== "\t" &&
        body[i] !== "\r" &&
        body[i] !== "\n" &&
        body[i] !== "{" &&
        body[i] !== "}" &&
        body[i] !== "(" &&
        body[i] !== ")" &&
        body[i] !== ";"
      ) {
        i++;
      }
      const tok = body.slice(start, i);
      if (parenDepth > 0 || !tok) continue;

      // Skip NAGs ($1, $2, ...), result markers, move numbers (1., 1..., 12.)
      if (tok[0] === "$") continue;
      if (tok === "1-0" || tok === "0-1" || tok === "1/2-1/2" || tok === "*") continue;
      if (/^\d+\.+$/.test(tok)) continue;

      // Handle move number glued to SAN like "1.e4" or "1...c5"
      const san = tok.replace(/^\d+\.+/, "").replace(/[!?]+$/, "");
      if (!san) continue;

      moves.push({ san, comment: "" });
    }

    return moves;
  }

  function parseFullmoveAndPly(fen) {
    const parts = fen.split(" ");
    const isBlack = parts[1] === "b";
    const fullmove = parseInt(parts[5], 10) || 1;
    const ply = 2 * (fullmove - 1) + (isBlack ? 1 : 0);
    return { fullmove, ply, isWhite: !isBlack };
  }

  /**
   * Parses a PGN string into an array of move records matching time_economy.py parse().
   */
  async function parsePgn(pgnText, opts = {}) {
    const Chess = opts.Chess || (await loadChessClass());
    const maxGames = opts.maxGames || null;
    const rawGames = splitAndTokenizePgn(pgnText);
    const rows = [];
    let n = 0;

    for (let gi = 0; gi < rawGames.length; gi++) {
      if (maxGames !== null && n >= maxGames) break;
      n += 1;

      const { headers: h, moves } = rawGames[gi];
      const tc = (h.TimeControl || "").trim();
      if (!tc || tc === "-" || tc.includes("/")) continue;

      let base, inc;
      if (tc.includes("+")) {
        const parts = tc.split("+");
        if (parts.length !== 2) continue;
        base = Number(parts[0]);
        inc = Number(parts[1]);
      } else {
        base = Number(tc);
        inc = 0;
      }
      if (!Number.isInteger(base) || !Number.isInteger(inc)) continue;

      const whiteElo = Number(h.WhiteElo);
      const blackElo = Number(h.BlackElo);
      if (!Number.isInteger(whiteElo) || !Number.isInteger(blackElo)) continue;
      if (base <= 0 || (h.Variant || "Standard") !== "Standard") continue;

      const eco = h.ECO || "";
      const opening = h.Opening || "";
      const site = h.Site || "";
      const link = h.Link || "";
      const source =
        site.toLowerCase().includes("chess.com") || link.toLowerCase().includes("chess.com")
          ? "chess.com"
          : "lichess";
      const gameId = link ? link : site && site !== "?" && site !== "Chess.com" ? site : String(n);

      let chess;
      try {
        chess = h.FEN && h.SetUp === "1" ? new Chess(h.FEN) : new Chess();
      } catch {
        continue;
      }

      const clocks = { w: null, b: null };
      let prevEval = null;
      let capSq = null;

      for (let mi = 0; mi < moves.length; mi++) {
        const { san, comment } = moves[mi];
        const ev = parseEvalTag(comment);
        const clk = parseClockTag(comment);

        const turn = chess.turn();
        const isWhite = turn === "w";
        const before = clocks[turn];
        const { fullmove, ply } = parseFullmoveAndPly(chess.fen());

        let legalMoves = null;
        if (ev !== null && prevEval !== null && clk !== null && before !== null) {
          let wb = winPct(prevEval);
          let wa = winPct(ev);
          if (!isWhite) {
            wb = 100.0 - wb;
            wa = 100.0 - wa;
          }
          const loss = Math.max(0.0, wb - wa);
          const eb = evalCp(prevEval, isWhite);
          const ea = evalCp(ev, isWhite);
          const cpl = Math.max(0.0, eb - ea);
          const spent = before - clk + inc;

          if (spent >= 0 && before <= base + inc + 5) {
            legalMoves = chess.moves({ verbose: true });
            if (legalMoves.length > 1) {
              const pf = positionFeatures(chess, legalMoves, capSq, ply);
              const eloVal = isWhite ? whiteElo : blackElo;
              const eloBand = eloVal < 1500 ? "<1500" : eloVal <= 1900 ? "1500-1900" : "1900+";
              const eff = base + 40 * inc;
              const speed = eff < 180 ? "bullet" : eff < 480 ? "blitz" : "rapid+";

              // Apply move after computing features; we also get canonical SAN
              let applied;
              try {
                applied = chess.move(san);
              } catch {
                break;
              }
              if (!applied) break;

              rows.push({
                game_id: gameId,
                source,
                player: (isWhite ? h.White : h.Black) || "?",
                player_color: isWhite ? "white" : "black",
                elo: eloVal,
                elo_band: eloBand,
                time_control: tc,
                base,
                inc,
                speed,
                move_number: fullmove,
                move_san: applied.san,
                game_phase: gamePhase(fullmove, pf.material),
                opening_eco: eco,
                opening_name: opening,
                clock: before,
                spent,
                win_before: wb,
                eval_before: eb,
                eval_after: ea,
                cpl,
                error_category: errorCategoryFromCpl(cpl),
                loss,
                blunder: loss >= BLUNDER_WIN_LOSS ? 1 : 0,
                ...pf,
              });

              capSq = applied.flags.includes("c") || applied.flags.includes("e") ? applied.to : null;
              clocks[turn] = clk;
              prevEval = ev;
              continue;
            }
          }
        }

        // Advance board when row wasn't emitted
        let applied;
        try {
          applied = chess.move(san);
        } catch {
          break;
        }
        if (!applied) break;
        capSq = applied.flags.includes("c") || applied.flags.includes("e") ? applied.to : null;
        clocks[turn] = clk;
        prevEval = ev;
      }
    }

    return rows;
  }

  // ---------------------------------------------------------------------------
  // LightGBM Tree Walker
  // ---------------------------------------------------------------------------

  function predictDifficulty(features, model) {
    const vec = Array.isArray(features)
      ? features
      : model.feature_names.map((name) => features[name]);

    let raw = 0.0;
    const trees = model.trees;
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      let node = 0;
      const sf = t.sf;
      const th = t.th;
      const lc = t.lc;
      const rc = t.rc;
      const dl = t.dl;
      while (node >= 0) {
        const v = vec[sf[node]];
        const goLeft = Number.isNaN(v) ? (dl ? dl[node] === 1 : true) : v <= th[node];
        node = goLeft ? lc[node] : rc[node];
      }
      raw += t.lv[-node - 1];
    }
    const sig = model.sigmoid !== undefined ? model.sigmoid : 1.0;
    return 1.0 / (1.0 + Math.exp(-sig * raw));
  }

  // ---------------------------------------------------------------------------
  // Statistics helpers (ranks, Spearman, quantiles, seeded bootstrap CI)
  // ---------------------------------------------------------------------------

  function averageRanks(values) {
    const n = values.length;
    const idx = Array.from({ length: n }, (_, i) => i);
    idx.sort((a, b) => values[a] - values[b]);
    const ranks = new Array(n);
    let i = 0;
    while (i < n) {
      let j = i;
      while (j + 1 < n && values[idx[j + 1]] === values[idx[i]]) j++;
      const avgRank = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) {
        ranks[idx[k]] = avgRank;
      }
      i = j + 1;
    }
    return ranks;
  }

  function pearsonCorr(a, b) {
    const n = a.length;
    if (n === 0) return NaN;
    let ma = 0;
    let mb = 0;
    for (let i = 0; i < n; i++) {
      ma += a[i];
      mb += b[i];
    }
    ma /= n;
    mb /= n;
    let num = 0;
    let da = 0;
    let db = 0;
    for (let i = 0; i < n; i++) {
      const xa = a[i] - ma;
      const xb = b[i] - mb;
      num += xa * xb;
      da += xa * xa;
      db += xb * xb;
    }
    const den = Math.sqrt(da * db);
    return den === 0 ? NaN : num / den;
  }

  function quantile(values, q) {
    if (!values.length) return NaN;
    const sorted = values.slice().sort((a, b) => a - b);
    const pos = (sorted.length - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }

  // Seeded Mulberry32 PRNG for reproducible cluster bootstrap CI
  function createPrng(seed) {
    let a = seed >>> 0;
    return function nextFloat() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clusterCi(groupRows, rng, reps = 500) {
    const byGame = new Map();
    for (let i = 0; i < groupRows.length; i++) {
      const r = groupRows[i];
      let entry = byGame.get(r.game_id);
      if (!entry) {
        entry = [0, 0];
        byGame.set(r.game_id, entry);
      }
      entry[0] += r.excess;
      entry[1] += 1;
    }
    const games = Array.from(byGame.values());
    const n = games.length;
    const samples = new Array(reps);
    for (let rep = 0; rep < reps; rep++) {
      let s = 0;
      let c = 0;
      for (let i = 0; i < n; i++) {
        const pick = Math.floor(rng() * n);
        s += games[pick][0];
        c += games[pick][1];
      }
      samples[rep] = s / c;
    }
    return [quantile(samples, 0.025), quantile(samples, 0.975)];
  }

  // ---------------------------------------------------------------------------
  // Summary aggregations (exact parity with time_economy.py & api/main.py)
  // ---------------------------------------------------------------------------

  function pressureTable(rows, minMoves = 150, minGames = 25) {
    const groups = new Map();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.clock_bin_idx < 0) continue;
      const key = `${r.speed}|${r.band}|${r.clock_bin_idx}`;
      let arr = groups.get(key);
      if (!arr) {
        arr = [];
        groups.set(key, arr);
      }
      arr.push(r);
    }

    const keys = Array.from(groups.keys()).sort((a, b) => {
      const [sa, ba, ca] = a.split("|");
      const [sb, bb, cb] = b.split("|");
      if (sa !== sb) return sa < sb ? -1 : 1;
      if (Number(ba) !== Number(bb)) return Number(ba) - Number(bb);
      return Number(ca) - Number(cb);
    });

    const rng = createPrng(0);
    const out = [];

    for (let i = 0; i < keys.length; i++) {
      const g = groups.get(keys[i]);
      if (g.length < minMoves) continue;
      const gameSet = new Set(g.map((r) => r.game_id));
      if (gameSet.size < minGames) continue;

      const [lo, hi] = clusterCi(g, rng, 500);
      const binIdx = g[0].clock_bin_idx;
      let blunderSum = 0;
      let diffSum = 0;
      let excessSum = 0;
      for (let j = 0; j < g.length; j++) {
        blunderSum += g[j].blunder;
        diffSum += g[j].difficulty;
        excessSum += g[j].excess;
      }

      out.push({
        speed: g[0].speed,
        band: g[0].band,
        clock_from: CLOCK_BINS[binIdx],
        clock_to: CLOCK_BINS[binIdx + 1],
        moves: g.length,
        games: gameSet.size,
        raw_blunder: blunderSum / g.length,
        expected: diffSum / g.length,
        excess: excessSum / g.length,
        ci_low: lo,
        ci_high: hi,
      });
    }

    return out;
  }

  function computeThresholds(pt, minEffect = MIN_EFFECT) {
    if (!pt.length) return [];
    const groups = new Map();
    for (let i = 0; i < pt.length; i++) {
      const r = pt[i];
      const key = `${r.speed}|${r.band}`;
      let arr = groups.get(key);
      if (!arr) {
        arr = [];
        groups.set(key, arr);
      }
      arr.push(r);
    }

    const out = [];
    for (const [, g] of groups.entries()) {
      g.sort((a, b) => a.clock_from - b.clock_from);
      if (!g.length || g[0].clock_from >= 30) {
        out.push({ speed: g[0].speed, band: g[0].band, threshold_sec: null, start_bin: null });
        continue;
      }
      let limit = null;
      let expectedFrom = g[0].clock_from;
      for (let i = 0; i < g.length; i++) {
        const r = g[i];
        if (r.clock_from !== expectedFrom || r.ci_low <= minEffect) break;
        limit = r.clock_to;
        expectedFrom = r.clock_to;
      }
      out.push({
        speed: g[0].speed,
        band: g[0].band,
        threshold_sec: Number.isFinite(limit) ? limit : null,
        start_bin: g[0].clock_from,
      });
    }
    return out;
  }

  function playerAllocationScore(playerRows) {
    const byGame = new Map();
    for (let i = 0; i < playerRows.length; i++) {
      const r = playerRows[i];
      let arr = byGame.get(r.game_id);
      if (!arr) {
        arr = [];
        byGame.set(r.game_id, arr);
      }
      arr.push(r);
    }

    const scores = [];
    for (const [, g] of byGame.entries()) {
      if (g.length < 15) continue;
      const spentSet = new Set();
      const diffSet = new Set();
      const spentArr = new Array(g.length);
      const diffArr = new Array(g.length);
      const clockArr = new Array(g.length);

      for (let i = 0; i < g.length; i++) {
        spentArr[i] = g[i].spent;
        diffArr[i] = g[i].difficulty;
        clockArr[i] = g[i].clock;
        spentSet.add(g[i].spent);
        diffSet.add(g[i].difficulty);
      }
      if (spentSet.size < 2 || diffSet.size < 2) continue;

      const rSpent = averageRanks(spentArr);
      const rDiff = averageRanks(diffArr);
      const rClock = averageRanks(clockArr);

      const rSd = pearsonCorr(rSpent, rDiff);
      const s = pearsonCorr(rSpent, rClock);
      const d = pearsonCorr(rDiff, rClock);
      if (Number.isNaN(rSd) || Number.isNaN(s) || Number.isNaN(d)) continue;

      const den = Math.sqrt(Math.max((1 - s * s) * (1 - d * d), 0));
      if (den > 1e-6) {
        scores.push((rSd - s * d) / den);
      }
    }

    if (!scores.length) return { score: null, games: 0 };
    const mean = scores.reduce((acc, v) => acc + v, 0) / scores.length;
    return { score: mean, games: scores.length };
  }

  function playerClockSummary(playerRows) {
    if (!playerRows.length) return [];
    const buckets = Array.from({ length: CLOCK_LABELS.length }, () => []);
    for (let i = 0; i < playerRows.length; i++) {
      const idx = playerRows[i].clock_bin_idx;
      if (idx >= 0 && idx < buckets.length) {
        buckets[idx].push(playerRows[i]);
      }
    }

    const out = [];
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (!b.length) continue;
      const gameSet = new Set();
      let blunderSum = 0;
      let diffSum = 0;
      let excessSum = 0;
      let cplSum = 0;
      let spentSum = 0;
      for (let j = 0; j < b.length; j++) {
        const r = b[j];
        gameSet.add(r.game_id);
        blunderSum += r.blunder;
        diffSum += r.difficulty;
        excessSum += r.excess;
        cplSum += r.cpl;
        spentSum += r.spent;
      }
      const n = b.length;
      out.push({
        clock_label: CLOCK_LABELS[i],
        moves: n,
        games: gameSet.size,
        raw_blunder: blunderSum / n,
        expected: diffSum / n,
        excess: excessSum / n,
        avg_cpl: cplSum / n,
        avg_spent: spentSum / n,
      });
    }
    return out;
  }

  function playerReport(allRows, username, easyQ, hardQ) {
    const lower = username.toLowerCase();
    const p = allRows.filter((r) => r.player.toLowerCase() === lower);
    if (!p.length) return [];

    const shares = p.map((r) => r.spent / Math.max(1, r.clock + r.inc));
    const q80 = quantile(shares, 0.8);
    const q40 = quantile(shares, 0.4);

    const wasted = [];
    const rushed = [];

    for (let i = 0; i < p.length; i++) {
      const r = p[i];
      const sh = shares[i];
      if (sh > q80 && r.difficulty <= easyQ) {
        wasted.push(r);
      }
      if (sh < q40 && r.difficulty >= hardQ && r.blunder === 1 && r.clock > 30) {
        rushed.push(r);
      }
    }

    wasted.sort((a, b) => b.spent - a.spent);
    rushed.sort((a, b) => b.loss - a.loss);

    const mapRec = (r, type) => {
      const d = r.difficulty || 0;
      const diffLevel =
        type === "overthinking easy position"
          ? d <= easyQ * 0.5
            ? "very_easy"
            : "easy"
          : d >= Math.max(hardQ * 1.6, hardQ + 0.08)
            ? "very_hard"
            : "hard";
      return {
        source: r.source,
        game_id: r.game_id,
        move_number: r.move_number,
        move_san: r.move_san,
        clock: r.clock,
        spent: r.spent,
        difficulty: r.difficulty,
        loss: r.loss,
        cpl: r.cpl,
        time_control: r.time_control,
        type,
        difficulty_level: diffLevel,
      };
    };

    return [
      ...wasted.slice(0, 10).map((r) => mapRec(r, "overthinking easy position")),
      ...rushed.slice(0, 10).map((r) => mapRec(r, "rushing difficult position")),
    ];
  }

  function brierScore(rows) {
    if (!rows.length) return null;
    let sum = 0;
    for (let i = 0; i < rows.length; i++) {
      const diff = rows[i].blunder - rows[i].difficulty;
      sum += diff * diff;
    }
    return sum / rows.length;
  }

  /**
   * Full end-to-end client-side analysis returning the exact JSON schema
   * previously produced by api/main.py POST /analyze.
   */
  async function analyzePgn(pgnText, username, model, opts = {}) {
    const resolvedModel = model || (await loadDifficultyModel(opts.modelUrl));
    const rows = await parsePgn(pgnText, opts);
    if (!rows.length) {
      const err = new Error(
        "No valid games with both clock and evaluation data found. Please verify the selected platform and username."
      );
      err.code = "NO_VALID_MOVES";
      throw err;
    }

    // Score every move with the LightGBM difficulty model
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const diff = predictDifficulty(r, resolvedModel);
      r.difficulty = diff;
      r.excess = r.blunder - diff;
      r.band = Math.max(800, Math.min(2200, Math.floor(r.elo / 200) * 200));
      r.clock_bin_idx = clockBinIndex(r.clock);
    }

    const easyQ =
      resolvedModel.easy_q !== undefined
        ? Number(resolvedModel.easy_q)
        : quantile(rows.map((r) => r.difficulty), 1 / 3);
    const hardQ =
      resolvedModel.hard_q !== undefined
        ? Number(resolvedModel.hard_q)
        : quantile(rows.map((r) => r.difficulty), 2 / 3);

    const lowerUser = username.toLowerCase();
    let playerRows = rows.filter((r) => r.player.toLowerCase() === lowerUser);
    if (!playerRows.length) {
      playerRows = rows;
    }

    const pt = pressureTable(playerRows);
    const ptLow = pt.filter((r) => r.clock_from < 30);
    const th = computeThresholds(pt, MIN_EFFECT);
    const validTh = th.map((r) => r.threshold_sec).filter((v) => v !== null && Number.isFinite(v));

    const clockSum = playerClockSummary(playerRows);
    const { score: allocScore, games: allocGames } = playerAllocationScore(playerRows);

    let watchInfo = null;
    if (!validTh.length && clockSum.length) {
      const lowRows = clockSum.filter((r) => LOW_CLOCK_LABELS.has(r.clock_label) && r.moves >= 15);
      if (lowRows.length) {
        let peakRow = lowRows[0];
        for (let i = 1; i < lowRows.length; i++) {
          if (lowRows[i].excess > peakRow.excess) peakRow = lowRows[i];
        }
        if (peakRow.excess >= 0.05) {
          watchInfo = {
            label: peakRow.clock_label,
            excess_pp: roundTo(peakRow.excess * 100.0, 1),
            moves: peakRow.moves,
          };
        }
      }
    }

    let thresholdStatus;
    if (validTh.length) {
      thresholdStatus = "found";
    } else if (watchInfo !== null) {
      thresholdStatus = "watch";
    } else if (!ptLow.length) {
      thresholdStatus = "low_data";
    } else {
      thresholdStatus = "none";
    }

    const report = playerReport(rows, username, easyQ, hardQ);

    // Error category distribution
    const totalMoves = Math.max(1, playerRows.length);
    const catMap = new Map(CAT_ORDER.map((c) => [c, 0]));
    for (let i = 0; i < playerRows.length; i++) {
      const cat = playerRows[i].error_category;
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
    }
    const errorCounts = CAT_ORDER.map((cat) => {
      const cnt = catMap.get(cat) || 0;
      return {
        category: cat,
        count: cnt,
        pct: roundTo((100.0 * cnt) / totalMoves, 1),
      };
    });

    // Game phase summary
    const phaseSummary = [];
    for (let i = 0; i < PHASE_ORDER.length; i++) {
      const ph = PHASE_ORDER[i];
      const sub = playerRows.filter((r) => r.game_phase === ph);
      if (!sub.length) continue;
      let cplSum = 0;
      let spentSum = 0;
      let blSum = 0;
      for (let j = 0; j < sub.length; j++) {
        cplSum += sub[j].cpl;
        spentSum += sub[j].spent;
        blSum += sub[j].blunder;
      }
      phaseSummary.push({
        phase: ph,
        moves: sub.length,
        avg_cpl: roundTo(cplSum / sub.length, 1),
        avg_spent: roundTo(spentSum / sub.length, 1),
        blunder_rate_pct: roundTo((100.0 * blSum) / sub.length, 1),
      });
    }

    const uniqueGames = new Set(playerRows.map((r) => r.game_id)).size;
    let eloSum = 0;
    let blSum = 0;
    let cplSum = 0;
    for (let i = 0; i < playerRows.length; i++) {
      eloSum += playerRows[i].elo;
      blSum += playerRows[i].blunder;
      cplSum += playerRows[i].cpl;
    }

    return {
      username,
      games: uniqueGames,
      moves: playerRows.length,
      avg_elo: playerRows.length ? Math.round(eloSum / playerRows.length) : 0,
      blunder_rate_pct: roundTo((100.0 * blSum) / totalMoves, 2),
      avg_cpl: roundTo(cplSum / totalMoves, 1),
      allocation_skill: allocScore !== null ? roundTo(allocScore, 3) : null,
      allocation_games: allocGames,
      threshold_sec: validTh.length ? Math.round(Math.max(...validTh)) : null,
      threshold_status: thresholdStatus,
      threshold_watch: watchInfo,
      clock_summary: clockSum,
      report,
      error_counts: errorCounts,
      phase_summary: phaseSummary,
      pressure_table: pt,
      stockfish_stats: null,
      metrics: {
        easy_q: easyQ,
        hard_q: hardQ,
        brier: brierScore(rows),
      },
    };
  }

  return {
    BLUNDER_WIN_LOSS,
    MIN_EFFECT,
    FEATURES,
    CLOCK_BINS,
    CLOCK_LABELS,
    loadChessClass,
    loadDifficultyModel,
    winPct,
    evalCp,
    errorCategoryFromCpl,
    gamePhase,
    isSquareAttacked,
    positionFeatures,
    parseClockTag,
    parseEvalTag,
    splitAndTokenizePgn,
    parsePgn,
    predictDifficulty,
    pressureTable,
    computeThresholds,
    playerAllocationScore,
    playerClockSummary,
    playerReport,
    analyzePgn,
  };
});
