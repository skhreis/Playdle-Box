import type { CardData, Rank, Suit } from '../../components/cards';

/**
 * Crazy Eights, 4 players (0 = you, then 1..3 clockwise), 5 cards each.
 *
 * Play a card matching the top discard's suit (or the suit called by an 8) or
 * its rank. Eights are wild and the player names the next suit. A player who
 * cannot play draws one card at a time, up to 3; after that (or with nothing
 * left to draw) they pass. First to empty their hand wins.
 */

export const PLAYERS = 4;
export const HAND_SIZE = 5;
export const MAX_DRAWS = 3;
export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export interface CrazyEightsState {
  hands: CardData[][];
  /** Face-down draw pile; top = last. */
  drawPile: CardData[];
  /** Discards; top = last. */
  discard: CardData[];
  /** Suit to follow (the top card's suit, or the suit called with an 8). */
  activeSuit: Suit;
  turn: number;
  /** Cards drawn by the current player this turn. */
  drawsThisTurn: number;
  /** Consecutive passes, to end a fully blocked round. */
  passes: number;
  winner: number | null;
  /** True when the round ended because nobody could move. */
  blocked: boolean;
  /**
   * Public information for the AI: per player, the suits they were seen to be
   * out of (they had to draw or pass on that suit and have not played it since).
   */
  shortSuits: Suit[][];
}

export type Difficulty = 'easy' | 'medium' | 'hard';

function markShort(state: CrazyEightsState, p: number): Suit[][] {
  const cur = state.shortSuits?.[p] ?? [];
  if (cur.includes(state.activeSuit)) return state.shortSuits;
  const out = (state.shortSuits ?? [[], [], [], []]).slice();
  out[p] = [...cur, state.activeSuit];
  return out;
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newDeck(): CardData[] {
  const deck: CardData[] = [];
  for (const suit of SUITS) {
    for (let r = 1; r <= 13; r++) deck.push({ id: `${suit}-${r}`, suit, rank: r as Rank, faceUp: true });
  }
  return shuffle(deck);
}

const SUIT_ORDER: Record<Suit, number> = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };

export function sortHand(hand: CardData[]): CardData[] {
  return hand
    .slice()
    .sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.rank - b.rank);
}

export function createCrazyEightsGame(): CrazyEightsState {
  const deck = newDeck();
  const hands: CardData[][] = [];
  for (let p = 0; p < PLAYERS; p++) hands.push(deck.splice(0, HAND_SIZE));
  hands[0] = sortHand(hands[0]);
  // Starter must not be an 8: bury eights back in the pile.
  let starterIdx = deck.findIndex((c) => c.rank !== 8);
  if (starterIdx < 0) starterIdx = 0;
  const [starter] = deck.splice(starterIdx, 1);
  return {
    hands,
    drawPile: deck,
    discard: [starter],
    activeSuit: starter.suit,
    turn: 0,
    drawsThisTurn: 0,
    passes: 0,
    winner: null,
    blocked: false,
    shortSuits: [[], [], [], []],
  };
}

export function topCard(state: CrazyEightsState): CardData {
  return state.discard[state.discard.length - 1];
}

export function isPlayable(state: CrazyEightsState, card: CardData): boolean {
  if (card.rank === 8) return true;
  return card.suit === state.activeSuit || card.rank === topCard(state).rank;
}

export function playableCards(state: CrazyEightsState, player: number): CardData[] {
  return state.hands[player].filter((c) => isPlayable(state, c));
}

/** Cards left to draw, counting discards that would be reshuffled in. */
export function drawableCount(state: CrazyEightsState): number {
  return state.drawPile.length + Math.max(0, state.discard.length - 1);
}

export function canDraw(state: CrazyEightsState, player: number): boolean {
  return (
    state.winner === null &&
    state.turn === player &&
    state.drawsThisTurn < MAX_DRAWS &&
    playableCards(state, player).length === 0 &&
    drawableCount(state) > 0
  );
}

export function canPass(state: CrazyEightsState, player: number): boolean {
  return (
    state.winner === null &&
    state.turn === player &&
    playableCards(state, player).length === 0 &&
    !canDraw(state, player)
  );
}

function advance(state: CrazyEightsState): CrazyEightsState {
  return { ...state, turn: (state.turn + 1) % PLAYERS, drawsThisTurn: 0 };
}

/** Lowest card count wins a blocked round; ties go to the lower pip total, then seat order. */
function blockedWinner(hands: CardData[][]): number {
  let best = 0;
  const pips = (h: CardData[]) => h.reduce((s, c) => s + c.rank, 0);
  for (let p = 1; p < hands.length; p++) {
    const a = hands[p];
    const b = hands[best];
    if (a.length < b.length || (a.length === b.length && pips(a) < pips(b))) best = p;
  }
  return best;
}

