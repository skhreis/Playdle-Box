/**
 * Spades engine (pure, no React).
 *
 * Seats play clockwise: 0 = you (South), 1 = West, 2 = North (your partner),
 * 3 = East. Team 0 = seats 0 + 2, team 1 = seats 1 + 3.
 */
import type { CardData, Rank, Suit } from '../../components/cards';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type SpadesPhase = 'bidding' | 'playing' | 'trick_end' | 'round_end' | 'match_end';

export interface TrickPlay {
  player: number;
  card: CardData;
}

export interface TeamRoundResult {
  /** Combined bid of the non-nil members. */
  bid: number;
  /** All tricks the team took this round. */
  tricks: number;
  made: boolean;
  points: number;
  bags: number;
  bagPenalty: boolean;
  nils: { player: number; made: boolean }[];
}

export interface RoundSummary {
  round: number;
  teams: [TeamRoundResult, TeamRoundResult];
  totals: [number, number];
  bags: [number, number];
}

export interface SpadesState {
  hands: CardData[][];
  bids: (number | null)[];
  tricks: number[];
  trick: TrickPlay[];
  leader: number;
  current: number;
  spadesBroken: boolean;
  /** Every card played this round (including the current trick). */
  played: CardData[];
  /** Public information: suits each seat has shown out of this round. */
  voids: Suit[][];
  phase: SpadesPhase;
  dealer: number;
  round: number;
  target: number;
  scores: [number, number];
  bags: [number, number];
  lastTrickWinner: number | null;
  summary: RoundSummary | null;
  winnerTeam: 0 | 1 | null;
}

const SUITS: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
const SUIT_ORDER: Record<Suit, number> = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };

export const power = (r: Rank): number => (r === 1 ? 14 : r);
export const teamOf = (p: number): 0 | 1 => (p % 2 === 0 ? 0 : 1);
export const partnerOf = (p: number): number => (p + 2) % 4;

/** Low non-spades are cheapest to give away, spades most expensive. */
const cost = (c: CardData): number => (c.suit === 'spades' ? 100 : 0) + power(c.rank);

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

