import type { Difficulty } from '../../src/games/crazy_eights/engine';
import {
  applyAiAction,
  applyDemoMove,
  crazyEightsDemoDeal,
  demoAiAction,
  planCrazyEightsDemo,
} from '../../src/games/crazy_eights/demo';
import { check, Sim } from './lib';

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

const sims: Sim[] = [
  {
    name: 'Crazy Eights demo: fixed deal, every planned move legal against the AI',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      check(
        failures,
        JSON.stringify(crazyEightsDemoDeal()) === JSON.stringify(crazyEightsDemoDeal()),
        'demo deal is not deterministic'
      );
      for (const d of DIFFICULTIES) {
        const plan = planCrazyEightsDemo(d);
        check(failures, JSON.stringify(plan) === JSON.stringify(planCrazyEightsDemo(d)), `${d}: plan not deterministic`);
        check(failures, plan.length === 4, `${d}: ${plan.length} demo moves, expected 4`);
        const kinds: string[] = plan.map((p) => (p.move.kind === 'draw' ? 'draw' : p.move.lesson));
        for (const k of ['suit', 'rank', 'eight', 'draw']) check(failures, kinds.includes(k), `${d}: no "${k}" move`);
        // Replay the way the screen does: AI turns on its fixed stream, then each planned move.
        let s = crazyEightsDemoDeal();
        let i = 0;
        for (let guard = 0; guard < 80 && i < plan.length; guard++) {
          if (s.winner !== null) {
            failures.push(`${d}: round ended during the demo`);
            break;
          }
          if (s.turn !== 0) {
            s = applyAiAction(s, demoAiAction(s, d));
            continue;
          }
          check(failures, JSON.stringify(s) === JSON.stringify(plan[i].before), `${d}: table differs before move ${i + 1}`);
          const next = applyDemoMove(s, plan[i].move);
          check(failures, next !== null, `${d}: illegal demo move ${JSON.stringify(plan[i].move)}`);
          if (!next) break;
          s = next;
          i++;
        }
        check(failures, i === plan.length, `${d}: replay reached only ${i} moves`);
        lines.push(`${d}: ${kinds.join(', ')}`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
