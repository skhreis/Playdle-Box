import { applyMove, flipsFor, legalMoves } from '../../src/games/reversi/engine';
import { CORNERS, planReversiDemo, reversiDemoAiMove, reversiDemoBoard } from '../../src/games/reversi/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Reversi demo: fixed position, sandwich then corner, all legal',
    run: () => {
      const failures: string[] = [];
      const start = reversiDemoBoard();
      check(failures, JSON.stringify(start) === JSON.stringify(reversiDemoBoard()), 'demo deal is not deterministic');
      const plan = planReversiDemo(start);
      check(failures, JSON.stringify(plan) === JSON.stringify(planReversiDemo(reversiDemoBoard())), 'plan is not deterministic');
      check(failures, plan.length === 2, `only ${plan.length} demo moves`);
      check(failures, !!plan[0] && !plan[0].corner && plan[0].flips.length >= 2, 'first move should be a plain multi-flip');
      check(failures, !!plan[1] && plan[1].corner, 'second move should take a corner');
      let s = start;
      const lines: string[] = [];
      plan.forEach((m, i) => {
        check(failures, legalMoves(s, 1).includes(m.sq), `illegal demo move ${m.sq}`);
        check(failures, JSON.stringify(flipsFor(s, m.sq, 1)) === JSON.stringify(m.flips), `flips differ at ${m.sq}`);
        s = applyMove(s, m.sq, 1).board;
        const reply = reversiDemoAiMove(s, i);
        check(failures, reply !== null, `AI has no reply after move ${i + 1}`);
        if (i === 0) check(failures, !CORNERS.includes(reply ?? -1), 'AI took a corner');
        if (reply !== null) s = applyMove(s, reply, -1).board;
        lines.push(`you ${m.sq} (flips ${m.flips.length}${m.corner ? ', corner' : ''}); AI ${reply}`);
      });
      return { lines, failures };
    },
  },
];
export default sims;