export function sortHand(hand: CardData[]): CardData[] {
  return [...hand].sort(
    (a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || power(b.rank) - power(a.rank)
  );
}

function dealRound(
  base: Pick<SpadesState, 'scores' | 'bags' | 'target'>,
  dealer: number,
  round: number
): SpadesState {
  const deck = shuffle(createDeck());
  const hands = [0, 1, 2, 3].map((p) => sortHand(deck.slice(p * 13, p * 13 + 13)));
  const first = (dealer + 1) % 4;
  return {
    hands,
    bids: [null, null, null, null],
    tricks: [0, 0, 0, 0],
    trick: [],
    leader: first,
    current: first,
    spadesBroken: false,
    played: [],
    voids: [[], [], [], []],
    phase: 'bidding',
    dealer,
    round,
    target: base.target,
    scores: base.scores,
    bags: base.bags,
    lastTrickWinner: null,
    summary: null,
    winnerTeam: null,
  };
}

export function createSpadesMatch(target: number): SpadesState {
  // Random first dealer so the opening bid order varies
  return dealRound({ scores: [0, 0], bags: [0, 0], target }, Math.floor(Math.random() * 4), 1);
}

export function nextRound(s: SpadesState): SpadesState {
  return dealRound(s, (s.dealer + 1) % 4, s.round + 1);
}

/* --------------------------------- Bidding --------------------------------- */

export function placeBid(s: SpadesState, p: number, bid: number): SpadesState {
  if (s.phase !== 'bidding' || s.current !== p) return s;
  const bids = [...s.bids];
  bids[p] = Math.max(0, Math.min(13, Math.round(bid)));
  if (bids.every((b) => b !== null)) {
    const first = (s.dealer + 1) % 4;
    return { ...s, bids, phase: 'playing', leader: first, current: first };
  }
  return { ...s, bids, current: (p + 1) % 4 };
}

/** Estimates sure-ish winners: high spades, aces, kings with support, ruffs. */
function estimateTricks(
  s: SpadesState,
  p: number
): { est: number; sideHigh: number; highestSpade: number; ns: number } {
  const hand = s.hands[p];
  const bySuit = (suit: Suit) =>
    hand.filter((c) => c.suit === suit).sort((a, b) => power(b.rank) - power(a.rank));
  const spades = bySuit('spades');
  const ns = spades.length;
  let est = 0;
  let spadeHonours = 0;
  for (const c of spades) {
    const pw = power(c.rank);
    if (pw === 14) est += 1;
    else if (pw === 13) est += ns >= 2 ? 1 : 0.4;
    else if (pw === 12) est += ns >= 3 ? 0.8 : 0.25;
    else if (pw === 11) est += ns >= 4 ? 0.5 : 0;
    if (pw >= 11) spadeHonours++;
  }
  // Long spades win late tricks
  est += Math.max(0, ns - Math.max(3, spadeHonours)) * 0.8;

  let sideHigh = 0;
  for (const suit of ['hearts', 'clubs', 'diamonds'] as Suit[]) {
    const cards = bySuit(suit);
    const n = cards.length;
    const has = (pw: number) => cards.some((c) => power(c.rank) === pw);
    if (has(14)) {
      est += n <= 5 ? 1 : 0.6;
      sideHigh++;
    }
    if (has(13)) {
      est += n >= 2 && n <= 5 ? (has(14) ? 0.9 : 0.65) : 0.2;
      sideHigh++;
    }
    if (has(12) && n >= 3 && n <= 4 && (has(14) || has(13))) est += 0.4;
    // Short suits let spades ruff
    const spareSpades = ns - spadeHonours;
    if (ns >= 2 && spareSpades > 0) {
      if (n === 0) est += Math.min(1, spareSpades * 0.5);
      else if (n === 1) est += 0.45;
    }
  }

  const highestSpade = spades.length ? power(spades[0].rank) : 0;
  return { est, sideHigh, highestSpade, ns };
}

/** How likely a nil bid is to be broken (0 = safe), from the hand's high and unguarded cards. */
function nilRisk(hand: CardData[]): number {
  let risk = 0;
  for (const suit of SUITS) {
    const cards = hand.filter((c) => c.suit === suit).sort((a, b) => power(a.rank) - power(b.rank));
    cards.forEach((c, guards) => {
      const pw = power(c.rank);
      if (suit === 'spades') {
        if (pw >= 11) risk += 3;
        else if (pw >= 9) risk += 0.8;
        return;
      }
      // Lower cards in the same suit act as guards
      if (pw === 14) risk += 3;
      else if (pw === 13) risk += guards >= 3 ? 0.6 : 2;
      else if (pw === 12) risk += guards >= 2 ? 0.4 : 1.2;
      else if (pw >= 10) risk += guards >= 2 ? 0.2 : 0.6;
    });
  }
  if (hand.filter((c) => c.suit === 'spades').length >= 4) risk += 2;
  return risk;
}

export function aiBid(s: SpadesState, p: number, difficulty: Difficulty = 'medium'): number {
  const { est, sideHigh, highestSpade, ns } = estimateTricks(s, p);
  const partner = partnerOf(p);
  const partnerNil = s.bids[partner] === 0;

  if (difficulty === 'easy') {
    // Rough guess: never nil, often off by one or two
    const noise = Math.floor(Math.random() * 5) - 2;
    return Math.max(1, Math.min(13, Math.round(est) + noise));
  }

  if (difficulty === 'hard') {
    if (!partnerNil && est < 2 && nilRisk(s.hands[p]) < 3.5) return 0;
    let target = est;
    if (partnerNil) target += 0.8;
    // Keep the table total realistic
    const known = s.bids.reduce<number>((acc, b, i) => (i !== p && b !== null ? acc + b : acc), 0);
    const left = s.bids.filter((b, i) => i !== p && b === null).length;
    const room = 13 - known - left * 2;
    if (target > room) target = (target + Math.max(1, room)) / 2;
    return Math.max(1, Math.min(13, Math.round(target + 0.05)));
  }

  if (!partnerNil && est < 1.1 && highestSpade <= 10 && ns <= 3 && sideHigh === 0) return 0;

  let bid = Math.round(est);
  // Cover a nil partner with a slightly firmer bid
  if (partnerNil) bid = Math.round(est + 0.3);
  return Math.max(1, Math.min(13, bid));
}

/* ---------------------------------- Play ---------------------------------- */

export function legalCards(s: SpadesState, p: number): CardData[] {
  const hand = s.hands[p];
  if (s.trick.length === 0) {
    if (s.spadesBroken) return hand;
    const nonSpades = hand.filter((c) => c.suit !== 'spades');
    return nonSpades.length ? nonSpades : hand;
  }
  const led = s.trick[0].card.suit;
  const follow = hand.filter((c) => c.suit === led);
  return follow.length ? follow : hand;
}

function beats(c: CardData, best: CardData, led: Suit): boolean {
  if (c.suit === best.suit) return power(c.rank) > power(best.rank);
  if (c.suit === 'spades') return true;
  if (best.suit === 'spades') return false;
  return c.suit === led && best.suit !== led;
}

export function currentWinner(trick: TrickPlay[]): TrickPlay {
  const led = trick[0].card.suit;
  let best = trick[0];
  for (const tp of trick.slice(1)) if (beats(tp.card, best.card, led)) best = tp;
  return best;
}

export function playCard(s: SpadesState, p: number, cardId: string): SpadesState {
  if (s.phase !== 'playing' || s.current !== p) return s;
  const card = s.hands[p].find((c) => c.id === cardId);
  if (!card || !legalCards(s, p).some((c) => c.id === cardId)) return s;
  const hands = s.hands.map((h, i) => (i === p ? h.filter((c) => c.id !== cardId) : h));
  const trick = [...s.trick, { player: p, card }];
  let voids = s.voids ?? [[], [], [], []];
  const led = s.trick[0]?.card.suit;
  if (led && card.suit !== led && !voids[p].includes(led)) {
    voids = voids.map((v, i) => (i === p ? [...v, led] : v));
  }
  const next: SpadesState = {
    ...s,
    hands,
    voids,
    trick,
    played: [...s.played, card],
    spadesBroken: s.spadesBroken || card.suit === 'spades',
  };
  if (trick.length === 4) {
    return { ...next, phase: 'trick_end', lastTrickWinner: currentWinner(trick).player };
  }
  return { ...next, current: (p + 1) % 4 };
}

export function resolveTrick(s: SpadesState): SpadesState {
  if (s.phase !== 'trick_end' || s.lastTrickWinner === null) return s;
  const w = s.lastTrickWinner;
  const tricks = s.tricks.map((t, i) => (i === w ? t + 1 : t));
  const next: SpadesState = { ...s, tricks, trick: [], leader: w, current: w, phase: 'playing' };
  if (next.hands[0].length === 0) return scoreRound(next);
  return next;
}

function scoreTeam(s: SpadesState, team: 0 | 1): TeamRoundResult {
  let bid = 0;
  let contractTricks = 0;
  let nilTricks = 0;
  let points = 0;
  const nils: { player: number; made: boolean }[] = [];
  for (const p of [team, team + 2]) {
    if (s.bids[p] === 0) {
      const made = s.tricks[p] === 0;
      nils.push({ player: p, made });
      points += made ? 100 : -100;
      nilTricks += s.tricks[p];
    } else {
      bid += s.bids[p] ?? 0;
      contractTricks += s.tricks[p];
    }
  }
  const made = contractTricks >= bid;
  let bags = nilTricks;
  if (bid > 0) {
    if (made) {
      points += 10 * bid;
      bags += contractTricks - bid;
    } else {
      points -= 10 * bid;
    }
  } else {
    bags += contractTricks;
  }
  points += bags;
  return {
    bid,
    tricks: contractTricks + nilTricks,
    made,
    points,
    bags,
    bagPenalty: false,
    nils,
  };
}

function scoreRound(s: SpadesState): SpadesState {
  const teams: [TeamRoundResult, TeamRoundResult] = [scoreTeam(s, 0), scoreTeam(s, 1)];
  const scores: [number, number] = [s.scores[0], s.scores[1]];
  const bags: [number, number] = [s.bags[0], s.bags[1]];
  for (const t of [0, 1] as const) {
    scores[t] += teams[t].points;
    bags[t] += teams[t].bags;
    // Every full 10 bags costs 100 (a big overtrick round can cross 10 twice)
    while (bags[t] >= 10) {
      bags[t] -= 10;
      scores[t] -= 100;
      teams[t] = { ...teams[t], bagPenalty: true, points: teams[t].points - 100 };
    }
  }
  const summary: RoundSummary = { round: s.round, teams, totals: scores, bags };

  let winnerTeam: 0 | 1 | null = null;
  const reached = scores.map((v) => v >= s.target);
  const sunk = scores.map((v) => v <= -s.target);
  if (reached[0] && reached[1]) {
    if (scores[0] !== scores[1]) winnerTeam = scores[0] > scores[1] ? 0 : 1;
  } else if (reached[0] || sunk[1]) {
    winnerTeam = 0;
  } else if (reached[1] || sunk[0]) {
    winnerTeam = 1;
  }

  return {
    ...s,
    scores,
    bags,
    summary,
    winnerTeam,
    phase: winnerTeam === null ? 'round_end' : 'match_end',
  };
}

/* ----------------------------------- AI ----------------------------------- */

/** True when no unseen card of the same suit outranks `c`. */
function isTopOutstanding(c: CardData, s: SpadesState, p: number): boolean {
  const seen = new Set([...s.played, ...s.hands[p]].map((x) => x.id));
  for (let pw = power(c.rank) + 1; pw <= 14; pw++) {
    const rank = (pw === 14 ? 1 : pw) as Rank;
    if (!seen.has(`${c.suit}-${rank}`)) return false;
  }
  return true;
}

const lowest = (cards: CardData[]) => [...cards].sort((a, b) => cost(a) - cost(b))[0];
const highest = (cards: CardData[]) => [...cards].sort((a, b) => cost(b) - cost(a))[0];

function stillNil(s: SpadesState, p: number): boolean {
  return s.bids[p] === 0 && s.tricks[p] === 0;
}

function teamNeedsTricks(s: SpadesState, p: number): boolean {
  const members = [p, partnerOf(p)];
  let bid = 0;
  let won = 0;
  for (const m of members) {
    if (s.bids[m] === 0) continue;
    bid += s.bids[m] ?? 0;
    won += s.tricks[m];
  }
  return won < bid;
}

function chooseLead(s: SpadesState, p: number, legal: CardData[]): CardData {
  if (stillNil(s, p)) {
    const nonSpades = legal.filter((c) => c.suit !== 'spades');
    return lowest(nonSpades.length ? nonSpades : legal);
  }
  const need = teamNeedsTricks(s, p) || stillNil(s, partnerOf(p));
  if (need) {
    const sideTop = legal.filter((c) => c.suit !== 'spades' && isTopOutstanding(c, s, p));
    if (sideTop.length) return highest(sideTop);
    const spadeTop = legal.find((c) => c.suit === 'spades' && isTopOutstanding(c, s, p));
    const mySpades = legal.filter((c) => c.suit === 'spades').length;
    if (spadeTop && mySpades >= 2) return spadeTop;
  }
  const nonSpades = legal.filter((c) => c.suit !== 'spades');
  if (nonSpades.length) {
    // Lead low from the longest side suit
    const counts = new Map<Suit, number>();
    for (const c of nonSpades) counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1);
    let bestSuit = nonSpades[0].suit;
    for (const [suit, n] of counts) if (n > (counts.get(bestSuit) ?? 0)) bestSuit = suit;
    return lowest(nonSpades.filter((c) => c.suit === bestSuit));
  }
  return lowest(legal);
}

