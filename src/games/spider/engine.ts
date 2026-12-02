import type { CardData, Rank, Suit } from '../../components/cards';

export type SuitCount = 1 | 2 | 4;

export interface SpiderState {
  suits: SuitCount;
  columns: CardData[][];
  stock: CardData[];
  /** Completed K..A runs, in the order they were finished. */
  completed: CardData[][];
  moves: number;
}

export const COLUMN_COUNT = 10;
export const RUNS_TO_WIN = 8;

const SUIT_SETS: Record<SuitCount, Suit[]> = {
  1: ['spades'],
  2: ['spades', 'hearts'],
  4: ['spades', 'hearts', 'diamonds', 'clubs'],
};

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function flipTop(col: CardData[]): CardData[] {
  if (col.length === 0) return col;
  const top = col[col.length - 1];
  if (top.faceUp !== false) return col;
  return [...col.slice(0, -1), { ...top, faceUp: true }];
}

export function createSpiderGame(suits: SuitCount): SpiderState {
  const suitList = SUIT_SETS[suits];
  const deck: CardData[] = [];
  for (let set = 0; set < 8; set++) {
    const suit = suitList[set % suitList.length];
    for (let r = 1; r <= 13; r++) {
      deck.push({ id: `${suit}-${r}-${set}`, suit, rank: r as Rank, faceUp: false });
    }
  }
  const cards = shuffle(deck);
  const columns: CardData[][] = [];
  let k = 0;
  for (let c = 0; c < COLUMN_COUNT; c++) {
    const n = c < 4 ? 6 : 5;
    const col = cards.slice(k, k + n).map((card) => ({ ...card }));
    k += n;
    col[col.length - 1].faceUp = true;
    columns.push(col);
  }
  return { suits, columns, stock: cards.slice(k), completed: [], moves: 0 };
}

/** True when cards[index..] are face up, one suit, and descend by one. */
export function isRunFrom(col: CardData[], index: number): boolean {
  if (index < 0 || index >= col.length) return false;
  for (let i = index; i < col.length; i++) {
    const c = col[i];
    if (c.faceUp === false) return false;
    if (i > index) {
      const p = col[i - 1];
      if (c.suit !== p.suit || c.rank !== p.rank - 1) return false;
    }
  }
  return true;
}

export function canMove(state: SpiderState, from: number, index: number, to: number): boolean {
  if (from === to) return false;
  const src = state.columns[from];
  const dst = state.columns[to];
  if (!src || !dst || !isRunFrom(src, index)) return false;
  if (dst.length === 0) return true;
  const top = dst[dst.length - 1];
  return top.faceUp !== false && top.rank === src[index].rank + 1;
}

export function applyMove(state: SpiderState, from: number, index: number, to: number): SpiderState {
  const columns = state.columns.slice();
  const moving = columns[from].slice(index);
  columns[from] = flipTop(columns[from].slice(0, index));
  columns[to] = [...columns[to], ...moving];
  return { ...state, columns, moves: state.moves + 1 };
}

/**
 * A row can be dealt when no column is empty. When fewer cards than columns
 * are left on the table the gaps can never all be filled, so dealing is
 * allowed anyway (otherwise the game would soft-lock with stock left).
 */
export function canDeal(state: SpiderState): boolean {
  if (state.stock.length < COLUMN_COUNT) return false;
  if (state.columns.every((c) => c.length > 0)) return true;
  return state.columns.reduce((n, c) => n + c.length, 0) < COLUMN_COUNT;
}

export function dealRow(state: SpiderState): SpiderState {
  const stock = state.stock.slice();
  const columns = state.columns.map((col) => {
    const card = stock.pop();
    return card ? [...col, { ...card, faceUp: true }] : col;
  });
  return { ...state, columns, stock, moves: state.moves + 1 };
}

/** Index of a column ending in a full same-suit K..A run, or -1. */
export function findCompleteRun(state: SpiderState): number {
  return state.columns.findIndex((col) => {
    if (col.length < 13) return false;
    const start = col.length - 13;
    return col[start].rank === 13 && isRunFrom(col, start);
  });
}

export function removeRun(state: SpiderState, colIndex: number): SpiderState {
  const columns = state.columns.slice();
  const col = columns[colIndex];
  const run = col.slice(col.length - 13);
  columns[colIndex] = flipTop(col.slice(0, col.length - 13));
  return { ...state, columns, completed: [...state.completed, run] };
}

export function hasLegalMove(state: SpiderState): boolean {
  if (canDeal(state)) return true;
  for (let from = 0; from < COLUMN_COUNT; from++) {
    const col = state.columns[from];
    for (let i = col.length - 1; i >= 0; i--) {
      if (!isRunFrom(col, i)) break;
      for (let to = 0; to < COLUMN_COUNT; to++) {
        if (canMove(state, from, i, to)) return true;
      }
    }
  }
  return false;
}

export function isWon(state: SpiderState): boolean {
  return state.completed.length >= RUNS_TO_WIN;
}

export function spiderScore(state: SpiderState): number {
  return Math.max(0, 500 - state.moves + 100 * state.completed.length);
}