/** Play `cardId` for the current player. `suit` is required for an 8. */
export function playCard(state: CrazyEightsState, cardId: string, suit?: Suit): CrazyEightsState | null {
  if (state.winner !== null) return null;
  const p = state.turn;
  const card = state.hands[p].find((c) => c.id === cardId);
  if (!card || !isPlayable(state, card)) return null;
  if (card.rank === 8 && !suit) return null;
  const hands = state.hands.slice();
  hands[p] = hands[p].filter((c) => c.id !== cardId);
  // Playing an 8 usually means nothing else fitted: note the suit as short.
  const shortSuits = (card.rank === 8 ? markShort(state, p) : state.shortSuits ?? [[], [], [], []]).slice();
  shortSuits[p] = (shortSuits[p] ?? []).filter((x) => x !== card.suit || card.rank === 8);
  const next: CrazyEightsState = {
    ...state,
    hands,
    shortSuits,
    discard: [...state.discard, { ...card, faceUp: true }],
    activeSuit: card.rank === 8 ? suit! : card.suit,
    passes: 0,
  };
  if (hands[p].length === 0) return { ...next, winner: p };
  return advance(next);
}

/** Draw one card for the current player (reshuffling the discards if needed). */
export function drawCard(state: CrazyEightsState): { state: CrazyEightsState; card: CardData } | null {
  const p = state.turn;
  if (!canDraw(state, p)) return null;
  let drawPile = state.drawPile;
  let discard = state.discard;
  if (!drawPile.length) {
    const top = discard[discard.length - 1];
    drawPile = shuffle(discard.slice(0, -1));
    discard = [top];
  }
  const card = drawPile[drawPile.length - 1];
  const hands = state.hands.slice();
  hands[p] = p === 0 ? sortHand([...hands[p], card]) : [...hands[p], card];
  return {
    card,
    state: {
      ...state,
      hands,
      drawPile: drawPile.slice(0, -1),
      discard,
      drawsThisTurn: state.drawsThisTurn + 1,
      shortSuits: markShort(state, p),
    },
  };
}

export function pass(state: CrazyEightsState): CrazyEightsState {
  if (!canPass(state, state.turn)) return state;
  const passes = state.passes + 1;
  state = { ...state, shortSuits: markShort(state, state.turn) };
  if (passes >= PLAYERS && drawableCount(state) === 0) {
    return { ...state, passes, winner: blockedWinner(state.hands), blocked: true };
  }
  return advance({ ...state, passes });
}

/* ----------------------------------- AI ------------------------------------ */

function suitCounts(hand: CardData[]): Record<Suit, number> {
  const counts: Record<Suit, number> = { spades: 0, hearts: 0, diamonds: 0, clubs: 0 };
  for (const c of hand) if (c.rank !== 8) counts[c.suit] += 1;
  return counts;
}

/** The suit the hand holds most of (ignoring eights). */
export function favouriteSuit(hand: CardData[], fallback: Suit): Suit {
  const counts = suitCounts(hand);
  let best = fallback;
  let bestN = -1;
  for (const s of SUITS) {
    if (counts[s] > bestN) {
      best = s;
      bestN = counts[s];
    }
  }
  return bestN > 0 ? best : fallback;
}

export type AiAction =
  | { kind: 'play'; cardId: string; suit?: Suit }
  | { kind: 'draw' }
  | { kind: 'pass' };

/**
 * Medium: play a non-8 when possible, preferring a card whose suit the hand
 * still holds many of (keeps follow-ups) and higher ranks (sheds points).
 * Eights are kept for last; when played, call the suit held most.
 */
function mediumAction(state: CrazyEightsState): AiAction {
  const p = state.turn;
  const hand = state.hands[p];
  const playable = playableCards(state, p);
  const plain = playable.filter((c) => c.rank !== 8);
  if (plain.length) {
    const counts = suitCounts(hand);
    const best = plain
      .slice()
      .sort((a, b) => counts[b.suit] - counts[a.suit] || b.rank - a.rank)[0];
    return { kind: 'play', cardId: best.id };
  }
  const eight = playable[0];
  const rest = hand.filter((c) => c.id !== eight.id);
  return { kind: 'play', cardId: eight.id, suit: favouriteSuit(rest, state.activeSuit) };
}

/** Applies an AI action; null if it is not legal. */
function applyAction(state: CrazyEightsState, action: AiAction): CrazyEightsState | null {
  if (action.kind === 'play') return playCard(state, action.cardId, action.suit);
  if (action.kind === 'draw') return drawCard(state)?.state ?? null;
  return canPass(state, state.turn) ? pass(state) : null;
}