export function aiChooseCard(s: SpadesState, p: number, difficulty: Difficulty = 'medium'): CardData {
  const legal = legalCards(s, p);
  if (legal.length === 1) return legal[0];
  if (difficulty === 'easy' && Math.random() < 0.5) return legal[Math.floor(Math.random() * legal.length)];
  if (difficulty === 'hard') return hardChooseCard(s, p, legal);
  if (s.trick.length === 0) return chooseLead(s, p, legal);

  const partner = partnerOf(p);
  const led = s.trick[0].card.suit;
  const winning = currentWinner(s.trick);
  const winners = legal.filter((c) => beats(c, winning.card, led));
  const losers = legal.filter((c) => !beats(c, winning.card, led));
  const lastToPlay = s.trick.length === 3;
  const partnerPlayed = s.trick.some((tp) => tp.player === partner);

  // Protect my own nil: shed the highest card that still loses
  if (stillNil(s, p)) {
    if (losers.length) return highest(losers);
    return highest(legal);
  }

  // Cover a nil partner: take the trick away from them
  if (stillNil(s, partner)) {
    if (winning.player === partner || !partnerPlayed) {
      if (winners.length) return lastToPlay ? lowest(winners) : highest(winners);
    }
    return lowest(losers.length ? losers : legal);
  }

  const need = teamNeedsTricks(s, p);

  // Duck when partner is already winning
  if (winning.player === partner) {
    return lowest(losers.length ? losers : legal);
  }

  // Let an opponent's live nil win the trick
  if (stillNil(s, winning.player) && losers.length) return highest(losers);

  if (winners.length && need) {
    if (lastToPlay) return lowest(winners);
    const followingSuit = winners[0].suit === led;
    if (followingSuit) {
      const top = winners.filter((c) => isTopOutstanding(c, s, p));
      if (top.length) return lowest(top);
      const strong = winners.filter((c) => power(c.rank) >= 12);
      if (strong.length && s.trick.length === 2) return lowest(strong);
    } else {
      // Ruff cheaply with the lowest winning spade
      return lowest(winners);
    }
  }
  // Bid made (avoid bags) or cannot win cheaply: throw the cheapest card
  return lowest(losers.length ? losers : legal);
}

