/**
 * American checkers (English draughts) engine. Pure logic, no React.
 *
 * Board: 64 squares, index = row * 8 + col. Only dark squares ((row + col) odd)
 * are used. Values: 0 empty, 1 player man, 2 player king, -1 AI man, -2 AI king.
 * The player (side 1) starts at the bottom (rows 5-7) and moves up.
 */

export type Side = 1 | -1;
export type Board = number[];

export interface Move {
  from: number;
  /** Squares landed on, in order. The last one is the destination. */
  path: number[];
  /** Captured squares, in order. */
  captures: number[];
}

export const SIZE = 8;

export function rowOf(sq: number): number {
  return Math.floor(sq / SIZE);
}
export function colOf(sq: number): number {
  return sq % SIZE;
}
export function isDark(sq: number): boolean {
  return (rowOf(sq) + colOf(sq)) % 2 === 1;
}

export function initialBoard(): Board {
  const b: Board = new Array(64).fill(0);
  for (let sq = 0; sq < 64; sq++) {
    if (!isDark(sq)) continue;
    const r = rowOf(sq);
    if (r <= 2) b[sq] = -1;
    else if (r >= 5) b[sq] = 1;
  }
  return b;
}

function sideOf(v: number): number {
  return v > 0 ? 1 : v < 0 ? -1 : 0;
}

function directions(v: number): [number, number][] {
  if (Math.abs(v) === 2) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  // Player men move up (row - 1), AI men move down (row + 1)
  return v > 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
}

function onBoard(r: number, c: number): boolean {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function isPromotionRow(v: number, row: number): boolean {
  return (v === 1 && row === 0) || (v === -1 && row === SIZE - 1);
}

function jumpsFrom(board: Board, from: number): Move[] {
  const piece = board[from];
  const results: Move[] = [];
  const walk = (b: Board, at: number, v: number, path: number[], caps: number[]) => {
    let extended = false;
    const r = rowOf(at);
    const c = colOf(at);
    for (const [dr, dc] of directions(v)) {
      const mr = r + dr;
      const mc = c + dc;
      const lr = r + 2 * dr;
      const lc = c + 2 * dc;
      if (!onBoard(lr, lc)) continue;
      const mid = mr * SIZE + mc;
      const land = lr * SIZE + lc;
      if (sideOf(b[mid]) !== -sideOf(v) || b[land] !== 0) continue;
      extended = true;
      const nb = b.slice();
      nb[at] = 0;
      nb[mid] = 0;
      // In American rules a man that reaches the king row ends its move there.
      const crowned = isPromotionRow(v, lr);
      nb[land] = crowned ? v * 2 : v;
      if (crowned) {
        results.push({ from, path: [...path, land], captures: [...caps, mid] });
      } else {
        walk(nb, land, v, [...path, land], [...caps, mid]);
      }
    }
    if (!extended && caps.length > 0) {
      results.push({ from, path, captures: caps });
    }
  };
  walk(board, from, piece, [], []);
  return results;
}

/** All legal moves for a side. Captures are mandatory. */
export function legalMoves(board: Board, side: Side): Move[] {
  const jumps: Move[] = [];
  const steps: Move[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const v = board[sq];
    if (sideOf(v) !== side) continue;
    const j = jumpsFrom(board, sq);
    if (j.length) {
      jumps.push(...j);
      continue;
    }
    if (jumps.length) continue;
    const r = rowOf(sq);
    const c = colOf(sq);
    for (const [dr, dc] of directions(v)) {
      const nr = r + dr;
      const nc = c + dc;
      if (!onBoard(nr, nc)) continue;
      const to = nr * SIZE + nc;
      if (board[to] === 0) steps.push({ from: sq, path: [to], captures: [] });
    }
  }
  return jumps.length ? jumps : steps;
}

export function applyMove(board: Board, move: Move): Board {
  const b = board.slice();
  const v = b[move.from];
  b[move.from] = 0;
  for (const c of move.captures) b[c] = 0;
  const to = move.path[move.path.length - 1];
  b[to] = Math.abs(v) === 1 && isPromotionRow(v, rowOf(to)) ? v * 2 : v;
  return b;
}

export function countPieces(board: Board, side: Side): number {
  let n = 0;
  for (const v of board) if (sideOf(v) === side) n++;
  return n;
}

/* ---------------------------------- AI ---------------------------------- */

/** Static evaluation from the AI's (side -1) point of view. */
function evaluate(board: Board): number {
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const v = board[sq];
    if (v === 0) continue;
    const r = rowOf(sq);
    const c = colOf(sq);
    const center = c >= 2 && c <= 5 && r >= 2 && r <= 5 ? 4 : 0;
    let val: number;
    if (v === -1) val = 100 + r * 4 + center + (r === 0 ? 6 : 0);
    else if (v === 1) val = -(100 + (7 - r) * 4 + center + (r === 7 ? 6 : 0));
    else if (v === -2) val = 165 + center;
    else val = -(165 + center);
    score += val;
  }
  return score;
}

function search(board: Board, depth: number, alpha: number, beta: number, side: Side): number {
  const moves = legalMoves(board, side);
  if (moves.length === 0) return side === -1 ? -100000 - depth : 100000 + depth;
  if (depth === 0) return evaluate(board);
  if (side === -1) {
    let best = -Infinity;
    for (const m of moves) {
      const v = search(applyMove(board, m), depth - 1, alpha, beta, 1);
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }
  let best = Infinity;
  for (const m of moves) {
    const v = search(applyMove(board, m), depth - 1, alpha, beta, -1);
    if (v < best) best = v;
    if (best < beta) beta = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Best move for the AI (side -1) by alpha-beta minimax. */
export function chooseAiMove(board: Board, depth: number): Move | null {
  const moves = legalMoves(board, -1);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];
  // Shuffle so equal moves vary between games
  const order = moves.slice().sort(() => Math.random() - 0.5);
  // Search captures first for better pruning
  order.sort((a, b) => b.captures.length - a.captures.length);
  let best = order[0];
  let bestVal = -Infinity;
  let alpha = -Infinity;
  for (const m of order) {
    const v = search(applyMove(board, m), depth - 1, alpha, Infinity, 1);
    if (v > bestVal) {
      bestVal = v;
      best = m;
    }
    if (v > alpha) alpha = v;
  }
  return best;
}

export const AI_DEPTH = { easy: 2, medium: 4, hard: 6 } as const;
export type Difficulty = keyof typeof AI_DEPTH;

/** Moves (by both sides) without a capture before the game is a draw. */
export const DRAW_PLIES = 80;
