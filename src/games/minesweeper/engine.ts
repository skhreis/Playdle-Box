/**
 * Minesweeper rules, no React.
 *
 * Mines are placed lazily on the first reveal, never inside the 3x3 block
 * around the first tapped cell, so the opening move is always safe and
 * always opens an area.
 */

export type MineDifficulty = 'easy' | 'medium' | 'hard';

export interface MineConfig {
  rows: number;
  cols: number;
  mines: number;
}

/** Board size for a difficulty. Hard is 16x30, turned to fit the screen. */
export function mineConfig(difficulty: MineDifficulty, landscape: boolean): MineConfig {
  switch (difficulty) {
    case 'easy':
      return { rows: 9, cols: 9, mines: 10 };
    case 'medium':
      return { rows: 12, cols: 12, mines: 24 };
    case 'hard':
      return landscape ? { rows: 16, cols: 30, mines: 99 } : { rows: 30, cols: 16, mines: 99 };
  }
}

export interface MineBoard {
  rows: number;
  cols: number;
  mineCount: number;
  /** False until the first reveal places the mines. */
  placed: boolean;
  mines: boolean[];
  /** Adjacent mine counts. */
  adj: number[];
  revealed: boolean[];
  flagged: boolean[];
  /** Ripple delay (ms) used by the reveal animation of each cell. */
  delay: number[];
  /** Index of the mine that went off, or -1. */
  exploded: number;
}

export interface MoveOutcome {
  board: MineBoard;
  /** Number of cells opened by this move. */
  opened: number;
  hitMine: boolean;
}

const RIPPLE_MS = 28;
const RIPPLE_MAX_MS = 700;

export function createMineBoard(cfg: MineConfig): MineBoard {
  const n = cfg.rows * cfg.cols;
  return {
    rows: cfg.rows,
    cols: cfg.cols,
    mineCount: cfg.mines,
    placed: false,
    mines: new Array(n).fill(false),
    adj: new Array(n).fill(0),
    revealed: new Array(n).fill(false),
    flagged: new Array(n).fill(false),
    delay: new Array(n).fill(0),
    exploded: -1,
  };
}

export function neighbors(idx: number, rows: number, cols: number): number[] {
  const r = Math.floor(idx / cols);
  const c = idx % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
    }
  }
  return out;
}

function placeMines(board: MineBoard, safeIdx: number, rng: () => number): MineBoard {
  const { rows, cols, mineCount } = board;
  const n = rows * cols;
  const banned = new Set([safeIdx, ...neighbors(safeIdx, rows, cols)]);
  const pool: number[] = [];
  for (let i = 0; i < n; i++) if (!banned.has(i)) pool.push(i);
  // Fisher-Yates over the allowed cells, take the first `mineCount`.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const mines = new Array(n).fill(false);
  const count = Math.min(mineCount, pool.length);
  for (let i = 0; i < count; i++) mines[pool[i]] = true;
  const adj = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    if (mines[i]) continue;
    adj[i] = neighbors(i, rows, cols).filter((j) => mines[j]).length;
  }
  return { ...board, placed: true, mines, adj, mineCount: count };
}

/** Opens `starts` and flood-fills zeros, recording a BFS ripple delay. */
function openCells(board: MineBoard, starts: number[]): MoveOutcome {
  const revealed = board.revealed.slice();
  const delay = board.delay.slice();
  let opened = 0;
  let hitMine = false;
  let exploded = board.exploded;
  const queue: { idx: number; depth: number }[] = [];
  for (const s of starts) {
    if (revealed[s] || board.flagged[s]) continue;
    if (board.mines[s]) {
      hitMine = true;
      if (exploded < 0) exploded = s;
      revealed[s] = true;
      continue;
    }
    revealed[s] = true;
    delay[s] = 0;
    opened++;
    queue.push({ idx: s, depth: 0 });
  }
  if (!hitMine) {
    for (let q = 0; q < queue.length; q++) {
      const { idx, depth } = queue[q];
      if (board.adj[idx] !== 0) continue;
      for (const nb of neighbors(idx, board.rows, board.cols)) {
        if (revealed[nb] || board.flagged[nb] || board.mines[nb]) continue;
        revealed[nb] = true;
        delay[nb] = Math.min((depth + 1) * RIPPLE_MS, RIPPLE_MAX_MS);
        opened++;
        queue.push({ idx: nb, depth: depth + 1 });
      }
    }
  }
  return { board: { ...board, revealed, delay, exploded }, opened, hitMine };
}

/** Reveal one hidden cell (places mines on the very first reveal). */
export function revealCell(
  board: MineBoard,
  idx: number,
  rng: () => number = Math.random
): MoveOutcome {
  if (board.revealed[idx] || board.flagged[idx]) return { board, opened: 0, hitMine: false };
  const ready = board.placed ? board : placeMines(board, idx, rng);
  return openCells(ready, [idx]);
}

/** Tap on a revealed number whose flag count matches: open the rest of its neighbours. */
export function chordCell(board: MineBoard, idx: number): MoveOutcome {
  const none = { board, opened: 0, hitMine: false };
  if (!board.revealed[idx] || board.mines[idx] || board.adj[idx] === 0) return none;
  const nbs = neighbors(idx, board.rows, board.cols);
  const flags = nbs.filter((j) => board.flagged[j]).length;
  if (flags !== board.adj[idx]) return none;
  const targets = nbs.filter((j) => !board.flagged[j] && !board.revealed[j]);
  if (targets.length === 0) return none;
  return openCells(board, targets);
}

export function toggleFlag(board: MineBoard, idx: number): MineBoard {
  if (board.revealed[idx]) return board;
  const flagged = board.flagged.slice();
  flagged[idx] = !flagged[idx];
  return { ...board, flagged };
}

export function flagCount(board: MineBoard): number {
  let n = 0;
  for (const f of board.flagged) if (f) n++;
  return n;
}

export function isCleared(board: MineBoard): boolean {
  if (!board.placed) return false;
  for (let i = 0; i < board.mines.length; i++) {
    if (!board.mines[i] && !board.revealed[i]) return false;
  }
  return true;
}

/** Flags every mine (used on a win so the board reads as finished). */
export function flagAllMines(board: MineBoard): MineBoard {
  return { ...board, flagged: board.mines.slice() };
}

/** Chebyshev distance between two cells, for the staggered mine pop. */
export function cellDistance(a: number, b: number, cols: number): number {
  const ar = Math.floor(a / cols);
  const br = Math.floor(b / cols);
  return Math.max(Math.abs(ar - br), Math.abs((a % cols) - (b % cols)));
}
