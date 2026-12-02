import { CardData, Rank, Suit } from '../../components/cards';

export type PassDirection = 'left' | 'right' | 'across' | 'hold';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface TrickPlay {
  player: number; // 0 = You, 1 = West, 2 = North, 3 = East
  card: CardData;
}

export interface HeartsState {
  hands: CardData[][]; // 4 hands
  trick: TrickPlay[];
  currentPlayer: number;
  leadPlayer: number;
  trickNumber: number; // 1..13
  heartsBroken: boolean;
  roundNumber: number; // 0-indexed
  passDirection: PassDirection;
  phase: 'passing' | 'playing' | 'trick_end' | 'round_end' | 'match_end';
  roundPoints: number[]; // [p0, p1, p2, p3]
  totalScores: number[]; // [p0, p1, p2, p3]
  targetScore: 50 | 100;
  lastTrickWinner: number | null;
  shotTheMoonBy: number | null;
  /** Every play this round in order, including the current trick (public information). */
  played: TrickPlay[];
}

const SUIT_ORDER: Record<Suit, number> = {
  clubs: 0,
  diamonds: 1,
  spades: 2,
  hearts: 3,
};

export function heartsRankValue(rank: Rank): number {
  return rank === 1 ? 14 : rank;
}

export function cardPenaltyPoints(card: CardData): number {
  if (card.suit === 'hearts') return 1;
  if (card.suit === 'spades' && card.rank === 12) return 13;
  return 0;
}

export function sortHand(hand: CardData[]): CardData[] {
  return [...hand].sort((a, b) => {
    if (SUIT_ORDER[a.suit] !== SUIT_ORDER[b.suit]) {
      return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    }
    return heartsRankValue(a.rank) - heartsRankValue(b.rank);
  });
}

export function getPassDirection(roundNumber: number): PassDirection {
  const dirs: PassDirection[] = ['left', 'right', 'across', 'hold'];
  return dirs[roundNumber % 4];
}

