import { revealCell, toggleFlag } from '../../src/games/minesweeper/engine';
import { MINES_DEMO_FIRST, minesDemoBoard, planMinesDemo } from '../../src/games/minesweeper/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Minesweeper demo: fixed field, safe opening, certain flag, safe follow-up',
    run: () => {
      const failures: string[] = [];
      const start = minesDemoBoard();
      check(failures, JSON.stringify(start) === JSON.stringify(minesDemoBoard()), 'demo field is not deterministic');
      check(failures, start.placed && start.revealed.every((r) => !r), 'demo field should be placed and unopened');
      const plan = planMinesDemo(start);
      check(failures, plan.map((m) => m.kind).join(',') === 'open,flag,safe', `plan kinds ${plan.map((m) => m.kind).join(',')}`);
      let b = start;
      const lines: string[] = [];
      for (const m of plan) {
        if (m.kind === 'open') {
          check(failures, m.idx === MINES_DEMO_FIRST, 'first tap moved');
          const out = revealCell(b, m.idx);
          check(failures, !out.hitMine, 'first tap hit a mine');
          check(failures, out.opened >= 12, `first tap opened only ${out.opened} cells`);
          lines.push(`open ${m.idx}: ${out.opened} cells`);
          b = out.board;
        } else if (m.kind === 'flag') {
          check(failures, b.mines[m.idx], `flagged cell ${m.idx} is not a mine`);
          check(failures, !b.revealed[m.idx] && !b.flagged[m.idx], 'flag target not hidden');
          check(failures, b.revealed[m.clue] && b.adj[m.clue] === 1, 'flag clue is not a revealed 1 (the caption says so)');
          lines.push(`flag ${m.idx} (clue ${m.clue} = ${b.adj[m.clue]})`);
          b = toggleFlag(b, m.idx);
        } else {
          check(failures, !b.mines[m.idx], `"safe" cell ${m.idx} is a mine`);
          check(failures, b.adj[m.clue] === 1 && b.flagged.some((f, j) => f && Math.abs((j % 9) - (m.clue % 9)) <= 1 && Math.abs(Math.floor(j / 9) - Math.floor(m.clue / 9)) <= 1), 'safe clue is not a 1 next to the flag');
          const out = revealCell(b, m.idx);
          check(failures, out.opened > 0 && !out.hitMine, 'safe tap opened nothing');
          lines.push(`safe ${m.idx} (clue ${m.clue} = ${b.adj[m.clue]}): ${out.opened} cells`);
          b = out.board;
        }
      }
      return { lines, failures };
    },
  },
];
export default sims;
