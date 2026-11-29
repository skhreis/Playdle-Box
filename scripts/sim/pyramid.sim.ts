import type { CardData } from '../../src/components/cards';
import {
  availableSources,
  canDraw,
  canRecycle,
  cardAt,
  createPyramidGame,
  draw,
  hasAnyMove,
  isExposed,
  isWon,
  MAX_PASSES,
  PYRAMID_ROWS,
  PYRAMID_SIZE,
  PyramidState,
  recycle,
  removeKing,
  removePair,
  shuffledDeck,
  simplePlayerWins,
  slotIndex,
  slotRowCol,
  solve,
  Source,
} from '../../src/games/pyramid/engine';
import { check, forSeeds, pct, Sim } from './lib';

const DEALS = 200;

function checkState(s: PyramidState, where: string, failures: string[]): void {
  const left = s.pyramid.filter(Boolean) as CardData[];
  const cards = [...left, ...s.stock, ...s.waste];
  const ids = new Set(cards.map((c) => c.id));
  check(failures, ids.size === cards.length, `${where}: duplicate cards`);
  check(failures, cards.length + s.removed === 52, `${where}: ${cards.length} cards + ${s.removed} removed != 52`);
  check(failures, s.pyramid.length === PYRAMID_SIZE, `${where}: pyramid has ${s.pyramid.length} slots`);
  check(failures, s.pass >= 1 && s.pass <= MAX_PASSES, `${where}: pass ${s.pass}`);
  check(failures, isWon(s) === (left.length === 0), `${where}: isWon mismatch`);
  // Exposure: independent geometric rule (a card is free when both cards below it are gone).
  for (let i = 0; i < PYRAMID_SIZE; i++) {
    const { row, col } = slotRowCol(i);
    const free =
      !!s.pyramid[i] &&
      (row === PYRAMID_ROWS - 1 || (!s.pyramid[slotIndex(row + 1, col)] && !s.pyramid[slotIndex(row + 1, col + 1)]));
    if (free !== isExposed(s.pyramid, i)) failures.push(`${where}: isExposed(${i}) wrong`);
  }
}

type Action = { t: 'king'; a: Source } | { t: 'pair'; a: Source; b: Source } | { t: 'draw' } | { t: 'recycle' };

function legalActions(s: PyramidState): Action[] {
  const out: Action[] = [];
  const srcs = availableSources(s);
  for (const a of srcs) if (cardAt(s, a)!.rank === 13) out.push({ t: 'king', a });
  for (let i = 0; i < srcs.length; i++)
    for (let j = i + 1; j < srcs.length; j++)
      if (cardAt(s, srcs[i])!.rank + cardAt(s, srcs[j])!.rank === 13) out.push({ t: 'pair', a: srcs[i], b: srcs[j] });
  if (canDraw(s)) out.push({ t: 'draw' });
  if (canRecycle(s)) out.push({ t: 'recycle' });
  return out;
}

function apply(s: PyramidState, a: Action): PyramidState | null {
  if (a.t === 'king') return removeKing(s, a.a);
  if (a.t === 'pair') return removePair(s, a.a, a.b);
  if (a.t === 'draw') return canDraw(s) ? draw(s) : null;
  return canRecycle(s) ? recycle(s) : null;
}

const key = (s: PyramidState) =>
  s.pyramid.map((c) => (c ? '1' : '0')).join('') +
  s.stock.map((c) => c.id).join(',') +
  '/' +
  s.waste.map((c) => c.id).join(',') +
  '/' +
  s.pass;

/** Independent DFS over real engine states. */
function search(start: PyramidState, budget: number): { path: Action[] | null; exhausted: boolean } {
  const seen = new Set<string>();
  let nodes = 0;
  let exhausted = false;
  const path: Action[] = [];
  const dfs = (s: PyramidState): boolean => {
    if (isWon(s)) return true;
    if (++nodes > budget) {
      exhausted = true;
      return false;
    }
    const k = key(s);
    if (seen.has(k)) return false;
    seen.add(k);
    for (const a of legalActions(s)) {
      const n = apply(s, a)!;
      path.push(a);
      if (dfs(n)) return true;
      path.pop();
      if (exhausted) return false;
    }
    return false;
  };
  const ok = dfs(start);
  return { path: ok ? path : null, exhausted };
}

/** Simple greedy human-like player: kings, pyramid pairs, waste pairs, draw. */
function greedy(start: PyramidState): boolean {
  let s = start;
  for (let step = 0; step < 500; step++) {
    if (isWon(s)) return true;
    const acts = legalActions(s);
    const pick =
      acts.find((a) => a.t === 'king') ??
      acts.find((a) => a.t === 'pair' && a.a.kind === 'pyramid' && a.b.kind === 'pyramid') ??
      acts.find((a) => a.t === 'pair') ??
      acts.find((a) => a.t === 'draw') ??
      acts.find((a) => a.t === 'recycle');
    if (!pick) return false;
    s = apply(s, pick)!;
  }
  return false;
}