/**
 * Re-deals the cards `p` cannot see (other hands + draw pile) at random,
 * keeping hand sizes and, where possible, the suits others are known to lack.
 */
function determinize(state: CrazyEightsState, p: number): CrazyEightsState {
  const hidden: CardData[] = [];
  for (let q = 0; q < PLAYERS; q++) if (q !== p) hidden.push(...state.hands[q]);
  hidden.push(...state.drawPile);
  let pool = shuffle(hidden);
  const short = state.shortSuits ?? [];
  const hands = state.hands.slice();
  for (let q = 0; q < PLAYERS; q++) {
    if (q === p) continue;
    const n = state.hands[q].length;
    const lacks = short[q] ?? [];
    const fits = pool.filter((c) => c.rank === 8 || !lacks.includes(c.suit));
    // Eights would have been played instead of drawing: keep them out too.
    const pick = (lacks.length ? fits.filter((c) => c.rank !== 8) : fits).slice(0, n);
    for (const c of pool) {
      if (pick.length >= n) break;
      if (!pick.includes(c)) pick.push(c);
    }
    const taken = new Set(pick.map((c) => c.id));
    pool = pool.filter((c) => !taken.has(c.id));
    hands[q] = pick;
  }
  return { ...state, hands, drawPile: pool };
}

/** Plays the round out with the medium strategy for everyone. */
function rollout(state: CrazyEightsState): number | null {
  let g = state;
  for (let step = 0; step < 300 && g.winner === null; step++) {
    const next = applyAction(g, playableCards(g, g.turn).length ? mediumAction(g) : chooseAiAction(g));
    if (!next) return null;
    g = next;
  }
  return g.winner;
}

/**
 * Hard: Monte Carlo search. For each legal play (and each suit call for an 8)
 * it re-deals the unseen cards many times, consistent with what the table has
 * shown (hand sizes, suits a player had to draw on), plays the round out and
 * picks the move that wins most often.
 */
function hardAction(state: CrazyEightsState): AiAction {
  const p = state.turn;
  const playable = playableCards(state, p);
  const candidates: AiAction[] = [];
  let eightAdded = false;
  for (const c of playable) {
    if (c.rank !== 8) candidates.push({ kind: 'play', cardId: c.id });
    else if (!eightAdded) {
      eightAdded = true;
      for (const suit of SUITS) candidates.push({ kind: 'play', cardId: c.id, suit });
    }
  }
  if (candidates.length === 1) return candidates[0];
  const wins = candidates.map(() => 0);
  const samples = Math.max(12, Math.round(160 / candidates.length));
  // The medium heuristic's choice starts with a head start, so the search only
  // overrides it when the rollouts show a real gain (keeps noise out).
  const base = mediumAction(state);
  const baseIdx = candidates.findIndex(
    (a) => a.kind === 'play' && base.kind === 'play' && a.cardId === base.cardId && (a.suit ?? null) === (base.suit ?? null)
  );
  if (baseIdx >= 0) wins[baseIdx] += samples * 0.06;
  for (let i = 0; i < samples; i++) {
    const world = determinize(state, p);
    candidates.forEach((a, k) => {
      const next = applyAction(world, a);
      if (!next) return;
      const w = next.winner ?? rollout(next);
      if (w === p) wins[k] += 1;
    });
  }
  let best = 0;
  for (let k = 1; k < candidates.length; k++) if (wins[k] > wins[best]) best = k;
  return candidates[best];
}

/** Any legal card at random (an 8 calls a random suit). */
function randomAction(state: CrazyEightsState): AiAction {
  const playable = playableCards(state, state.turn);
  const c = playable[Math.floor(Math.random() * playable.length)];
  return {
    kind: 'play',
    cardId: c.id,
    suit: c.rank === 8 ? SUITS[Math.floor(Math.random() * SUITS.length)] : undefined,
  };
}

/** Easy plays like a beginner: eights straight away, otherwise any legal card. */
function easyAction(state: CrazyEightsState): AiAction {
  const eight = playableCards(state, state.turn).find((c) => c.rank === 8);
  if (eight && Math.random() < 0.6) {
    return { kind: 'play', cardId: eight.id, suit: SUITS[Math.floor(Math.random() * SUITS.length)] };
  }
  return randomAction(state);
}

export function chooseAiAction(state: CrazyEightsState, difficulty: Difficulty = 'medium'): AiAction {
  const p = state.turn;
  if (playableCards(state, p).length) {
    if (difficulty === 'hard') return hardAction(state);
    if (difficulty === 'easy') return easyAction(state);
    // Medium slips now and then
    return Math.random() < 0.35 ? randomAction(state) : mediumAction(state);
  }
  if (canDraw(state, p)) return { kind: 'draw' };
  return { kind: 'pass' };
}
