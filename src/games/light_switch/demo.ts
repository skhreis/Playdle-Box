/**
 * Light Switch's "watch a demo": a fixed 4x4 puzzle and the first taps of a
 * shortest solution. The demo stops one tap short so the player finishes it.
 * Pure (no React) so scripts/sim can check it.
 */
import { withSeed } from '../../lib/random';
import { generateLights, LightPuzzle, minTaps, toggleAt } from './engine';

export const LIGHTS_DEMO_SEED = 4;
export const LIGHTS_DEMO_SIZE = 4;

export function lightsDemoPuzzle(): LightPuzzle {
  return withSeed(LIGHTS_DEMO_SEED, () => generateLights(LIGHTS_DEMO_SIZE));
}

/**
 * Taps that each bring the board one step closer to solved (the fewest taps
 * left drops by one), leaving the last `leave` taps to the player. Among
 * optimal taps, the one that turns off the most lights is shown.
 */
export function planLightsDemo(p: LightPuzzle, leave = 1): number[] {
  const taps: number[] = [];
  let lights = p.lights;
  let left = minTaps(lights, p.size);
  while (left > leave) {
    let best = -1;
    let bestOn = Infinity;
    for (let i = 0; i < lights.length; i++) {
      const next = toggleAt(lights, p.size, i);
      if (minTaps(next, p.size) !== left - 1) continue;
      const on = next.filter(Boolean).length;
      if (on < bestOn) {
        bestOn = on;
        best = i;
      }
    }
    if (best < 0) break;
    taps.push(best);
    lights = toggleAt(lights, p.size, best);
    left--;
  }
  return taps;
}
