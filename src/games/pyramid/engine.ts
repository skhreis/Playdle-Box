import type { CardData, Rank, Suit } from '../../components/cards';

/**
 * Pyramid solitaire.
 *
 * 28 cards form a 7-row pyramid; the other 24 are the stock. Drawing moves the
 * stock top onto the waste. Exposed pyramid cards and the waste top can be
 * removed in pairs that sum to 13 (A=1, J=11, Q=12); a King (13) is removed
 * alone. The stock may be recycled twice (3 passes in total).
 */

export const PYRAMID_ROWS = 7;
export const PYRAMID_SIZE = 28;
export const MAX_PASSES = 3;

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export interface PyramidState {
  /** 28 slots, row-major: index(r, c) = r * (r + 1) / 2 + c. null = removed. */
  pyramid: (CardData | null)[];
  /** Face-down stock; top = last. */
  stock: CardData[];
  /** Face-up waste; top = last. */
  waste: CardData[];
  /** Current pass through the stock, 1..MAX_PASSES. */
  pass: number;
  /** Cards removed (pyramid + stock/waste). */
  removed: number;
}

export type Source = { kind: 'pyramid'; index: number } | { kind: 'waste' };

export function slotIndex(row: number, col: number): number {
  return (row * (row + 1)) / 2 + col;
}

export function slotRowCol(index: number): { row: number; col: number } {
  let row = 0;
  while (slotIndex(row + 1, 0) <= index) row++;
  return { row, col: index - slotIndex(row, 0) };
}

/** Children (the two cards covering a slot), or null for the bottom row. */
const CHILDREN: ([number, number] | null)[] = Array.from({ length: PYRAMID_SIZE }, (_, i) => {
  const { row, col } = slotRowCol(i);
  if (row === PYRAMID_ROWS - 1) return null;
  return [slotIndex(row + 1, col), slotIndex(row + 1, col + 1)];
});

