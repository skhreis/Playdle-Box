import { applyMove, legalMoves } from '../../src/games/checkers/engine';
import { checkersDemoAiMove, checkersDemoBoard, planCheckersDemo, sameMove } from '../../src/games/checkers/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Checkers demo: fixed position, step + forced jump + crown, all legal',
    run: () => {
      const failures: string[] = [];
      const a = planCheckersDemo(checkersDemoBoard());
      const b = planCheckersDemo(checkersDemoBoard());
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo plan is not deterministic');
      check(failures, a.map((m) => m.kind).join(',') === 'step,jump,crown', `plan kinds ${a.map((m) => m.kind).join(',')}`);
      let s = checkersDemoBoard();
      const lines: string[] = [];
      a.forEach((m, i) => {
        const legal = legalMoves(s, 1);
        check(failures, legal.some((x) => sameMove(x, m.move)), `illegal demo move ${JSON.stringify(m.move)}`);
        if (m.kind === 'jump') {
          // A jump is shown as "forced": no plain step may be legal then.
          check(failures, legal.every((x) => x.captures.length > 0), 'jump step is not forced');
        }
        s = applyMove(s, m.move);
        if (m.kind === 'crown') check(failures, s[m.move.path[m.move.path.length - 1]] === 2, 'crown move did not crown');
        const reply = checkersDemoAiMove(s, i);
        check(failures, !!reply, `AI has no reply after move ${i + 1}`);
        if (reply) s = applyMove(s, reply);
        lines.push(`${m.kind} ${m.move.from}->${m.move.path.join('->')}; AI ${reply?.from}->${reply?.path.join('->')}`);
      });
      return { lines, failures };
    },
  },
];
export default sims;