function createShuffledDeck(): CardData[] {
  const suits: Suit[] = ['clubs', 'diamonds', 'spades', 'hearts'];
  const deck: CardData[] = [];
  for (const suit of suits) {
    for (let r = 1; r <= 13; r++) {
      deck.push({
        id: `${suit}-${r}`,
        suit,
        rank: r as Rank,
        faceUp: true,
      });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function findTwoOfClubsOwner(hands: CardData[][]): number {
  for (let p = 0; p < 4; p++) {
    if (hands[p].some((c) => c.suit === 'clubs' && c.rank === 2)) {
      return p;
    }
  }
  return 0;
}

export function startNewHeartsRound(
  roundNumber: number,
  totalScores: number[],
  targetScore: 50 | 100
): HeartsState {
  const deck = createShuffledDeck();
  const hands: CardData[][] = [0, 1, 2, 3].map((p) =>
    sortHand(deck.slice(p * 13, (p + 1) * 13))
  );
  const passDirection = getPassDirection(roundNumber);
  const starter = findTwoOfClubsOwner(hands);

  return {
    hands,
    trick: [],
    currentPlayer: starter,
    leadPlayer: starter,
    trickNumber: 1,
    heartsBroken: false,
    roundNumber,
    passDirection,
    phase: passDirection === 'hold' ? 'playing' : 'passing',
    roundPoints: [0, 0, 0, 0],
    totalScores: [...totalScores],
    targetScore,
    lastTrickWinner: null,
    shotTheMoonBy: null,
    played: [],
  };
}

export function createHeartsMatch(targetScore: 50 | 100 = 50): HeartsState {
  return startNewHeartsRound(0, [0, 0, 0, 0], targetScore);
}

function cardDangerScore(card: CardData): number {
  const val = heartsRankValue(card.rank);
  if (card.suit === 'spades' && card.rank === 12) return 100; // Q♠
  if (card.suit === 'spades' && (card.rank === 1 || card.rank === 13)) return 85 + val; // A♠, K♠
  if (card.suit === 'hearts') return 50 + val;
  return val;
}

const isQueenOfSpades = (c: CardData) => c.suit === 'spades' && c.rank === 12;

/**
 * Cards to pass. Medium passes the three most dangerous cards. Easy often
 * passes three random cards. Hard keeps the Q♠ when it has enough spades to
 * guard it, passes A♠/K♠ when they are poorly guarded, and tries to empty a
 * short minor suit so it can discard points later.
 */
export function chooseAiPassCards(hand: CardData[], difficulty: Difficulty = 'medium'): string[] {
  if (difficulty === 'easy' && Math.random() < 0.6) {
    const pool = [...hand];
    const out: string[] = [];
    while (out.length < 3) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0].id);
    return out;
  }
  if (difficulty !== 'hard') {
    const sorted = [...hand].sort((a, b) => cardDangerScore(b) - cardDangerScore(a));
    return sorted.slice(0, 3).map((c) => c.id);
  }
  const picks: CardData[] = [];
  const add = (c: CardData | undefined) => {
    if (c && picks.length < 3 && !picks.includes(c)) picks.push(c);
  };
  const spades = hand.filter((c) => c.suit === 'spades');
  const lowSpades = spades.filter((c) => heartsRankValue(c.rank) < 12).length;
  const queen = hand.find(isQueenOfSpades);
  if (queen && lowSpades < 4) add(queen);
  if (!queen || lowSpades < 4) {
    if (lowSpades < 3) {
      add(spades.find((c) => c.rank === 1));
      add(spades.find((c) => c.rank === 13));
    }
  }
  // Empty the shortest minor suit if it fits in the remaining slots
  const minors = (['clubs', 'diamonds'] as Suit[])
    .map((suit) => hand.filter((c) => c.suit === suit && !picks.includes(c)))
    .filter((cards) => cards.length > 0 && cards.length <= 3 - picks.length)
    .sort((a, b) => a.length - b.length);
  if (minors.length) {
    // Keep the 2♣ only if it is all we could pass; it leads trick one harmlessly
    for (const c of minors[0]) add(c);
  }
  const rest = hand
    .filter((c) => !picks.includes(c) && !(queen && lowSpades >= 4 && c.suit === 'spades'))
    .sort((a, b) => cardDangerScore(b) - cardDangerScore(a));
  for (const c of rest) add(c);
  for (const c of [...hand].sort((a, b) => cardDangerScore(b) - cardDangerScore(a))) add(c);
  return picks.map((c) => c.id);
}

export function executePass(
  state: HeartsState,
  humanCardIds: string[],
  difficulties: Difficulty[] = ['medium', 'medium', 'medium', 'medium']
): HeartsState {
  if (state.phase !== 'passing' || humanCardIds.length !== 3) return state;

  const passes: string[][] = [
    humanCardIds,
    chooseAiPassCards(state.hands[1], difficulties[1]),
    chooseAiPassCards(state.hands[2], difficulties[2]),
    chooseAiPassCards(state.hands[3], difficulties[3]),
  ];

  const offset =
    state.passDirection === 'left' ? 1 : state.passDirection === 'right' ? 3 : 2;

  const newHands: CardData[][] = state.hands.map((hand, p) =>
    hand.filter((c) => !passes[p].includes(c.id))
  );

  for (let p = 0; p < 4; p++) {
    const dest = (p + offset) % 4;
    const passedCards = state.hands[p].filter((c) => passes[p].includes(c.id));
    newHands[dest] = sortHand([...newHands[dest], ...passedCards]);
  }

  const starter = findTwoOfClubsOwner(newHands);

  return {
    ...state,
    hands: newHands,
    currentPlayer: starter,
    leadPlayer: starter,
    phase: 'playing',
  };
}

export function getLegalCards(state: HeartsState, player: number): CardData[] {
  const hand = state.hands[player];
  if (hand.length === 0) return [];

  // First card of Trick 1 must be 2 of Clubs
  if (state.trickNumber === 1 && state.trick.length === 0) {
    const twoClubs = hand.find((c) => c.suit === 'clubs' && c.rank === 2);
    return twoClubs ? [twoClubs] : hand;
  }

  // Leading a trick
  if (state.trick.length === 0) {
    if (state.heartsBroken) return hand;
    const nonHearts = hand.filter((c) => c.suit !== 'hearts');
    return nonHearts.length > 0 ? nonHearts : hand;
  }

  // Following suit
  const leadSuit = state.trick[0].card.suit;
  const sameSuit = hand.filter((c) => c.suit === leadSuit);
  if (sameSuit.length > 0) return sameSuit;

  // Void in lead suit — on Trick 1, cannot play penalty cards unless hand is only penalty cards
  if (state.trickNumber === 1) {
    const nonPenalty = hand.filter((c) => cardPenaltyPoints(c) === 0);
    return nonPenalty.length > 0 ? nonPenalty : hand;
  }

  return hand;
}

export function chooseSmartCard(
  state: HeartsState,
  player: number,
  difficulty: Difficulty = 'medium'
): CardData {
  const legal = getLegalCards(state, player);
  if (legal.length === 1) return legal[0];
  if (difficulty === 'easy' && Math.random() < 0.5) {
    return legal[Math.floor(Math.random() * legal.length)];
  }
  if (difficulty === 'hard') return chooseHardCard(state, player, legal);

  // Leading
  if (state.trick.length === 0) {
    const safeLeads = legal.filter((c) => !(c.suit === 'spades' && c.rank >= 12));
    const pool = safeLeads.length > 0 ? safeLeads : legal;
    return [...pool].sort((a, b) => heartsRankValue(a.rank) - heartsRankValue(b.rank))[0];
  }

  const leadSuit = state.trick[0].card.suit;
  const followingSuit = legal[0].suit === leadSuit;

  if (followingSuit) {
    const currentHigh = Math.max(
      ...state.trick
        .filter((t) => t.card.suit === leadSuit)
        .map((t) => heartsRankValue(t.card.rank))
    );
    const trickHasPenalty = state.trick.some((t) => cardPenaltyPoints(t.card) > 0);
    const isLastToPlay = state.trick.length === 3;

    // If last to play and no penalty cards in trick, slough highest non-Q♠ card safely
    if (isLastToPlay && !trickHasPenalty) {
      const safeHigh = legal.filter((c) => !(c.suit === 'spades' && c.rank === 12));
      const pool = safeHigh.length > 0 ? safeHigh : legal;
      return [...pool].sort((a, b) => heartsRankValue(b.rank) - heartsRankValue(a.rank))[0];
    }

    // Try to duck just under currentHigh
    const under = legal.filter((c) => heartsRankValue(c.rank) < currentHigh);
    if (under.length > 0) {
      return [...under].sort((a, b) => heartsRankValue(b.rank) - heartsRankValue(a.rank))[0];
    }

    // Otherwise play lowest legal (avoid Q♠ if possible)
    const noQueen = legal.filter((c) => !(c.suit === 'spades' && c.rank === 12));
    const pool = noQueen.length > 0 ? noQueen : legal;
    return [...pool].sort((a, b) => heartsRankValue(a.rank) - heartsRankValue(b.rank))[0];
  }

  // Void in lead suit — dump Q♠, then highest Heart, then highest dangerous card
  return [...legal].sort((a, b) => cardDangerScore(b) - cardDangerScore(a))[0];
}

export function playCard(state: HeartsState, player: number, cardId: string): HeartsState {
  if (state.phase !== 'playing' || state.currentPlayer !== player) return state;
  const legal = getLegalCards(state, player);
  const card = legal.find((c) => c.id === cardId);
  if (!card) return state;

  const newHands = state.hands.map((hand, idx) =>
    idx === player ? hand.filter((c) => c.id !== cardId) : hand
  );
  const newTrick: TrickPlay[] = [...state.trick, { player, card }];
  const heartsBroken = state.heartsBroken || card.suit === 'hearts';
  const played = [...(state.played ?? []), { player, card }];

  if (newTrick.length < 4) {
    return {
      ...state,
      played,
      hands: newHands,
      trick: newTrick,
      heartsBroken,
      currentPlayer: (player + 1) % 4,
    };
  }

  // Trick complete — determine winner
  const leadSuit = newTrick[0].card.suit;
  let winner = newTrick[0].player;
  let maxVal = heartsRankValue(newTrick[0].card.rank);
  for (let i = 1; i < 4; i++) {
    if (newTrick[i].card.suit === leadSuit) {
      const val = heartsRankValue(newTrick[i].card.rank);
      if (val > maxVal) {
        maxVal = val;
        winner = newTrick[i].player;
      }
    }
  }

  const trickPoints = newTrick.reduce((sum, t) => sum + cardPenaltyPoints(t.card), 0);
  const roundPoints = [...state.roundPoints];
  roundPoints[winner] += trickPoints;

  return {
    ...state,
    played,
    hands: newHands,
    trick: newTrick,
    heartsBroken,
    roundPoints,
    lastTrickWinner: winner,
    phase: 'trick_end',
  };
}

export function resolveCompletedTrick(state: HeartsState): HeartsState {
  if (state.phase !== 'trick_end' || state.lastTrickWinner === null) return state;

  const winner = state.lastTrickWinner;

  if (state.trickNumber < 13) {
    return {
      ...state,
      trick: [],
      leadPlayer: winner,
      currentPlayer: winner,
      trickNumber: state.trickNumber + 1,
      lastTrickWinner: null,
      phase: 'playing',
    };
  }

  // End of round — check Shoot the Moon
  const moonShooter = state.roundPoints.findIndex((pts) => pts === 26);
  const finalRoundPoints =
    moonShooter !== -1
      ? [0, 1, 2, 3].map((p) => (p === moonShooter ? 0 : 26))
      : [...state.roundPoints];

  const totalScores = state.totalScores.map((s, p) => s + finalRoundPoints[p]);
  const matchOver = totalScores.some((s) => s >= state.targetScore);

  return {
    ...state,
    trick: [],
    roundPoints: finalRoundPoints,
    totalScores,
    shotTheMoonBy: moonShooter !== -1 ? moonShooter : null,
    phase: matchOver ? 'match_end' : 'round_end',
  };
}

/* -------------------------------- Hard AI -------------------------------- */

interface TableInfo {
  /** Suits each seat has shown out of. */
  voids: Set<Suit>[];
  /** Cards not in this hand and not yet played (held by the other three). */
  unseen: CardData[];
  queenOut: boolean;
}

function tableInfo(state: HeartsState, player: number): TableInfo {
  const voids = [0, 1, 2, 3].map(() => new Set<Suit>());
  const played = state.played ?? [];
  const seen = new Set<string>(state.hands[player].map((c) => c.id));
  for (let i = 0; i < played.length; i++) {
    seen.add(played[i].card.id);
    const lead = played[i - (i % 4)].card.suit;
    if (i % 4 !== 0 && played[i].card.suit !== lead) voids[played[i].player].add(lead);
  }
  const unseen: CardData[] = [];
  for (const suit of ['clubs', 'diamonds', 'spades', 'hearts'] as Suit[]) {
    for (let r = 1; r <= 13; r++) {
      const id = `${suit}-${r}`;
      if (!seen.has(id)) unseen.push({ id, suit, rank: r as Rank, faceUp: true });
    }
  }
  return { voids, unseen, queenOut: unseen.some(isQueenOfSpades) };
}

const byRankAsc = (a: CardData, b: CardData) => heartsRankValue(a.rank) - heartsRankValue(b.rank);

/**
 * Hard: counts cards and reads voids.
 * - leads low spades to flush out the Q♠ when it does not hold the top spades,
 *   and otherwise leads the card least likely to win, weighted by the points
 *   that could land on it (voided seats discard onto it);
 * - when it must win a trick anyway it wins with its highest card;
 * - discards the Q♠, then A♠/K♠ while the queen is out, then high hearts and
 *   high cards from short suits;
 * - stops a moon shot by taking a point trick away from the shooter.
 */
function chooseHardCard(state: HeartsState, player: number, legal: CardData[]): CardData {
  const info = tableInfo(state, player);
  const hand = state.hands[player];
  const others = [1, 2, 3].map((k) => (player + k) % 4);
  const pointsTaken = state.roundPoints.reduce((a, b) => a + b, 0);
  const shooter = others.find((q) => state.roundPoints[q] >= 10 && state.roundPoints[q] === pointsTaken);
  const notQueen = (cards: CardData[]) => {
    const f = cards.filter((c) => !isQueenOfSpades(c));
    return f.length ? f : cards;
  };

  if (state.trick.length === 0) {
    const mySpades = hand.filter((c) => c.suit === 'spades');
    const holdsTopSpade = mySpades.some((c) => heartsRankValue(c.rank) >= 12);
    const lowSpades = legal.filter((c) => c.suit === 'spades' && heartsRankValue(c.rank) < 12);
    if (info.queenOut && !holdsTopSpade && lowSpades.length) return [...lowSpades].sort(byRankAsc).pop()!;

    let best = legal[0];
    let bestCost = Infinity;
    for (const c of legal) {
      const v = heartsRankValue(c.rank);
      const out = info.unseen.filter((u) => u.suit === c.suit);
      const higher = out.filter((u) => heartsRankValue(u.rank) > v).length;
      const lower = out.length - higher;
      // Chance this card ends up winning the trick
      const pWin = out.length === 0 ? 1 : higher === 0 ? 1 : lower / (out.length + 1) ** 1.2;
      // Seats out of the suit can discard points (all of them when nobody else holds it)
      const voidSeats = out.length === 0 ? 3 : others.filter((q) => info.voids[q].has(c.suit)).length;
      let danger = (c.suit === 'hearts' ? 2 : 0.5) + voidSeats * 4;
      if (c.suit === 'spades' && info.queenOut && v > 12) danger += 13;
      const myLen = hand.filter((x) => x.suit === c.suit).length;
      const cost = pWin * danger + myLen * 0.05 + v * 0.01;
      if (cost < bestCost) {
        bestCost = cost;
        best = c;
      }
    }
    return best;
  }

  const leadSuit = state.trick[0].card.suit;
  const followingSuit = legal[0].suit === leadSuit;
  const winnerPlay = state.trick
    .filter((t) => t.card.suit === leadSuit)
    .reduce((a, b) => (heartsRankValue(b.card.rank) > heartsRankValue(a.card.rank) ? b : a));
  const currentHigh = heartsRankValue(winnerPlay.card.rank);
  const trickPoints = state.trick.reduce((sum, t) => sum + cardPenaltyPoints(t.card), 0);
  const isLast = state.trick.length === 3;
  const behind = others.slice(0, 3 - state.trick.length);

  if (followingSuit) {
    const under = legal.filter((c) => heartsRankValue(c.rank) < currentHigh);
    const over = legal.filter((c) => heartsRankValue(c.rank) > currentHigh);
    // Stop a moon: take a point trick from the shooter
    if (shooter !== undefined && winnerPlay.player === shooter && trickPoints > 0 && over.length) {
      return notQueen(over).sort(byRankAsc)[0];
    }
    if (isLast && trickPoints === 0 && over.length) {
      return notQueen(legal).sort(byRankAsc).pop()!;
    }
    if (under.length) {
      // Duck as high as possible (dumps the Q♠ under a K/A)
      return [...under].sort(byRankAsc).pop()!;
    }
    // Every card wins for now. If nobody behind can beat my lowest card, take it high.
    const lowestMine = [...legal].sort(byRankAsc)[0];
    const outHigher = info.unseen.filter(
      (u) => u.suit === leadSuit && heartsRankValue(u.rank) > heartsRankValue(lowestMine.rank)
    ).length;
    const behindCanFollow = behind.some((q) => !info.voids[q].has(leadSuit));
    if (isLast || outHigher === 0 || !behindCanFollow) {
      return notQueen(legal).sort(byRankAsc).pop()!;
    }
    return notQueen(legal).sort(byRankAsc)[0];
  }

  // Void: discard
  if (shooter !== undefined && winnerPlay.player === shooter) {
    const clean = legal.filter((c) => cardPenaltyPoints(c) === 0);
    if (clean.length) return clean.sort(byRankAsc).pop()!;
  }
  const lenOf = (suit: Suit) => hand.filter((c) => c.suit === suit).length;
  const discardScore = (c: CardData) => {
    const v = heartsRankValue(c.rank);
    if (isQueenOfSpades(c)) return 1000;
    if (c.suit === 'spades' && v > 12 && info.queenOut) return 500 + v;
    if (c.suit === 'hearts') return 100 + v * 2 - lenOf('hearts');
    // High cards in short suits first (towards another void)
    return v * 2 + (6 - Math.min(6, lenOf(c.suit)));
  };
  return [...legal].sort((a, b) => discardScore(b) - discardScore(a))[0];
}
