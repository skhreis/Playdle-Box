import type { CardData, Rank, Suit } from '../../components/cards';

/**
 * Tri Peaks solitaire.
 *
 * 28 cards in three overlapping peaks (rows of 3, 6, 9 and 10 cards). The
 * bottom row starts face up; a card flips face up once both cards covering it
 * are gone. An exposed card can go to the waste when it is one rank above or
 * below the waste top (Ace and King wrap). Drawing from the stock replaces the
 * waste top and breaks the streak.
 */

export const TABLEAU_SIZE = 28;
export const ROW_SIZES = [3, 6, 9, 10];
export const ROW_STARTS = [0, 3, 9, 18];

export interface Slot {
  row: number;
  /** Horizontal position in card widths, left edge. */
  x: number;
  /** Indices of the cards that cover this one. */
  coveredBy: number[];
}

export const SLOTS: Slot[] = (() => {
  const slots: Slot[] = [];
  for (let p = 0; p < 3; p++) slots.push({ row: 0, x: 3 * p + 1.5, coveredBy: [3 + 2 * p, 4 + 2 * p] });
  for (let i = 0; i < 6; i++) {
    const p = Math.floor(i / 2);
    const k = i % 2;
    const left = 9 + 3 * p + k;
    slots.push({ row: 1, x: 3 * p + k + 1, coveredBy: [left, left + 1] });
  }
  for (let i = 0; i < 9; i++) slots.push({ row: 2, x: i + 0.5, coveredBy: [18 + i, 19 + i] });
  for (let i = 0; i < 10; i++) slots.push({ row: 3, x: i, coveredBy: [] });
  return slots;
})();

export interface TriPeaksState {
  /** 28 slots; null = played. faceUp tracks whether the card is revealed. */
  tableau: (CardData | null)[];
  /** Face-down stock; top = last. */
  stock: CardData[];
  /** Waste pile; top = last. */
  waste: CardData[];
  streak: number;
  bestStreak: number;
  score: number;
  peaksCleared: number;
}

export function isExposed(tableau: (CardData | null)[], i: number): boolean {
  return !!tableau[i] && SLOTS[i].coveredBy.every((c) => !tableau[c]);
}

export function isAdjacent(a: number, b: number): boolean {
  const d = Math.abs(a - b);
  return d === 1 || d === 12;
}

export function canPlay(state: TriPeaksState, i: number): boolean {
  const top = state.waste[state.waste.length - 1];
  const card = state.tableau[i];
  return !!top && !!card && isExposed(state.tableau, i) && isAdjacent(card.rank, top.rank);
}

export function hasPlay(state: TriPeaksState): boolean {
  for (let i = 0; i < TABLEAU_SIZE; i++) if (canPlay(state, i)) return true;
  return false;
}

export function isWon(state: TriPeaksState): boolean {
  return state.tableau.every((c) => c === null);
}

export function isStuck(state: TriPeaksState): boolean {
  return !isWon(state) && state.stock.length === 0 && !hasPlay(state);
}

/** Move an exposed card to the waste. Returns null if illegal. */
export function play(state: TriPeaksState, i: number): TriPeaksState | null {
  if (!canPlay(state, i)) return null;
  const card = state.tableau[i]!;
  const tableau = state.tableau.slice();
  tableau[i] = null;
  // Reveal cards whose cover is now gone.
  for (let j = 0; j < TABLEAU_SIZE; j++) {
    const c = tableau[j];
    if (c && !c.faceUp && isExposed(tableau, j)) tableau[j] = { ...c, faceUp: true };
  }
  const streak = state.streak + 1;
  let score = state.score + 10 * streak;
  let peaksCleared = state.peaksCleared;
  if (i < 3) {
    peaksCleared += 1;
    score += 50;
  }
  const next: TriPeaksState = {
    ...state,
    tableau,
    waste: [...state.waste, { ...card, faceUp: true }],
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
    score,
    peaksCleared,
  };
  if (isWon(next)) next.score += 100 + 20 * next.stock.length;
  return next;
}

export function draw(state: TriPeaksState): TriPeaksState {
  if (!state.stock.length) return state;
  const card = state.stock[state.stock.length - 1];
  return {
    ...state,
    stock: state.stock.slice(0, -1),
    waste: [...state.waste, { ...card, faceUp: true }],
    streak: 0,
  };
}

/* --------------------------------- Solver ---------------------------------- */

