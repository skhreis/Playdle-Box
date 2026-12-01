import { applyTriPeaksDemoMove, planTriPeaksDemo, triPeaksDemoDeal } from '../../src/games/tripeaks/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'TriPeaks demo: fixed deal, two plays + draw + play, all legal',
    run: () => {
      const failures: string[] = [];
      const a = triPeaksDemoDeal();
      const b = triPeaksDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo deal is not deterministic');
      const plan = planTriPeaksDemo(a);
      const shape = plan.map((m) => m.kind).join(',');
      check(failures, shape === 'play,play,draw,play', `unexpected demo plan ${shape}`);
      let s = a;
      for (const m of plan) {
        const next = applyTriPeaksDemoMove(s, m);
        check(failures, next !== null, `illegal demo move ${JSON.stringify(m)}`);
        if (!next) break;
        s = next;
      }
      return { lines: [`${plan.length} moves: ${shape}`], failures };
    },
  },
];
export default sims;
