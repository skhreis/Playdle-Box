import { applySolitaireDemoMove, planSolitaireDemo, solitaireDemoDeal } from '../../src/games/solitaire/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Solitaire demo: fixed deal, column move + draw + Ace home, all legal',
    run: () => {
      const failures: string[] = [];
      const a = solitaireDemoDeal();
      const b = solitaireDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo deal is not deterministic');
      check(failures, a.drawCount === 1, 'demo deal is not Draw 1');
      const plan = planSolitaireDemo(a);
      const shape = plan.map((m) => m.kind).join(',');
      check(failures, shape === 'column,draw,wasteAce', `unexpected demo plan ${shape}`);
      let s = a;
      for (const m of plan) {
        const next = applySolitaireDemoMove(s, m);
        check(failures, next !== null, `illegal demo move ${JSON.stringify(m)}`);
        if (!next) break;
        s = next;
      }
      return { lines: [`${plan.length} moves: ${shape}`], failures };
    },
  },
];
export default sims;
