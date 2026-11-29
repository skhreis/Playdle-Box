/**
 * Gin Rummy engine (pure, no React). Player 0 = you, player 1 = AI.
 */
import type { CardData, Rank, Suit } from '../../components/PlayingCard';

export type GinPhase = 'draw' | 'discard' | 'round_end' | 'match_end';

export interface Meld {
  kind: 'set' | 'run';
  cards: CardData[];
}

export interface Arrangement {
  melds: Meld[];
  deadwood: CardData[];
  deadwoodValue: number;
}

export interface GinSummary {
  /** null = the stock ran out and the hand is a draw. */
  knocker: 0 | 1 | null;
  gin: boolean;
  undercut: boolean;
  knockerMelds: Meld[];
  knockerDeadwood: CardData[];
  knockerValue: number;
  defenderMelds: Meld[];
  defenderDeadwood: CardData[];
  layoffs: CardData[];
  defenderValue: number;
  winner: 0 | 1 | null;
  points: number;
}

export interface GinState {
  hands: [CardData[], CardData[]];
  stock: CardData[];
  discard: CardData[];
  current: 0 | 1;
  phase: GinPhase;
  /** A card taken from the discard pile may not be thrown back the same turn. */
  takenFromDiscard: string | null;
  /** The card the current player just drew (display only). */
  drawn: string | null;
  scores: [number, number];
  target: number;
  dealer: 0 | 1;
  hand: number;
  summary: GinSummary | null;
}

const SUITS: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
const SUIT_ORDER: Record<Suit, number> = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };

export const cardValue = (c: CardData): number => Math.min(10, c.rank);

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function createDeck(): CardData[] {
  const deck: CardData[] = [];
  for (const suit of SUITS) {
    for (let r = 1; r <= 13; r++) deck.push({ id: `${suit}-${r}`, suit, rank: r as Rank });
  }
  return deck;
}

/* --------------------------------- Melds --------------------------------- */

export function allMelds(hand: CardData[]): Meld[] {
  const melds: Meld[] = [];
  // Sets
  const byRank = new Map<number, CardData[]>();
  for (const c of hand) byRank.set(c.rank, [...(byRank.get(c.rank) ?? []), c]);
  for (const group of byRank.values()) {
    if (group.length < 3) continue;
    if (group.length === 4) {
      melds.push({ kind: 'set', cards: group });
      for (let skip = 0; skip < 4; skip++) {
        melds.push({ kind: 'set', cards: group.filter((_, i) => i !== skip) });
      }
    } else {
      melds.push({ kind: 'set', cards: group });
    }
  }
  // Runs (ace low)
  for (const suit of SUITS) {
    const cards = hand.filter((c) => c.suit === suit).sort((a, b) => a.rank - b.rank);
    for (let i = 0; i < cards.length; i++) {
      let j = i;
      while (j + 1 < cards.length && cards[j + 1].rank === cards[j].rank + 1) {
        j++;
        if (j - i + 1 >= 3) melds.push({ kind: 'run', cards: cards.slice(i, j + 1) });
      }
    }
  }
  return melds;
}

/** Meld arrangement with the lowest deadwood. */
export function bestArrangement(hand: CardData[]): Arrangement {
  const melds = allMelds(hand);
  const index = new Map(hand.map((c, i) => [c.id, i]));
  const masks = melds.map((m) => m.cards.reduce((acc, c) => acc | (1 << index.get(c.id)!), 0));
  const values = melds.map((m) => m.cards.reduce((acc, c) => acc + cardValue(c), 0));

  let bestValue = -1;
  let bestPick: number[] = [];
  const pick: number[] = [];
  const search = (start: number, used: number, value: number) => {
    if (value > bestValue) {
      bestValue = value;
      bestPick = [...pick];
    }
    for (let i = start; i < melds.length; i++) {
      if (masks[i] & used) continue;
      pick.push(i);
      search(i + 1, used | masks[i], value + values[i]);
      pick.pop();
    }
  };
  search(0, 0, 0);

  const chosen = bestPick.map((i) => melds[i]);
  const melded = new Set(chosen.flatMap((m) => m.cards.map((c) => c.id)));
  const deadwood = hand.filter((c) => !melded.has(c.id));
  return {
    melds: chosen,
    deadwood,
    deadwoodValue: deadwood.reduce((acc, c) => acc + cardValue(c), 0),
  };
}

