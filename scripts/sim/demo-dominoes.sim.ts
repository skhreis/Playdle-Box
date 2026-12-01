import { canPlay, Difficulty, pass, play, roundOutcome } from '../../src/games/dominoes/engine';
import { demoAiTurn, dominoesDemoDeal, isLegalDemoTile, planDominoesDemo } from '../../src/games/dominoes/demo';
import { check, Sim } from './lib';

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

const sims: Sim[] = [
  {
    name: 'Dominoes demo: fixed deal, every planned tile legal against the AI',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const deal = dominoesDemoDeal();
      check(failures, JSON.stringify(deal) === JSON.stringify(dominoesDemoDeal()), 'demo deal is not deterministic');
      for (const d of DIFFICULTIES) {
        const plan = planDominoesDemo(d);
        check(failures, JSON.stringify(plan) === JSON.stringify(planDominoesDemo(d)), `${d}: plan not deterministic`);
        check(failures, plan.length === 3, `${d}: ${plan.length} demo tiles, expected 3`);
        const first = plan[0];
        const opener = first?.before.hands[0].find((t) => t.id === first.tileId);
        check(failures, !!first && first.before.line.length === 0, `${d}: you do not open the round`);
        check(failures, !!opener && opener.a === opener.b, `${d}: the opening tile is not a double`);
        // Replay the way the table does: AI turns on the fixed stream, your auto-pass, then each planned tile.
        let r = deal;
        let i = 0;
        for (let guard = 0; guard < 60 && i < plan.length; guard++) {
          if (roundOutcome(r)) {
            failures.push(`${d}: round ended during the demo`);
            break;
          }
          if (r.current !== 0) {
            r = demoAiTurn(r, d);
            continue;
          }
          if (!canPlay(r, 0)) {
            r = pass(r);
            continue;
          }
          const s = plan[i];
          check(failures, JSON.stringify(r) === JSON.stringify(s.before), `${d}: line differs before tile ${i + 1}`);
          check(failures, isLegalDemoTile(r, s.tileId, s.end), `${d}: illegal demo tile ${s.tileId} on ${s.end}`);
          r = play(r, s.tileId, s.end);
          i++;
        }
        check(failures, i === plan.length, `${d}: replay reached only ${i} tiles`);
        const label = (id: number) => {
          const t = deal.hands[0].find((x) => x.id === id);
          return t ? `${t.a}-${t.b}` : String(id);
        };
        lines.push(`${d}: ${plan.map((s) => `${label(s.tileId)} ${s.end}`).join(', ')}`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