function ranksOf(s: PyramidState): [number[], number[]] {
  return [s.pyramid.map((c) => c!.rank), s.stock.map((c) => c.rank as number).reverse()];
}

const dealSim: Sim = {
  name: 'Pyramid: deals, engine solver vs independent search, greedy play',
  run: () => {
    const failures: string[] = [];
    let proven = 0;
    let unknown = 0;
    let greedyWins = 0;
    let searchWins = 0;
    let rawSolvable = 0;
    let rawUnknown = 0;
    let lengths = 0;
    forSeeds(DEALS, failures, (seed) => {
      const g = createPyramidGame();
      checkState(g, `seed ${seed} deal`, failures);
      check(
        failures,
        g.stock.length === 24 && !g.waste.length && g.pass === 1 && g.removed === 0,
        `seed ${seed}: deal shape`,
      );
      const v = solve(...ranksOf(g), 400000);
      if (v === true) proven++;
      if (v === null) unknown++;
      if (greedy(g)) greedyWins++;

      const r = search(g, 300000);
      if (v === false) check(failures, !r.path, `seed ${seed}: engine solver says lost, search found a win`);
      if (r.path === null && !r.exhausted)
        check(failures, v !== true, `seed ${seed}: engine solver says winnable, search proves lost`);
      if (r.path) {
        searchWins++;
        lengths += r.path.length;
        let s = g;
        r.path.forEach((a, step) => {
          const where = `seed ${seed} step ${step}`;
          const legal = legalActions(s);
          check(failures, hasAnyMove(s) === legal.length > 0, `${where}: hasAnyMove disagrees`);
          const before = JSON.stringify(s);
          const n = apply(s, a);
          check(failures, n !== null, `${where}: legal action rejected`);
          check(failures, JSON.stringify(s) === before, `${where}: action mutated the previous state`);
          if (a.t === 'king' || a.t === 'pair')
            check(failures, n!.removed === s.removed + (a.t === 'king' ? 1 : 2), `${where}: removed counter`);
          checkState(n!, where, failures);
          s = n!;
        });
        check(failures, isWon(s), `seed ${seed}: replayed solution did not win`);
      }

      // Raw shuffles: how many random deals are winnable at all?
      const deck = shuffledDeck();
      const raw = solve(
        deck.slice(0, PYRAMID_SIZE).map((c) => c.rank),
        deck
          .slice(PYRAMID_SIZE)
          .map((c) => c.rank as number)
          .reverse(),
        400000,
      );
      if (raw === true) rawSolvable++;
      if (raw === null) rawUnknown++;
    });
    // Illegal actions must be refused.
    const g = createPyramidGame();
    const covered: Source = { kind: 'pyramid', index: 0 };
    check(failures, removeKing(g, covered) === null, 'removed a covered card');
    check(failures, removePair(g, { kind: 'waste' }, { kind: 'waste' }) === null, 'paired waste with itself');
    return {
      lines: [
        `${DEALS} deals checked (28 pyramid / 24 stock, ${MAX_PASSES} passes)`,
        `dealt boards proven winnable by engine solver: ${pct(proven, DEALS)} (unknown ${unknown})`,
        `independent search wins ${pct(searchWins, DEALS)} (avg ${searchWins ? Math.round(lengths / searchWins) : 0} actions)`,
        `greedy player wins ${pct(greedyWins, DEALS)}`,
        `raw random shuffles winnable: ${pct(rawSolvable, DEALS)} (unknown ${rawUnknown})`,
      ],
      failures,
    };
  },
};

const easySim: Sim = {
  name: 'Pyramid easy: deals the simple player wins',
  run: () => {
    const failures: string[] = [];
    const n = 100;
    let simpleWins = 0;
    let greedyWins = 0;
    const t0 = Date.now();
    forSeeds(n, failures, (seed) => {
      const g = createPyramidGame('easy');
      checkState(g, `easy seed ${seed} deal`, failures);
      check(failures, solve(...ranksOf(g), 400000) === true, `easy seed ${seed}: deal not proven winnable`);
      if (simplePlayerWins(g)) simpleWins++;
      if (greedy(g)) greedyWins++;
    });
    check(failures, simpleWins >= n * 0.98, `only ${simpleWins}/${n} easy deals are simple-player wins`);
    return {
      lines: [
        `${n} easy deals: all proven winnable; engine simple player wins ${pct(simpleWins, n)}, sim greedy ${pct(greedyWins, n)}`,
        `avg deal time ${((Date.now() - t0) / n).toFixed(1)}ms (includes the checks)`,
      ],
      failures,
    };
  },
};

const sims: Sim[] = [dealSim, easySim];
export default sims;