/* -------------------------------- Hard AI -------------------------------- */

/** Tricks the seat's side still needs (0 once the contract is made). */
function teamNeed(s: SpadesState, p: number): number {
  let bid = 0;
  let won = 0;
  for (const m of [p, partnerOf(p)]) {
    if (s.bids[m] === 0) continue;
    bid += s.bids[m] ?? 0;
    won += s.tricks[m];
  }
  return Math.max(0, bid - won);
}

function isVoid(s: SpadesState, p: number, suit: Suit): boolean {
  return (s.voids?.[p] ?? []).includes(suit);
}

/** Spades not yet seen by `p` (still in other hands). */
function spadesOut(s: SpadesState, p: number): number {
  const seen =
    s.played.filter((c) => c.suit === 'spades').length + s.hands[p].filter((c) => c.suit === 'spades').length;
  return 13 - seen;
}

function liveNilOpponent(s: SpadesState, p: number): number | null {
  for (const q of [(p + 1) % 4, (p + 3) % 4]) if (stillNil(s, q)) return q;
  return null;
}

const highestLoser = (cards: CardData[]) => [...cards].sort((a, b) => cost(b) - cost(a))[0];

/**
 * Hard: medium's card play plus card counting and table reading.
 * - knows which seats are void in which suit, so it avoids leading into an
 *   opponent's ruff and leads suits its partner can ruff;
 * - once its contract is made it keeps winning to set the opponents when that
 *   is still possible, otherwise sheds high losers to dodge bags;
 * - hunts an opponent's nil with low leads and low follows.
 */