/** DFS over (removed mask, stock pointer, waste rank). null = budget ran out. */
export function solve(tabRanks: number[], stockRanks: number[], firstWaste: number, budget = 40000): boolean | null {
  const full = (1 << TABLEAU_SIZE) - 1;
  const seen = new Set<number>();
  let nodes = 0;
  let exhausted = false;
  const exposed = (m: number, i: number) =>
    !(m & (1 << i)) && SLOTS[i].coveredBy.every((c) => (m & (1 << c)) !== 0);

  const dfs = (m: number, ptr: number, waste: number): boolean => {
    if (m === full) return true;
    if (++nodes > budget) {
      exhausted = true;
      return false;
    }
    const key = m * 512 + ptr * 16 + waste;
    if (seen.has(key)) return false;
    seen.add(key);
    for (let i = 0; i < TABLEAU_SIZE; i++) {
      if (exposed(m, i) && isAdjacent(tabRanks[i], waste)) {
        if (dfs(m | (1 << i), ptr, tabRanks[i])) return true;
        if (exhausted) return false;
      }
    }
    if (ptr < stockRanks.length) return dfs(m, ptr + 1, stockRanks[ptr]);
    return false;
  };
  const v = dfs(0, 0, firstWaste);
  return v ? true : exhausted ? null : false;
}

function deal(): TriPeaksState {
  const deck = shuffledDeck();
  const tableau = deck.slice(0, TABLEAU_SIZE).map((c, i) => ({ ...c, faceUp: i >= 18 }));
  const waste = [{ ...deck[TABLEAU_SIZE], faceUp: true }];
  const stock = deck.slice(TABLEAU_SIZE + 1).map((c) => ({ ...c, faceUp: false }));
  return { tableau, stock, waste, streak: 0, bestStreak: 0, score: 0, peaksCleared: 0 };
}

/* ------------------------------- Difficulty -------------------------------- */

export type TriPeaksDifficulty = 'easy' | 'normal';
export const TRIPEAKS_DIFFICULTIES: readonly TriPeaksDifficulty[] = ['easy', 'normal'];

/** Longest run of plays using only face-up cards (what a player can see). */
function visibleChain(state: TriPeaksState, depth: number): number {
  if (depth === 0) return 0;
  let best = 0;
  for (let i = 0; i < TABLEAU_SIZE; i++) {
    if (!state.tableau[i]?.faceUp || !canPlay(state, i)) continue;
    best = Math.max(best, 1 + visibleChain(play(state, i)!, depth - 1));
  }
  return best;
}

/**
 * A plain player who never peeks at face-down cards: plays the card that
 * starts the longest visible run, otherwise draws. True if it clears the board.
 */
export function simplePlayerWins(start: TriPeaksState): boolean {
  let state = start;
  for (let step = 0; step < 120; step++) {
    if (isWon(state)) return true;
    let bestI = -1;
    let best = -1;
    for (let i = 0; i < TABLEAU_SIZE; i++) {
      if (!canPlay(state, i)) continue;
      const v = visibleChain(play(state, i)!, 3);
      if (v > best) {
        best = v;
        bestI = i;
      }
    }
    if (bestI >= 0) state = play(state, bestI)!;
    else if (state.stock.length) state = draw(state);
    else return false;
  }
  return isWon(state);
}

/**
 * Deal a round, preferring one the solver proves winnable. Easy deals are
 * also ones a simple left-to-right player wins without lookahead.
 */
export function createTriPeaksGame(difficulty: TriPeaksDifficulty = 'normal'): TriPeaksState {
  let fallback: TriPeaksState | null = null;
  let proven: TriPeaksState | null = null;
  const attempts = difficulty === 'easy' ? 80 : 40;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const state = deal();
    const verdict = solve(
      state.tableau.map((c) => c!.rank),
      state.stock.map((c) => c.rank as number).reverse(),
      state.waste[0].rank
    );
    if (verdict === true) {
      if (difficulty === 'normal' || simplePlayerWins(state)) return state;
      proven ??= state;
    }
    if (verdict === null && !fallback) fallback = state;
  }
  return proven ?? fallback ?? deal();
}

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

function shuffledDeck(): CardData[] {
  const deck: CardData[] = [];
  for (const suit of SUITS) {
    for (let r = 1; r <= 13; r++) deck.push({ id: `${suit}-${r}`, suit, rank: r as Rank, faceUp: true });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
