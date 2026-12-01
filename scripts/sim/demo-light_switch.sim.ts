import { allOff, minTaps, toggleAt } from '../../src/games/light_switch/engine';
import { lightsDemoPuzzle, planLightsDemo } from '../../src/games/light_switch/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Light Switch demo: fixed puzzle, every demo tap is on a shortest solution',
    run: () => {
      const failures: string[] = [];
      const p = lightsDemoPuzzle();
      check(failures, JSON.stringify(p) === JSON.stringify(lightsDemoPuzzle()), 'demo puzzle is not deterministic');
      check(failures, p.size === 4 && p.par === 4, `puzzle ${p.size}x${p.size} par ${p.par} (want 4x4 par 4)`);
      const taps = planLightsDemo(p);
      check(failures, taps.length === p.par - 1, `${taps.length} demo taps for par ${p.par}`);
      let lights = p.lights;
      let left = minTaps(lights, p.size);
      for (const t of taps) {
        lights = toggleAt(lights, p.size, t);
        const now = minTaps(lights, p.size);
        check(failures, now === left - 1, `tap ${t} is not optimal`);
        left = now;
      }
      check(failures, !allOff(lights) && left === 1, 'demo should leave exactly one tap');
      return {
        lines: [`par ${p.par}, lit ${p.lights.filter(Boolean).length}, taps ${taps.join(', ')}, then ${lights.filter(Boolean).length} lit`],
        failures,
      };
    },
  },
];
export default sims;
