/**
 * Solitaire's "watch a demo": a fixed Draw 1 deal and the opening moves to
 * show (a card onto a column, a draw from the stock, an Ace to a foundation).
 * Pure (no React) so scripts/sim can check the plan is always legal.
 */
import { withSeed } from '../../lib/random';
import {
  createSolitaireGame,
  drawFromStock,
  moveTableauToFoundation,
  moveTableauToTableau,
  moveWasteToFoundation,
  SolitaireState,
} from './engine';

export const SOLITAIRE_DEMO_SEED = 7;

export type SolitaireDemoMove =
  | { kind: 'column'; from: number; index: number; to: number }
  | { kind: 'draw' }
  | { kind: 'tableauAce'; col: number; f: number }
  | { kind: 'wasteAce'; f: number };

export function solitaireDemoDeal(): SolitaireState {
  return withSeed(SOLITAIRE_DEMO_SEED, () => createSolitaireGame(1));
}

/** The state after a planned move, or null if it is not legal there. */
export function applySolitaireDemoMove(s: SolitaireState, m: SolitaireDemoMove): SolitaireState | null {
  if (m.kind === 'column') return moveTableauToTableau(s, m.from, m.index, m.to);
  if (m.kind === 'draw') return s.stock.length > 0 ? drawFromStock(s) : null;
  if (m.kind === 'tableauAce') {
    const col = s.tableau[m.col];
    if (col[col.length - 1]?.rank !== 1) return null;
    return moveTableauToFoundation(s, m.col, m.f);
  }
  if (s.waste[s.waste.length - 1]?.rank !== 1) return null;
  return moveWasteToFoundation(s, m.f);
}

/** A tableau-to-tableau move, preferring one that turns over a hidden card. */
function columnMove(s: SolitaireState): SolitaireDemoMove | null {
  let fallback: SolitaireDemoMove | null = null;
  for (let from = 0; from < 7; from++) {
    const col = s.tableau[from];
    const index = col.findIndex((c) => c.faceUp);
    if (index < 0) continue;
    for (let to = 0; to < 7; to++) {
      if (s.tableau[to].length === 0) continue;
      const m: SolitaireDemoMove = { kind: 'column', from, index, to };
      if (!applySolitaireDemoMove(s, m)) continue;
      if (index > 0) return m;
      fallback ??= m;
    }
  }
  return fallback;
}

function aceMove(s: SolitaireState): SolitaireDemoMove | null {
  const f = s.foundations.findIndex((p) => p.length === 0);
  if (f < 0) return null;
  const waste: SolitaireDemoMove = { kind: 'wasteAce', f };
  if (applySolitaireDemoMove(s, waste)) return waste;
  for (let col = 0; col < 7; col++) {
    const m: SolitaireDemoMove = { kind: 'tableauAce', col, f };
    if (applySolitaireDemoMove(s, m)) return m;
  }
  return null;
}

/** Column move, draw, then an Ace to a foundation. */
export function planSolitaireDemo(start: SolitaireState): SolitaireDemoMove[] {
  const plan: SolitaireDemoMove[] = [];
  let s = start;
  const steps: ((st: SolitaireState) => SolitaireDemoMove | null)[] = [
    columnMove,
    () => ({ kind: 'draw' }),
    aceMove,
  ];
  for (const pick of steps) {
    const move = pick(s);
    const next = move && applySolitaireDemoMove(s, move);
    if (!move || !next) break;
    plan.push(move);
    s = next;
  }
  return plan;
}