/** Deadwood left after discarding `cardId` from an 11-card hand. */
export function deadwoodAfterDiscard(hand: CardData[], cardId: string): number {
  return bestArrangement(hand.filter((c) => c.id !== cardId)).deadwoodValue;
}

export function canKnockWith(s: GinState, cardId: string): boolean {
  if (s.phase !== 'discard' || s.current !== 0 || cardId === s.takenFromDiscard) return false;
  const hand = s.hands[0];
  if (!hand.some((c) => c.id === cardId)) return false;
  return deadwoodAfterDiscard(hand, cardId) <= 10;
}

export function sortCards(cards: CardData[], by: 'rank' | 'suit'): CardData[] {
  return [...cards].sort((a, b) =>
    by === 'rank'
      ? a.rank - b.rank || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit]
      : SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.rank - b.rank
  );
}

/* --------------------------------- Flow --------------------------------- */

function dealHand(scores: [number, number], target: number, dealer: 0 | 1, hand: number): GinState {
  const deck = shuffle(createDeck());
  const hands: [CardData[], CardData[]] = [deck.slice(0, 10), deck.slice(10, 20)];
  const first: 0 | 1 = dealer === 0 ? 1 : 0;
  return {
    hands,
    discard: [deck[20]],
    stock: deck.slice(21),
    current: first,
    phase: 'draw',
    takenFromDiscard: null,
    drawn: null,
    scores,
    target,
    dealer,
    hand,
    summary: null,
  };
}

export function createGinMatch(target = 100): GinState {
  // You go first in the opening hand
  return dealHand([0, 0], target, 1, 1);
}

export function nextHand(s: GinState): GinState {
  if (s.phase !== 'round_end') return s;
  return dealHand(s.scores, s.target, s.dealer === 0 ? 1 : 0, s.hand + 1);
}

export function drawFromStock(s: GinState, p: 0 | 1): GinState {
  if (s.phase !== 'draw' || s.current !== p || s.stock.length === 0) return s;
  const [card, ...stock] = s.stock;
  const hands: [CardData[], CardData[]] = [...s.hands];
  hands[p] = [...hands[p], card];
  return { ...s, hands, stock, phase: 'discard', takenFromDiscard: null, drawn: card.id };
}

export function drawFromDiscard(s: GinState, p: 0 | 1): GinState {
  if (s.phase !== 'draw' || s.current !== p || s.discard.length === 0) return s;
  const card = s.discard[s.discard.length - 1];
  const hands: [CardData[], CardData[]] = [...s.hands];
  hands[p] = [...hands[p], card];
  return {
    ...s,
    hands,
    discard: s.discard.slice(0, -1),
    phase: 'discard',
    takenFromDiscard: card.id,
    drawn: card.id,
  };
}

export function discardCard(s: GinState, p: 0 | 1, cardId: string): GinState {
  if (s.phase !== 'discard' || s.current !== p || cardId === s.takenFromDiscard) return s;
  const card = s.hands[p].find((c) => c.id === cardId);
  if (!card) return s;
  const hands: [CardData[], CardData[]] = [...s.hands];
  hands[p] = hands[p].filter((c) => c.id !== cardId);
  const next: GinState = {
    ...s,
    hands,
    discard: [...s.discard, card],
    current: p === 0 ? 1 : 0,
    phase: 'draw',
    takenFromDiscard: null,
    drawn: null,
  };
  // Only two cards left in the stock: the hand is a draw
  if (next.stock.length <= 2) {
    const a = bestArrangement(hands[p]);
    const b = bestArrangement(hands[p === 0 ? 1 : 0]);
    return {
      ...next,
      phase: 'round_end',
      summary: {
        knocker: null,
        gin: false,
        undercut: false,
        knockerMelds: a.melds,
        knockerDeadwood: a.deadwood,
        knockerValue: a.deadwoodValue,
        defenderMelds: b.melds,
        defenderDeadwood: b.deadwood,
        layoffs: [],
        defenderValue: b.deadwoodValue,
        winner: null,
        points: 0,
      },
    };
  }
  return next;
}

