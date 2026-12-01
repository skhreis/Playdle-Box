import { applyMove, canMove } from '../../src/games/freecell/engine';
import { freeCellDemoDeal, planFreeCellDemo } from '../../src/games/freecell/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'FreeCell demo: fixed deal, column + free cell + uncovered card, all legal',
    run: () => {
      const failures: string[] = [];
      const a = freeCellDemoDeal();
      const b = freeCellDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo deal is not deterministic');
      const plan = planFreeCellDemo(a);
      const shape = plan.map((m) => m.to.kind).join(',');
      check(failures, shape === 'tableau,cell,foundation', `unexpected demo plan ${shape}`);
      let s = a;
      for (const m of plan) {
        check(failures, canMove(s, m.src, m.to), `illegal demo move ${JSON.stringify(m)}`);
        s = applyMove(s, m.src, m.to);
      }
      return { lines: [`${plan.length} moves: ${shape}`], failures };
    },
  },
];
export default sims;
