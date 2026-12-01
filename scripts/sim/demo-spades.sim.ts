import { Difficulty, resolveTrick } from '../../src/games/spades/engine';
import { applyDemoMove, demoAiTurn, planSpadesDemo, spadesDemoDeal } from '../../src/games/spades/demo';
import { check, Sim } from './lib';

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

const sims: Sim[] = [
  {
    name: 'Spades demo: fixed deal, bid and every planned card legal against the AI',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      check(failures, JSON.stringify(spadesDemoDeal()) === JSON.stringify(spadesDemoDeal()), 'demo deal is not deterministic');
      for (const d of DIFFICULTIES) {
        const plan = planSpadesDemo(d);
        check(failures, JSON.stringify(plan) === JSON.stringify(planSpadesDemo(d)), `${d}: plan not deterministic`);
        check(failures, plan.length === 4, `${d}: ${plan.length} demo moves, expected a bid and 3 cards`);
        check(failures, plan[0]?.move.kind === 'bid', `${d}: the demo does not start with your bid`);
        const lessons: string[] = plan.map((p) => (p.move.kind === 'bid' ? `bid ${p.move.bid}` : p.move.lesson));
        check(failures, lessons.includes('follow'), `${d}: no follow-suit card`);
        check(failures, lessons.includes('trump'), `${d}: no trump`);
        // Replay the way the screen does: AI turns on the fixed stream, tricks collected, then each planned move.
        let s = spadesDemoDeal();
        let i = 0;
        for (let guard = 0; guard < 120 && i < plan.length; guard++) {
          if (s.phase === 'trick_end') {
            s = resolveTrick(s);
            continue;
          }
          if (s.phase !== 'bidding' && s.phase !== 'playing') {
            failures.push(`${d}: round ended during the demo`);
            break;
          }
          if (s.current !== 0) {
            s = demoAiTurn(s, d);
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
        lines.push(`${d}: ${lessons.join(', ')}`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
