/**
 * Block dominoes engine (double-six, no drawing). Pure logic, no React.
 */

export interface Tile {
  id: number;
  a: number;
  b: number;
}

/** A tile on the line, oriented so `left` touches the previous tile. */
export interface Placed {
  tile: Tile;
  left: number;
  right: number;
}

export type End = 'left' | 'right';

export interface RoundState {
  hands: Tile[][];
  line: Placed[];
  current: number;
  /** Consecutive passes; the game is blocked when everyone passes. */
  passes: number;
  /** Tile that must open the round (highest double), or null once played. */
  opener: number | null;
  lastPlayed: number | null;
  /** Public information: per player, the end numbers they have passed on (so hold none of). */
  passedOn: number[][];
}

export type Difficulty = 'easy' | 'medium' | 'hard';

export const TARGET_SCORE = 100;

export function fullSet(): Tile[] {
  const tiles: Tile[] = [];
  let id = 0;
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) tiles.push({ id: id++, a, b });
  return tiles;
}

export function isDouble(t: Tile): boolean {
  return t.a === t.b;
}

export function pips(t: Tile): number {
  return t.a + t.b;
}

export function handPips(hand: Tile[]): number {
  return hand.reduce((s, t) => s + pips(t), 0);
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function deal(players: number): RoundState {
  const tiles = shuffle(fullSet());
  const hands: Tile[][] = [];
  for (let p = 0; p < players; p++) {
    hands.push(tiles.slice(p * 7, p * 7 + 7).sort((x, y) => x.a - y.a || x.b - y.b));
  }
  // The highest double opens; if nobody holds a double, the heaviest tile.
  let starter = 0;
  let openTile: Tile | null = null;
  const better = (t: Tile, cur: Tile | null) => {
    if (!cur) return true;
    if (isDouble(t) !== isDouble(cur)) return isDouble(t);
    return pips(t) > pips(cur) || (pips(t) === pips(cur) && Math.max(t.a, t.b) > Math.max(cur.a, cur.b));
  };
  hands.forEach((h, p) =>
    h.forEach((t) => {
      if (better(t, openTile)) {
        openTile = t;
        starter = p;
      }
    })
  );
  return {
    hands,
    line: [],
    current: starter,
    passes: 0,
    opener: openTile ? (openTile as Tile).id : null,
    lastPlayed: null,
    passedOn: hands.map(() => []),
  };
}

export function lineEnds(line: Placed[]): { left: number; right: number } | null {
  if (!line.length) return null;
  return { left: line[0].left, right: line[line.length - 1].right };
}

/** Ends a tile may be played on. */
export function playableEnds(state: RoundState, tile: Tile): End[] {
  if (state.opener !== null) return tile.id === state.opener ? ['right'] : [];
  const ends = lineEnds(state.line);
  if (!ends) return ['right'];
  const out: End[] = [];
  if (tile.a === ends.left || tile.b === ends.left) out.push('left');
  if (tile.a === ends.right || tile.b === ends.right) out.push('right');
  return out;
}

export function canPlay(state: RoundState, player: number): boolean {
  return state.hands[player].some((t) => playableEnds(state, t).length > 0);
}

export function play(state: RoundState, tileId: number, end: End): RoundState {
  const player = state.current;
  const hand = state.hands[player];
  const tile = hand.find((t) => t.id === tileId);
  if (!tile || !playableEnds(state, tile).includes(end)) return state;
  const ends = lineEnds(state.line);
  let placed: Placed;
  if (!ends) {
    placed = { tile, left: tile.a, right: tile.b };
  } else if (end === 'left') {
    placed = tile.b === ends.left ? { tile, left: tile.a, right: tile.b } : { tile, left: tile.b, right: tile.a };
  } else {
    placed = tile.a === ends.right ? { tile, left: tile.a, right: tile.b } : { tile, left: tile.b, right: tile.a };
  }
  const line = end === 'left' && ends ? [placed, ...state.line] : [...state.line, placed];
  const hands = state.hands.map((h, p) => (p === player ? h.filter((t) => t.id !== tileId) : h));
  return {
    hands,
    line,
    current: (player + 1) % hands.length,
    passes: 0,
    opener: null,
    lastPlayed: tileId,
    passedOn: state.passedOn ?? hands.map(() => []),
  };
}

export function pass(state: RoundState): RoundState {
  const ends = lineEnds(state.line);
  let passedOn = state.passedOn ?? state.hands.map(() => []);
  if (ends) {
    const mine = passedOn[state.current] ?? [];
    const add = [ends.left, ends.right].filter((v, i, a) => a.indexOf(v) === i && !mine.includes(v));
    if (add.length) passedOn = passedOn.map((l, p) => (p === state.current ? [...mine, ...add] : l));
  }
  return {
    ...state,
    passedOn,
    current: (state.current + 1) % state.hands.length,
    passes: state.passes + 1,
  };
}

export interface RoundOutcome {
  /** Winning player, or null on a tied block. */
  winner: number | null;
  points: number;
  blocked: boolean;
}

/** Returns the outcome once the round has ended, otherwise null. */
export function roundOutcome(state: RoundState): RoundOutcome | null {
  const n = state.hands.length;
  const emptied = state.hands.findIndex((h) => h.length === 0);
  if (emptied >= 0) {
    const points = state.hands.reduce((s, h, p) => (p === emptied ? s : s + handPips(h)), 0);
    return { winner: emptied, points, blocked: false };
  }
  // Blocked: nobody can play (or everyone has passed in turn)
  const anyMove = state.hands.some((_, p) => canPlay(state, p));
  if (anyMove && state.passes < n) return null;
  const totals = state.hands.map(handPips);
  const low = Math.min(...totals);
  const lows = totals.filter((t) => t === low).length;
  if (lows > 1) return { winner: null, points: 0, blocked: true };
  const winner = totals.indexOf(low);
  const points = totals.reduce((s, t, p) => (p === winner ? s : s + t), 0);
  return { winner, points, blocked: true };
}

/** Ends of the line after playing `tile` on `end`. */
function endsAfter(state: RoundState, tile: Tile, end: End): { left: number; right: number } {
  const ends = lineEnds(state.line);
  if (!ends) return { left: tile.a, right: tile.b };
  if (end === 'left') return { left: tile.a === ends.left ? tile.b : tile.a, right: ends.right };
  return { left: ends.left, right: tile.b === ends.right ? tile.a : tile.b };
}

function legalPlays(state: RoundState): { tile: Tile; end: End }[] {
  const out: { tile: Tile; end: End }[] = [];
  for (const t of state.hands[state.current]) {
    const ends = playableEnds(state, t);
    // Both ends showing the same number give the same result: try one
    const le = lineEnds(state.line);
    const same = le && le.left === le.right;
    for (const end of same ? ends.slice(0, 1) : ends) out.push({ tile: t, end });
  }
  return out;
}

/**
 * Hard: scores every legal play. It keeps tiles it can still play on the new
 * ends (and a spread of numbers), plays doubles and heavy tiles early, and
 * blocks: it steers the ends towards numbers the next players have passed on,
 * or numbers that are mostly accounted for in its own hand and on the table.
 */
function hardChoice(state: RoundState): { tileId: number; end: End } | null {
  const plays = legalPlays(state);
  if (!plays.length) return null;
  if (plays.length === 1) return { tileId: plays[0].tile.id, end: plays[0].end };
  const me = state.current;
  const n = state.hands.length;
  const passedOn = state.passedOn ?? state.hands.map(() => []);
  const visible = new Array(7).fill(0);
  for (const pl of state.line) {
    visible[pl.tile.a]++;
    if (pl.tile.b !== pl.tile.a) visible[pl.tile.b]++;
  }
  let best = plays[0];
  let bestScore = -Infinity;
  for (const pl of plays) {
    const rest = state.hands[me].filter((t) => t.id !== pl.tile.id);
    if (!rest.length) return { tileId: pl.tile.id, end: pl.end };
    const e = endsAfter(state, pl.tile, pl.end);
    const fits = (t: Tile) => t.a === e.left || t.b === e.left || t.a === e.right || t.b === e.right;
    const followUps = rest.filter(fits).length;
    const numbers = new Set(rest.flatMap((t) => [t.a, t.b])).size;
    let score = pips(pl.tile) * 1.2 + (isDouble(pl.tile) ? 4 : 0) + followUps * 3 + numbers * 1.2;
    if (followUps === 0) score -= 6;
    // Blocking: hurt the players who move next
    for (let k = 1; k < n; k++) {
      const q = (me + k) % n;
      const w = k === 1 ? 1.6 : 1 / k;
      const lacks = passedOn[q] ?? [];
      const l = lacks.includes(e.left);
      const r = lacks.includes(e.right);
      if (l && r) score += 9 * w;
      else if (l || r) score += 2 * w;
    }
    // Ends on numbers that are mostly out of other hands
    const mineAfter = new Array(7).fill(0);
    for (const t of rest) {
      mineAfter[t.a]++;
      if (t.b !== t.a) mineAfter[t.b]++;
    }
    const vis = visible.slice();
    vis[pl.tile.a]++;
    if (pl.tile.b !== pl.tile.a) vis[pl.tile.b]++;
    for (const v of e.left === e.right ? [e.left] : [e.left, e.right]) {
      const othersLeft = 7 - vis[v] - mineAfter[v];
      if (mineAfter[v] > 0) score += (7 - othersLeft) * 0.6;
    }
    if (score > bestScore) {
      bestScore = score;
      best = pl;
    }
  }
  return { tileId: best.tile.id, end: best.end };
}

/**
 * AI move for the current player, or null when it must pass.
 * Easy plays a random legal tile; medium plays the heaviest playable tile;
 * hard plans for follow-ups and blocking (see `hardChoice`).
 */
export function aiChoice(state: RoundState, difficulty: Difficulty = 'medium'): { tileId: number; end: End } | null {
  if (difficulty === 'hard') return hardChoice(state);
  if (difficulty === 'easy') {
    const plays = legalPlays(state);
    if (!plays.length) return null;
    const pl = plays[Math.floor(Math.random() * plays.length)];
    return { tileId: pl.tile.id, end: pl.end };
  }
  return mediumChoice(state);
}

/** Medium: play the heaviest playable tile. */
function mediumChoice(state: RoundState): { tileId: number; end: End } | null {
  const hand = state.hands[state.current];
  let best: { tileId: number; end: End; weight: number } | null = null;
  for (const t of hand) {
    const ends = playableEnds(state, t);
    if (!ends.length) continue;
    const weight = pips(t) * 10 + (isDouble(t) ? 1 : 0);
    if (!best || weight > best.weight) best = { tileId: t.id, end: ends[0], weight };
  }
  return best ? { tileId: best.tileId, end: best.end } : null;
}
