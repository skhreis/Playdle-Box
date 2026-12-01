import { applyMove, canMove } from '../../src/games/spider/engine';
import { planSpiderDemo, spiderDemoDeal } from '../../src/games/spider/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Spider demo: fixed deal, every planned move legal',
    run: () => {
      const failures: string[] = [];
      const a = spiderDemoDeal();
      const b = spiderDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo deal is not deterministic');
      const plan = planSpiderDemo(a);
      check(failures, plan.length >= 3, `only ${plan.length} demo moves`);
      let s = a;
      for (const m of plan) {
        check(failures, canMove(s, m.from, m.index, m.to), `illegal demo move ${JSON.stringify(m)}`);
        s = applyMove(s, m.from, m.index, m.to);
      }
      return { lines: [`${plan.length} moves: ${plan.map((m) => `${m.from}->${m.to}`).join(', ')}`], failures };
    },
  },
];
export default sims;
