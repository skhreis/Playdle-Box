import { applyPyramidDemoMove, planPyramidDemo, pyramidDemoDeal } from '../../src/games/pyramid/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Pyramid demo: fixed deal, pair + King + draw + waste pair, all legal',
    run: () => {
      const failures: string[] = [];
      const a = pyramidDemoDeal();
      const b = pyramidDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo deal is not deterministic');
      const plan = planPyramidDemo(a);
      const shape = plan.map((m) => m.kind).join(',');
      check(failures, shape === 'pair,king,draw,pair', `unexpected demo plan ${shape}`);
      let s = a;
      for (const m of plan) {
        const next = applyPyramidDemoMove(s, m);
        check(failures, next !== null, `illegal demo move ${JSON.stringify(m)}`);
        if (!next) break;
        s = next;
      }
      return { lines: [`${plan.length} moves: ${shape}`], failures };
    },
  },
];
export default sims;