function hardChooseCard(s: SpadesState, p: number, legal: CardData[]): CardData {
  const partner = partnerOf(p);
  const opps = [(p + 1) % 4, (p + 3) % 4];
  const tricksLeft = s.hands[p].length;
  const need = teamNeed(s, p);
  const oppNeed = teamNeed(s, opps[0]);
  const ourBags = s.bags[teamOf(p)];
  // After our contract, it is worth fighting on while the opponents can still be set
  const setting = need === 0 && oppNeed > 0 && oppNeed >= tricksLeft - 2 && ourBags < 8;
  const wantTricks = need > 0 || setting;
  const nilOpp = liveNilOpponent(s, p);
  const outSpades = spadesOut(s, p);

  if (stillNil(s, p) || stillNil(s, partner)) return aiChooseCard(s, p, 'medium');

  if (s.trick.length === 0) {
    // Bust an opponent's nil: lead our lowest card in a suit they still hold
    if (nilOpp !== null) {
      const pool = legal.filter((c) => !isVoid(s, nilOpp, c.suit));
      if (pool.length) return [...pool].sort((a, b) => power(a.rank) - power(b.rank))[0];
    }
    const oppRuff = (suit: Suit) =>
      suit !== 'spades' && outSpades > 0 && opps.some((q) => isVoid(s, q, suit));
    const partnerRuff = (suit: Suit) =>
      suit !== 'spades' && isVoid(s, partner, suit) && !opps.some((q) => isVoid(s, q, suit));
    if (wantTricks) {
      const sideTop = legal.filter((c) => c.suit !== 'spades' && isTopOutstanding(c, s, p) && !oppRuff(c.suit));
      if (sideTop.length) return highest(sideTop);
      const ruffLead = legal.filter((c) => partnerRuff(c.suit));
      if (ruffLead.length) return lowest(ruffLead);
      const mySpades = legal.filter((c) => c.suit === 'spades');
      const spadeTop = mySpades.find((c) => isTopOutstanding(c, s, p));
      if (spadeTop && outSpades > 0 && mySpades.length >= 2) return spadeTop;
    }
    // Lead low from the longest side suit nobody can ruff
    const sides = legal.filter((c) => c.suit !== 'spades');
    const safe = sides.filter((c) => !oppRuff(c.suit));
    const pool = safe.length ? safe : sides;
    if (pool.length) {
      const counts = new Map<Suit, number>();
      for (const c of pool) counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1);
      let bestSuit = pool[0].suit;
      for (const [suit, n] of counts) if (n > (counts.get(bestSuit) ?? 0)) bestSuit = suit;
      return lowest(pool.filter((c) => c.suit === bestSuit));
    }
    return lowest(legal);
  }

  const led = s.trick[0].card.suit;
  const winning = currentWinner(s.trick);
  const winners = legal.filter((c) => beats(c, winning.card, led));
  const losers = legal.filter((c) => !beats(c, winning.card, led));
  const lastToPlay = s.trick.length === 3;
  const toPlay = [1, 2, 3].map((k) => (p + k) % 4).slice(0, 3 - s.trick.length);
  const oppBehindCanRuff =
    led !== 'spades' && outSpades > 0 && toPlay.some((q) => teamOf(q) !== teamOf(p) && isVoid(s, q, led));

  // Opponent nil still to play: keep the trick low so they may be forced to take it
  if (nilOpp !== null && toPlay.includes(nilOpp) && winning.player !== nilOpp && losers.length) {
    return lowest(losers);
  }
  // An opponent's nil is winning: let it
  if (nilOpp !== null && winning.player === nilOpp && losers.length) return highestLoser(losers);

  if (winning.player === partner) {
    // Partner holds the trick: only overtake when an opponent behind could still beat it
    const partnerSafe =
      lastToPlay || (isTopOutstanding(winning.card, s, p) && !oppBehindCanRuff) || winning.card.suit === 'spades';
    if (partnerSafe || !wantTricks) {
      return need === 0 && !setting && losers.length ? highestLoser(losers) : lowest(losers.length ? losers : legal);
    }
    const sure = winners.filter((c) => c.suit === led && isTopOutstanding(c, s, p));
    if (sure.length && !oppBehindCanRuff) return lowest(sure);
    return lowest(losers.length ? losers : legal);
  }

  if (winners.length && wantTricks) {
    if (lastToPlay) return lowest(winners);
    const followingSuit = winners[0].suit === led;
    if (followingSuit) {
      const top = winners.filter((c) => isTopOutstanding(c, s, p));
      if (top.length && !oppBehindCanRuff) return lowest(top);
      const strong = winners.filter((c) => power(c.rank) >= 12);
      if (strong.length && s.trick.length === 2 && !oppBehindCanRuff) return lowest(strong);
    } else {
      return lowest(winners);
    }
  }
  if (!wantTricks && losers.length) return highestLoser(losers);
  return lowest(losers.length ? losers : legal);
}
