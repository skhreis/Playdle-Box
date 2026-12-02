/**
 * Tiny harness for headless game simulations.
 *
 * Each `*.sim.ts` file in this folder default-exports a list of `Sim`s. Run
 * them all with `npm run sim`, or only some with `npm run sim -- spider freecell`
 * (matches file or sim names). Engines are imported straight from src/games:
 * they must stay free of React / React Native imports (use components/cards).
 */

export interface SimResult {
  /** One line per notable number, printed under the sim's name. */
  lines: string[];
  /** Anything that indicates a bug. A non-empty list fails the run. */
  failures: string[];
}

export interface Sim {
  name: string;
  run: () => SimResult | Promise<SimResult>;
}

/** Deterministic Math.random (mulberry32) so failures can be replayed. */
export function seedRandom(seed: number): void {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Runs `fn` for seeds 1..n, catching throws as failures with the seed. */
export function forSeeds(
  n: number,
  failures: string[],
  fn: (seed: number) => void
): void {
  for (let seed = 1; seed <= n; seed++) {
    seedRandom(seed);
    try {
      fn(seed);
    } catch (e) {
      failures.push(`seed ${seed}: threw ${(e as Error)?.stack ?? String(e)}`);
      if (failures.length > 20) return;
    }
  }
}

export function pct(part: number, total: number): string {
  return total === 0 ? '0%' : `${((part / total) * 100).toFixed(1)}%`;
}

export function check(failures: string[], cond: boolean, message: string): void {
  if (!cond) failures.push(message);
}