/** Lays deadwood onto the knocker's melds, extending sets and runs. */
function layOff(melds: Meld[], deadwood: CardData[]): { laid: CardData[]; remaining: CardData[] } {
  const groups = melds.map((m) => ({ kind: m.kind, cards: [...m.cards] }));
  let remaining = [...deadwood];
  const laid: CardData[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of remaining) {
      const target = groups.find((g) => {
        if (g.kind === 'set') return g.cards.length < 4 && g.cards[0].rank === c.rank;
        if (g.cards[0].suit !== c.suit) return false;
        const lo = Math.min(...g.cards.map((x) => x.rank));
        const hi = Math.max(...g.cards.map((x) => x.rank));
        return c.rank === lo - 1 || c.rank === hi + 1;
      });
      if (target) {
        target.cards.push(c);
        laid.push(c);
        remaining = remaining.filter((x) => x.id !== c.id);
        changed = true;
        break;
      }
    }
  }
  return { laid, remaining };
}

export function knock(s: GinState, p: 0 | 1, cardId: string): GinState {
  if (s.phase !== 'discard' || s.current !== p || cardId === s.takenFromDiscard) return s;
  const card = s.hands[p].find((c) => c.id === cardId);
  if (!card) return s;
  const knockHand = s.hands[p].filter((c) => c.id !== cardId);
  const k = bestArrangement(knockHand);
  if (k.deadwoodValue > 10) return s;

  const d: 0 | 1 = p === 0 ? 1 : 0;
  const def = bestArrangement(s.hands[d]);
  const gin = k.deadwoodValue === 0;
  const { laid, remaining } = gin
    ? { laid: [] as CardData[], remaining: def.deadwood }
    : layOff(k.melds, def.deadwood);
  const defValue = remaining.reduce((acc, c) => acc + cardValue(c), 0);

  let winner: 0 | 1;
  let points: number;
  let undercut = false;
  if (gin) {
    winner = p;
    points = defValue + 25;
  } else if (defValue <= k.deadwoodValue) {
    winner = d;
    undercut = true;
    points = k.deadwoodValue - defValue + 25;
  } else {
    winner = p;
    points = defValue - k.deadwoodValue;
  }

  const scores: [number, number] = [s.scores[0], s.scores[1]];
  scores[winner] += points;
  const hands: [CardData[], CardData[]] = [...s.hands];
  hands[p] = knockHand;
  return {
    ...s,
    hands,
    discard: [...s.discard, card],
    scores,
    takenFromDiscard: null,
    drawn: null,
    phase: scores[winner] >= s.target ? 'match_end' : 'round_end',
    summary: {
      knocker: p,
      gin,
      undercut,
      knockerMelds: k.melds,
      knockerDeadwood: k.deadwood,
      knockerValue: k.deadwoodValue,
      defenderMelds: def.melds,
      defenderDeadwood: remaining,
      layoffs: laid,
      defenderValue: defValue,
      winner,
      points,
    },
  };
}

/* ----------------------------------- AI ----------------------------------- */

/** Best card to throw from an 11-card hand: lowest resulting deadwood, then highest card. */
function bestDiscard(hand: CardData[], forbidden: string | null): { card: CardData; deadwood: number } {
  let best: { card: CardData; deadwood: number } | null = null;
  for (const c of hand) {
    if (c.id === forbidden) continue;
    const dw = deadwoodAfterDiscard(hand, c.id);
    if (!best || dw < best.deadwood || (dw === best.deadwood && cardValue(c) > cardValue(best.card))) {
      best = { card: c, deadwood: dw };
    }
  }
  return best!;
}

export function aiDraw(s: GinState): GinState {
  const hand = s.hands[1];
  const top = s.discard[s.discard.length - 1];
  if (top) {
    const withTop = [...hand, top];
    const arr = bestArrangement(withTop);
    const usesTop = arr.melds.some((m) => m.cards.some((c) => c.id === top.id));
    const now = bestArrangement(hand).deadwoodValue;
    if (usesTop && bestDiscard(withTop, top.id).deadwood < now) return drawFromDiscard(s, 1);
  }
  if (s.stock.length === 0) return drawFromDiscard(s, 1);
  return drawFromStock(s, 1);
}

export function aiDiscard(s: GinState): GinState {
  const { card, deadwood } = bestDiscard(s.hands[1], s.takenFromDiscard);
  if (deadwood === 0) return knock(s, 1, card.id);
  if (deadwood <= 10) {
    // Sometimes hold a low hand early to go for gin
    const holdForGin = deadwood <= 4 && s.stock.length > 14 && Math.random() < 0.35;
    if (!holdForGin) return knock(s, 1, card.id);
  }
  return discardCard(s, 1, card.id);
}
