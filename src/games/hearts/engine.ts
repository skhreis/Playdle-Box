import { CardData, Rank, Suit } from '../../components/PlayingCard';

export type PassDirection = 'left' | 'right' | 'across' | 'hold';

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

export function chooseAiPassCards(hand: CardData[]): string[] {
  const sorted = [...hand].sort((a, b) => cardDangerScore(b) - cardDangerScore(a));
  return sorted.slice(0, 3).map((c) => c.id);
}

export function executePass(state: HeartsState, humanCardIds: string[]): HeartsState {
  if (state.phase !== 'passing' || humanCardIds.length !== 3) return state;

  const passes: string[][] = [
    humanCardIds,
    chooseAiPassCards(state.hands[1]),
    chooseAiPassCards(state.hands[2]),
    chooseAiPassCards(state.hands[3]),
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

export function chooseSmartCard(state: HeartsState, player: number): CardData {
  const legal = getLegalCards(state, player);
  if (legal.length === 1) return legal[0];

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

  if (newTrick.length < 4) {
    return {
      ...state,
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
