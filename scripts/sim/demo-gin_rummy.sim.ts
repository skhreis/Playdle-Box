import type { Difficulty } from '../../src/games/gin_rummy/engine';
import { applyDemoMove, deadwoodOf, demoAiTurn, ginDemoDeal, planGinDemo } from '../../src/games/gin_rummy/demo';
import { check, Sim } from './lib';

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

const sims: Sim[] = [
  {
    name: 'Gin Rummy demo: fixed deal, every planned draw and discard legal against the AI',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const deal = ginDemoDeal();
      check(failures, JSON.stringify(deal) === JSON.stringify(ginDemoDeal()), 'demo deal is not deterministic');
      check(failures, deal.current === 0 && deal.phase === 'draw', 'you do not move first in the demo deal');
      for (const d of DIFFICULTIES) {
        const plan = planGinDemo(d);
        check(failures, JSON.stringify(plan) === JSON.stringify(planGinDemo(d)), `${d}: plan not deterministic`);
        check(failures, plan.length === 4, `${d}: ${plan.length} demo moves, expected 2 turns`);
        const draws = plan.filter((p) => p.move.kind === 'draw').map((p) => (p.move.kind === 'draw' ? p.move.from : ''));
        check(failures, draws.includes('discard'), `${d}: never takes the discard`);
        check(failures, draws.includes('stock'), `${d}: never draws from the stock`);
        // Replay the way the screen does.
        let s = deal;
        let i = 0;
        for (let guard = 0; guard < 40 && i < plan.length; guard++) {
          if (s.phase !== 'draw' && s.phase !== 'discard') {
            failures.push(`${d}: hand ended during the demo`);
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
        lines.push(
          `${d}: ${plan.map((p) => (p.move.kind === 'draw' ? `draw ${p.move.from}` : `throw ${p.move.cardId}`)).join(', ')}; deadwood ${deadwoodOf(deal.hands[0])} -> ${deadwoodOf(s.hands[0])}`
        );
      }
      return { lines, failures };
    },
  },
];
export default sims;