export function shuffledDeck(): CardData[] {
  const deck: CardData[] = [];
  for (const suit of SUITS) {
    for (let r = 1; r <= 13; r++) {
      deck.push({ id: `${suit}-${r}`, suit, rank: r as Rank, faceUp: true });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function isExposed(pyramid: (CardData | null)[], index: number): boolean {
  if (!pyramid[index]) return false;
  const ch = CHILDREN[index];
  return !ch || (!pyramid[ch[0]] && !pyramid[ch[1]]);
}

export function cardAt(state: PyramidState, src: Source): CardData | null {
  if (src.kind === 'waste') return state.waste[state.waste.length - 1] ?? null;
  return state.pyramid[src.index];
}

export function isAvailable(state: PyramidState, src: Source): boolean {
  if (src.kind === 'waste') return state.waste.length > 0;
  return isExposed(state.pyramid, src.index);
}

/** Every card that can currently be used. */
export function availableSources(state: PyramidState): Source[] {
  const out: Source[] = [];
  for (let i = 0; i < PYRAMID_SIZE; i++) {
    if (isExposed(state.pyramid, i)) out.push({ kind: 'pyramid', index: i });
  }
  if (state.waste.length) out.push({ kind: 'waste' });
  return out;
}

function removeSources(state: PyramidState, srcs: Source[]): PyramidState {
  const pyramid = state.pyramid.slice();
  let waste = state.waste;
  for (const s of srcs) {
    if (s.kind === 'pyramid') pyramid[s.index] = null;
    else waste = waste.slice(0, -1);
  }
  return { ...state, pyramid, waste, removed: state.removed + srcs.length };
}

/** Remove a lone King. Returns null if not allowed. */
export function removeKing(state: PyramidState, src: Source): PyramidState | null {
  const c = cardAt(state, src);
  if (!c || c.rank !== 13 || !isAvailable(state, src)) return null;
  return removeSources(state, [src]);
}

/** Remove a pair summing to 13. Returns null if not allowed. */
export function removePair(state: PyramidState, a: Source, b: Source): PyramidState | null {
  if (a.kind === 'waste' && b.kind === 'waste') return null;
  if (a.kind === 'pyramid' && b.kind === 'pyramid' && a.index === b.index) return null;
  const ca = cardAt(state, a);
  const cb = cardAt(state, b);
  if (!ca || !cb || !isAvailable(state, a) || !isAvailable(state, b)) return null;
  if (ca.rank + cb.rank !== 13) return null;
  return removeSources(state, [a, b]);
}

export function canDraw(state: PyramidState): boolean {
  return state.stock.length > 0;
}

export function canRecycle(state: PyramidState): boolean {
  return state.stock.length === 0 && state.waste.length > 0 && state.pass < MAX_PASSES;
}

export function draw(state: PyramidState): PyramidState {
  if (!state.stock.length) return state;
  const card = state.stock[state.stock.length - 1];
  return { ...state, stock: state.stock.slice(0, -1), waste: [...state.waste, card] };
}

export function recycle(state: PyramidState): PyramidState {
  if (!canRecycle(state)) return state;
  return { ...state, stock: state.waste.slice().reverse(), waste: [], pass: state.pass + 1 };
}

export function isWon(state: PyramidState): boolean {
  return state.pyramid.every((c) => c === null);
}

export function hasAnyMove(state: PyramidState): boolean {
  if (canDraw(state) || canRecycle(state)) return true;
  const cards = availableSources(state).map((s) => cardAt(state, s)!);
  for (let i = 0; i < cards.length; i++) {
    if (cards[i].rank === 13) return true;
    for (let j = i + 1; j < cards.length; j++) {
      if (cards[i].rank + cards[j].rank === 13) return true;
    }
  }
  return false;
}

/* --------------------------------- Solver ---------------------------------- */

/**
 * Depth-first search over (pyramid mask, removed-stock mask, stock pointer,
 * pass). Stock cards are indexed in draw order; cards before the pointer are
 * on the waste, the rest are in the stock. Returns true / false, or null if
 * the node budget ran out.
 */
export function solve(pyrRanks: number[], deckRanks: number[], budget = 15000): boolean | null {
  const n = deckRanks.length;
  const full = (1 << PYRAMID_SIZE) - 1;
  // (pyramid mask, stock mask) -> lowest pass seen at each pointer position.
  const seen = new Map<number, Int8Array>();
  let nodes = 0;
  let exhausted = false;

  const exposed = (pm: number, i: number) => {
    if (pm & (1 << i)) return false;
    const ch = CHILDREN[i];
    return !ch || ((pm & (1 << ch[0])) !== 0 && (pm & (1 << ch[1])) !== 0);
  };

  const dfs = (pm: number, dm: number, ptr: number, pass: number): boolean => {
    if (pm === full) return true;
    if (++nodes > budget) {
      exhausted = true;
      return false;
    }
    const key = pm * 16777216 + dm;
    let row = seen.get(key);
    if (!row) {
      row = new Int8Array(n + 1);
      seen.set(key, row);
    }
    // A pass number at or below one already explored here is no better.
    if (row[ptr] !== 0 && row[ptr] <= pass) return false;
    row[ptr] = pass;

    let waste = -1;
    for (let i = ptr - 1; i >= 0; i--) {
      if (!(dm & (1 << i))) {
        waste = i;
        break;
      }
    }
    const exp: number[] = [];
    for (let i = 0; i < PYRAMID_SIZE; i++) if (exposed(pm, i)) exp.push(i);

    // Kings: always safe to remove at once.
    for (const i of exp) {
      if (pyrRanks[i] === 13) return dfs(pm | (1 << i), dm, ptr, pass);
    }
    if (waste >= 0 && deckRanks[waste] === 13) return dfs(pm, dm | (1 << waste), ptr, pass);

    // Pairs inside the pyramid.
    for (let a = 0; a < exp.length; a++) {
      for (let b = a + 1; b < exp.length; b++) {
        if (pyrRanks[exp[a]] + pyrRanks[exp[b]] === 13) {
          if (dfs(pm | (1 << exp[a]) | (1 << exp[b]), dm, ptr, pass)) return true;
          if (exhausted) return false;
        }
      }
    }
    // Pairs with the waste top.
    if (waste >= 0) {
      for (const i of exp) {
        if (pyrRanks[i] + deckRanks[waste] === 13) {
          if (dfs(pm | (1 << i), dm | (1 << waste), ptr, pass)) return true;
          if (exhausted) return false;
        }
      }
    }
    // Draw.
    let next = -1;
    for (let i = ptr; i < n; i++) {
      if (!(dm & (1 << i))) {
        next = i;
        break;
      }
    }
    if (next >= 0) return dfs(pm, dm, next + 1, pass);
    if (pass < MAX_PASSES && waste >= 0) return dfs(pm, dm, 0, pass + 1);
    return false;
  };

  return dfs(0, 0, 0, 1) ? true : exhausted ? null : false;
}

/* ------------------------------- Difficulty -------------------------------- */

export type PyramidDifficulty = 'easy' | 'normal';
export const PYRAMID_DIFFICULTIES: readonly PyramidDifficulty[] = ['easy', 'normal'];

/**
 * A plain player with no lookahead: Kings first, then pairs inside the
 * pyramid, then pairs with the waste, then draw / recycle. True if it wins.
 */
export function simplePlayerWins(start: PyramidState): boolean {
  let state = start;
  for (let step = 0; step < 400; step++) {
    if (isWon(state)) return true;
    const srcs = availableSources(state);
    let next: PyramidState | null = null;
    for (const s of srcs) {
      next = removeKing(state, s);
      if (next) break;
    }
    // Pyramid-only pairs first (b > a keeps the waste last in each pair).
    for (let pass = 0; pass < 2 && !next; pass++) {
      for (let a = 0; a < srcs.length && !next; a++) {
        for (let b = a + 1; b < srcs.length && !next; b++) {
          const usesWaste = srcs[a].kind === 'waste' || srcs[b].kind === 'waste';
          if (usesWaste === (pass === 1)) next = removePair(state, srcs[a], srcs[b]);
        }
      }
    }
    if (!next && canDraw(state)) next = draw(state);
    if (!next && canRecycle(state)) next = recycle(state);
    if (!next) return false;
    state = next;
  }
  return isWon(state);
}

/**
 * Deal a round, preferring one the solver proves winnable. Easy deals are
 * also ones the simple no-lookahead player wins.
 */
export function createPyramidGame(difficulty: PyramidDifficulty = 'normal'): PyramidState {
  let fallback: PyramidState | null = null;
  let proven: PyramidState | null = null;
  const attempts = difficulty === 'easy' ? 80 : 40;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const deck = shuffledDeck();
    const pyramid = deck.slice(0, PYRAMID_SIZE);
    const stock = deck.slice(PYRAMID_SIZE);
    const state: PyramidState = { pyramid, stock, waste: [], pass: 1, removed: 0 };
    // Draw order is stock from the end backwards.
    const deckRanks = stock.map((c) => c.rank as number).reverse();
    const verdict = solve(
      pyramid.map((c) => c.rank),
      deckRanks
    );
    if (verdict === true) {
      if (difficulty === 'normal' || simplePlayerWins(state)) return state;
      proven ??= state;
    }
    if (verdict === null && !fallback) fallback = state;
  }
  return proven ?? fallback ?? createPyramidGameUnchecked();
}

function createPyramidGameUnchecked(): PyramidState {
  const deck = shuffledDeck();
  return { pyramid: deck.slice(0, PYRAMID_SIZE), stock: deck.slice(PYRAMID_SIZE), waste: [], pass: 1, removed: 0 };
}
