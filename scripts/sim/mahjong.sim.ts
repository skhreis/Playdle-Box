import {
  createDeal,
  Deal,
  freeTiles,
  hasMove,
  isFree,
  layoutPositions,
  LayoutId,
  matchKey,
  REGULAR_FACES,
} from '../../src/games/mahjong/engine';
import { check, forSeeds, pct, Sim } from './lib';

const DEALS = 120;
const BUDGET = 60000;

const overlap = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;

/** Free rule re-implemented from geometry: nothing on top (any height), and left or right open. */
function geoFree(deal: Deal, present: boolean[], i: number): boolean {
  if (!present[i]) return false;
  const a = deal.tiles[i];
  let leftBlocked = false;
  let rightBlocked = false;
  for (let j = 0; j < deal.tiles.length; j++) {
    if (j === i || !present[j]) continue;
    const b = deal.tiles[j];
    if (b.z > a.z && overlap(a, b)) return false;
    if (b.z === a.z && Math.abs(a.y - b.y) < 2) {
      if (b.x + 2 === a.x) leftBlocked = true;
      if (b.x === a.x + 2) rightBlocked = true;
    }
  }
  return !leftBlocked || !rightBlocked;
}

function checkLayout(layout: LayoutId, transposed: boolean, failures: string[]): void {
  const slots = layoutPositions(layout, transposed);
  const where = `${layout}${transposed ? ' (transposed)' : ''}`;
  check(failures, slots.length === (layout === 'full' ? 144 : 72), `${where}: ${slots.length} slots`);
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++)
      if (slots[i].z === slots[j].z && overlap(slots[i], slots[j])) failures.push(`${where}: slots ${i}/${j} overlap`);
    const s = slots[i];
    if (s.z === 0) continue;
    // Every half-cell of a raised tile must rest on a tile one level down.
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const cx = s.x + dx;
      const cy = s.y + dy;
      const held = slots.some((b) => b.z === s.z - 1 && cx >= b.x && cx < b.x + 2 && cy >= b.y && cy < b.y + 2);
      if (!held) failures.push(`${where}: slot ${i} (z${s.z}) floats over half-cell ${cx},${cy}`);
    }
  }
}

function checkDeal(deal: Deal, where: string, failures: string[]): void {
  const n = deal.tiles.length;
  const counts = new Map<string, number>();
  for (const t of deal.tiles) counts.set(t.face, (counts.get(t.face) ?? 0) + 1);
  const copies = deal.layout === 'full' ? 4 : 2;
  for (const f of REGULAR_FACES) check(failures, counts.get(f) === copies, `${where}: face ${f} x${counts.get(f)}`);
  const bonus = [...counts.keys()].filter((f) => f[0] === 'f' || f[0] === 's');
  check(
    failures,
    bonus.every((f) => counts.get(f) === 1),
    `${where}: a flower/season appears twice`,
  );
  check(failures, bonus.length === (deal.layout === 'full' ? 8 : 4), `${where}: ${bonus.length} bonus tiles`);
  check(
    failures,
    deal.tiles.every((t) => t.face !== ''),
    `${where}: blank tile`,
  );
  const keyCounts = new Map<string, number>();
  for (const t of deal.tiles) keyCounts.set(matchKey(t.face), (keyCounts.get(matchKey(t.face)) ?? 0) + 1);
  check(
    failures,
    [...keyCounts.values()].every((v) => v % 2 === 0),
    `${where}: a match group is odd`,
  );
  check(failures, deal.tiles.every((t, i) => t.id === i) && n % 2 === 0, `${where}: ids`);
}

/* --------------------------------- Solver --------------------------------- */

interface Pair {
  a: number;
  b: number;
}

function freeGroups(deal: Deal, present: boolean[]): Map<string, number[]> {
  const g = new Map<string, number[]>();
  for (const i of freeTiles(deal, present)) {
    const k = matchKey(deal.tiles[i].face);
    const arr = g.get(k);
    if (arr) arr.push(i);
    else g.set(k, [i]);
  }
  return g;
}

function remainingOf(deal: Deal, present: boolean[], k: string): number {
  let n = 0;
  for (let i = 0; i < deal.tiles.length; i++) if (present[i] && matchKey(deal.tiles[i].face) === k) n++;
  return n;
}

/** How many tiles a removal would help free (tiles under it or beside it). */
function blockScore(deal: Deal, i: number): number {
  return deal.tiles[i].z * 3 + deal.left[i].length + deal.right[i].length;
}

function candidatePairs(deal: Deal, present: boolean[]): { safe: Pair | null; pairs: Pair[] } {
  const groups = freeGroups(deal, present);
  const pairs: Pair[] = [];
  for (const [k, tiles] of groups) {
    if (tiles.length < 2) continue;
    const rem = remainingOf(deal, present, k);
    // All remaining tiles of this kind are free: removing them can never hurt.
    if (tiles.length === rem) return { safe: { a: tiles[0], b: tiles[1] }, pairs: [] };
    for (let x = 0; x < tiles.length; x++)
      for (let y = x + 1; y < tiles.length; y++) pairs.push({ a: tiles[x], b: tiles[y] });
  }
  pairs.sort((p, q) => blockScore(deal, q.a) + blockScore(deal, q.b) - blockScore(deal, p.a) - blockScore(deal, p.b));
  return { safe: null, pairs };
}

