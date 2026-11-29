import { CardData, isRedSuit, Rank, Suit } from '../../components/PlayingCard';

export const COLUMN_COUNT = 8;
export const CELL_COUNT = 4;
export const SUIT_ORDER: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export interface FreeCellState {
  columns: CardData[][];
  cells: (CardData | null)[];
  /** One pile per suit, in SUIT_ORDER. */
  foundations: CardData[][];
  moves: number;
}

export type Source = { kind: 'tableau'; col: number; index: number } | { kind: 'cell'; idx: number };
export type Target =
  | { kind: 'tableau'; col: number }
  | { kind: 'cell'; idx: number }
  | { kind: 'foundation' };

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Random deal (random FreeCell deals are solvable ~99.99% of the time). */
export function createFreeCellGame(): FreeCellState {
  const deck: CardData[] = [];
  for (const suit of SUIT_ORDER) {
    for (let r = 1; r <= 13; r++) deck.push({ id: `${suit}-${r}`, suit, rank: r as Rank, faceUp: true });
  }
  const cards = shuffle(deck);
  const columns: CardData[][] = Array.from({ length: COLUMN_COUNT }, () => []);
  cards.forEach((card, i) => columns[i % COLUMN_COUNT].push(card));
  return {
    columns,
    cells: Array.from({ length: CELL_COUNT }, () => null),
    foundations: SUIT_ORDER.map(() => []),
    moves: 0,
  };
}

/** Descending by one with alternating colours. */
export function isAltRun(cards: CardData[]): boolean {
  for (let i = 1; i < cards.length; i++) {
    const a = cards[i - 1];
    const b = cards[i];
    if (b.rank !== a.rank - 1 || isRedSuit(a.suit) === isRedSuit(b.suit)) return false;
  }
  return cards.length > 0;
}

export function cardsFrom(state: FreeCellState, src: Source): CardData[] {
  if (src.kind === 'cell') {
    const c = state.cells[src.idx];
    return c ? [c] : [];
  }
  const col = state.columns[src.col];
  if (!col || src.index < 0 || src.index >= col.length) return [];
  return col.slice(src.index);
}

/** Largest run that can move at once: (free cells + 1) x 2^(empty columns). */
export function maxMovable(state: FreeCellState, toEmptyColumn: boolean): number {
  const free = state.cells.filter((c) => c === null).length;
  let empty = state.columns.filter((c) => c.length === 0).length;
  if (toEmptyColumn) empty -= 1;
  return (free + 1) * Math.pow(2, Math.max(0, empty));
}

export function canMove(state: FreeCellState, src: Source, target: Target): boolean {
  const cards = cardsFrom(state, src);
  if (cards.length === 0 || !isAltRun(cards)) return false;
  const first = cards[0];
  if (target.kind === 'cell') {
    if (cards.length !== 1 || state.cells[target.idx] !== null) return false;
    return !(src.kind === 'cell' && src.idx === target.idx);
  }
  if (target.kind === 'foundation') {
    if (cards.length !== 1) return false;
    const pile = state.foundations[SUIT_ORDER.indexOf(first.suit)];
    return first.rank === pile.length + 1;
  }
  if (src.kind === 'tableau' && src.col === target.col) return false;
  const dst = state.columns[target.col];
  if (cards.length > maxMovable(state, dst.length === 0)) return false;
  if (dst.length === 0) return true;
  const top = dst[dst.length - 1];
  return top.rank === first.rank + 1 && isRedSuit(top.suit) !== isRedSuit(first.suit);
}

export function applyMove(state: FreeCellState, src: Source, target: Target): FreeCellState {
  const cards = cardsFrom(state, src);
  const columns = state.columns.slice();
  const cells = state.cells.slice();
  const foundations = state.foundations.slice();
  if (src.kind === 'cell') cells[src.idx] = null;
  else columns[src.col] = columns[src.col].slice(0, src.index);
  if (target.kind === 'cell') cells[target.idx] = cards[0];
  else if (target.kind === 'foundation') {
    const f = SUIT_ORDER.indexOf(cards[0].suit);
    foundations[f] = [...foundations[f], cards[0]];
  } else columns[target.col] = [...columns[target.col], ...cards];
  return { columns, cells, foundations, moves: state.moves + 1 };
}

function allTargets(state: FreeCellState): Target[] {
  const targets: Target[] = [{ kind: 'foundation' }];
  const freeCell = state.cells.findIndex((c) => c === null);
  if (freeCell >= 0) targets.push({ kind: 'cell', idx: freeCell });
  for (let col = 0; col < COLUMN_COUNT; col++) targets.push({ kind: 'tableau', col });
  return targets;
}

export function hasLegalMove(state: FreeCellState): boolean {
  const targets = allTargets(state);
  const sources: Source[] = [];
  state.cells.forEach((c, idx) => {
    if (c) sources.push({ kind: 'cell', idx });
  });
  state.columns.forEach((col, c) => {
    for (let i = col.length - 1; i >= 0; i--) {
      if (!isAltRun(col.slice(i))) break;
      sources.push({ kind: 'tableau', col: c, index: i });
    }
  });
  return sources.some((s) => targets.some((t) => canMove(state, s, t)));
}

export function isWon(state: FreeCellState): boolean {
  return state.foundations.every((f) => f.length === 13);
}

export function foundationCount(state: FreeCellState): number {
  return state.foundations.reduce((n, f) => n + f.length, 0);
}

export function freeCellScore(state: FreeCellState): number {
  return Math.max(100, 1000 - state.moves * 2);
}
