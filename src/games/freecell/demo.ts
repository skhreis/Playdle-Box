/**
 * FreeCell's "watch a demo": a fixed deal and the opening moves to show
 * (build down in alternating colours, park a card in a free cell, then play
 * the card it uncovered). Pure (no React) so scripts/sim can check the plan.
 */
import { withSeed } from '../../lib/random';
import {
  applyMove,
  canMove,
  CELL_COUNT,
  COLUMN_COUNT,
  createFreeCellGame,
  FreeCellState,
  Source,
  Target,
} from './engine';

export const FREECELL_DEMO_SEED = 23;

export interface FreeCellDemoMove {
  src: Source;
  to: Target;
}

export function freeCellDemoDeal(): FreeCellState {
  return withSeed(FREECELL_DEMO_SEED, () => createFreeCellGame());
}

const bottom = (s: FreeCellState, col: number): Source => ({
  kind: 'tableau',
  col,
  index: s.columns[col].length - 1,
});

/** A single bottom card that goes home or onto another column. */
function playFrom(s: FreeCellState, col: number): FreeCellDemoMove | null {
  if (s.columns[col].length === 0) return null;
  const src = bottom(s, col);
  if (canMove(s, src, { kind: 'foundation' })) return { src, to: { kind: 'foundation' } };
  for (let to = 0; to < COLUMN_COUNT; to++) {
    if (s.columns[to].length > 0 && canMove(s, src, { kind: 'tableau', col: to })) {
      return { src, to: { kind: 'tableau', col: to } };
    }
  }
  return null;
}

function firstFreeCell(s: FreeCellState): number {
  for (let i = 0; i < CELL_COUNT; i++) if (s.cells[i] === null) return i;
  return -1;
}

/**
 * 1. a bottom card onto another column (one lower, other colour),
 * 2. a bottom card into a free cell that uncovers a playable card,
 * 3. that uncovered card's move.
 */
export function planFreeCellDemo(start: FreeCellState): FreeCellDemoMove[] {
  const plan: FreeCellDemoMove[] = [];
  let s = start;
  const push = (m: FreeCellDemoMove | null) => {
    if (!m || !canMove(s, m.src, m.to)) return false;
    plan.push(m);
    s = applyMove(s, m.src, m.to);
    return true;
  };

  for (let col = 0; col < COLUMN_COUNT; col++) {
    const m = playFrom(s, col);
    if (m && m.to.kind === 'tableau' && push(m)) break;
  }
  const cell = firstFreeCell(s);
  for (let col = 0; col < COLUMN_COUNT && cell >= 0; col++) {
    if (s.columns[col].length < 2) continue;
    const park: FreeCellDemoMove = { src: bottom(s, col), to: { kind: 'cell', idx: cell } };
    if (!canMove(s, park.src, park.to)) continue;
    const after = applyMove(s, park.src, park.to);
    const follow = playFrom(after, col);
    if (follow) {
      push(park);
      push(follow);
      break;
    }
  }
  return plan;
}