function solve(deal: Deal): { path: Pair[] | null; exhausted: boolean } {
  const seen = new Set<string>();
  let nodes = 0;
  let exhausted = false;
  const path: Pair[] = [];
  const present = deal.tiles.map(() => true);
  let left = deal.tiles.length;
  const dfs = (): boolean => {
    if (left === 0) return true;
    if (++nodes > BUDGET) {
      exhausted = true;
      return false;
    }
    const k = present.map((p) => (p ? 1 : 0)).join('');
    if (seen.has(k)) return false;
    seen.add(k);
    const { safe, pairs } = candidatePairs(deal, present);
    for (const p of safe ? [safe] : pairs) {
      present[p.a] = present[p.b] = false;
      left -= 2;
      path.push(p);
      if (dfs()) return true;
      path.pop();
      present[p.a] = present[p.b] = true;
      left += 2;
      if (exhausted || safe) return false;
    }
    return false;
  };
  return { path: dfs() ? path : null, exhausted };
}

/** Random free pair each turn, like a careless player. */
function randomPlay(deal: Deal): boolean {
  const present = deal.tiles.map(() => true);
  for (;;) {
    if (!present.some(Boolean)) return true;
    const pairs: Pair[] = [];
    for (const tiles of freeGroups(deal, present).values())
      for (let x = 0; x < tiles.length; x++)
        for (let y = x + 1; y < tiles.length; y++) pairs.push({ a: tiles[x], b: tiles[y] });
    if (!pairs.length) return false;
    const p = pairs[Math.floor(Math.random() * pairs.length)];
    present[p.a] = present[p.b] = false;
  }
}

/** One-step greedy: safe pairs first, else the pair that frees the most tiles. */
function greedyPlay(deal: Deal): boolean {
  const present = deal.tiles.map(() => true);
  for (;;) {
    if (!present.some(Boolean)) return true;
    const { safe, pairs } = candidatePairs(deal, present);
    const p = safe ?? pairs[0];
    if (!p) return false;
    present[p.a] = present[p.b] = false;
  }
}

function layoutSim(layout: LayoutId): Sim {
  return {
    name: `Mahjong ${layout}: layout, free rule, solvable deals`,
    run: () => {
      const failures: string[] = [];
      checkLayout(layout, false, failures);
      checkLayout(layout, true, failures);
      let solved = 0;
      let exhausted = 0;
      let deadStart = 0;
      let randomWins = 0;
      let greedyWins = 0;
      const initialFree = [0, 0];
      const randomByOr = [0, 0];
      forSeeds(DEALS, failures, (seed) => {
        const transposed = seed % 2 === 0;
        const deal = createDeal(layout, transposed);
        const where = `seed ${seed}${transposed ? ' T' : ''}`;
        checkDeal(deal, where, failures);
        const present = deal.tiles.map(() => true);
        if (!hasMove(deal, present)) deadStart++;
        initialFree[transposed ? 1 : 0] += freeTiles(deal, present).length;
        if (randomPlay(deal)) {
          randomWins++;
          randomByOr[transposed ? 1 : 0]++;
        }
        if (greedyPlay(deal)) greedyWins++;

        const r = solve(deal);
        if (r.exhausted) exhausted++;
        else check(failures, r.path !== null, `${where}: deal proven unsolvable (engine promises solvable deals)`);
        if (r.path) solved++;
        // The dealer's own clearance order must be a real solution.
        const removed = new Set(deal.solution.flat());
        check(
          failures,
          deal.solution.length * 2 === deal.tiles.length && removed.size === deal.tiles.length,
          `${where}: recorded solution does not cover every tile once`,
        );
        const plans: Pair[][] = [deal.solution.map(([a, b]) => ({ a, b }))];
        if (r.path) plans.push(r.path);
        for (const plan of plans) replay(deal, plan, where, failures);
      });
      return {
        lines: [
          `${DEALS} deals checked (${layout === 'full' ? 144 : 72} tiles, faces x${layout === 'full' ? 4 : 2}, both orientations)`,
          `recorded dealer solution replays cleanly on 100% of deals (checked above)`,
          `independent solver clears ${pct(solved, DEALS)} (budget ran out on ${exhausted}); dead at start: ${deadStart}`,
          `avg free tiles at start: landscape ${(initialFree[0] / (DEALS / 2)).toFixed(1)}, portrait (transposed) ${(initialFree[1] / (DEALS / 2)).toFixed(1)}`,
          `random-pair clears: landscape ${pct(randomByOr[0], DEALS / 2)}, portrait ${pct(randomByOr[1], DEALS / 2)}`,
          `random-pair player clears ${pct(randomWins, DEALS)}, one-step greedy clears ${pct(greedyWins, DEALS)}`,
        ],
        failures,
      };
    },
  };
}

/** Replays a clearance, checking the free rule and the no-move detection on every board. */
function replay(deal: Deal, plan: Pair[], where: string, failures: string[]): void {
  const p = deal.tiles.map(() => true);
  const r = { path: plan };
  r.path.forEach((pair, step) => {
    const w = `${where} step ${step}`;
    for (let i = 0; i < p.length; i++)
      if (isFree(i, p, deal) !== geoFree(deal, p, i)) failures.push(`${w}: isFree(${i}) disagrees with geometry`);
    check(failures, isFree(pair.a, p, deal) && isFree(pair.b, p, deal), `${w}: solver pair not free`);
    check(
      failures,
      matchKey(deal.tiles[pair.a].face) === matchKey(deal.tiles[pair.b].face),
      `${w}: solver pair does not match`,
    );
    p[pair.a] = p[pair.b] = false;
    const anyPair = [...freeGroups(deal, p).values()].some((g) => g.length >= 2);
    check(failures, hasMove(deal, p) === anyPair, `${w}: hasMove disagrees`);
    if (step < r.path!.length - 1) check(failures, anyPair, `${w}: solution path hits a dead board`);
  });
  check(
    failures,
    p.every((x) => !x),
    `${where}: solution did not clear the board`,
  );
}

const sims: Sim[] = [layoutSim('quick'), layoutSim('full')];
export default sims;
