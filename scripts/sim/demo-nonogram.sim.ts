import { clueOf, fixedByClue, lineCells, NONO_DEMO_SIZE, nonoDemoDeal, planNonoDemo } from '../../src/games/nonogram/demo';
import { isSolved, lineClue, sameClue } from '../../src/games/nonogram/engine';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Nonogram demo: fixed picture, every planned line certain and correct',
    run: () => {
      const failures: string[] = [];
      const a = nonoDemoDeal();
      const b = nonoDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo picture is not deterministic');
      check(failures, a.size === NONO_DEMO_SIZE, `size ${a.size}`);
      const plan = planNonoDemo(a);
      check(failures, plan.length === 3, `only ${plan.length} demo moves`);
      check(failures, plan[0]?.reason === 'full', 'first move is not a full line');
      check(failures, plan[plan.length - 1]?.reason === 'done', 'last move does not cross a finished line');
      // 0 untouched, 1 filled, 2 crossed
      const marks = new Array<number>(a.size * a.size).fill(0);
      for (const m of plan) {
        const tag = `${m.line} ${m.index + 1} (${m.reason})`;
        const cells = lineCells(a.size, m.line, m.index);
        const clue = clueOf(a, m.line, m.index);
        check(
          failures,
          [...m.fills, ...m.crosses].every((i) => cells.includes(i) && marks[i] === 0),
          `${tag}: touches a cell twice or off the line`
        );
        check(failures, m.fills.length + m.crosses.length > 0, `${tag}: does nothing`);
        check(failures, m.fills.every((i) => a.solution[i]), `${tag}: fills an empty cell`);
        check(failures, m.crosses.every((i) => !a.solution[i]), `${tag}: crosses a filled cell`);
        if (m.reason === 'full') {
          check(
            failures,
            clue.reduce((s, x) => s + x, 0) + clue.length - 1 === a.size,
            `${tag}: clue ${clue.join(' ')} does not fill the line`
          );
        }
        if (m.reason === 'full' || m.reason === 'overlap') {
          const fixed = fixedByClue(a, m.line, m.index);
          check(failures, !!fixed && m.fills.every((i) => fixed[cells.indexOf(i)] === 1), `${tag}: fill not forced by the clue`);
          check(failures, !!fixed && m.crosses.every((i) => fixed[cells.indexOf(i)] === 0), `${tag}: cross not forced by the clue`);
        }
        if (m.reason === 'done') {
          check(failures, m.fills.length === 0, `${tag}: fills on a finished line`);
          check(failures, sameClue(lineClue(cells.map((i) => marks[i] === 1)), clue), `${tag}: line not finished before crossing`);
        }
        for (const i of m.fills) marks[i] = 1;
        for (const i of m.crosses) marks[i] = 2;
      }
      check(failures, !isSolved(a, marks.map((v) => v === 1)), 'demo completes the picture');
      const show = (c: number[][]) => c.map((x) => x.join(' ') || '0').join(' | ');
      return {
        lines: [
          `rows ${show(a.rowClues)}; cols ${show(a.colClues)}`,
          plan.map((m) => `${m.line} ${m.index + 1} ${m.reason} +${m.fills.length}/x${m.crosses.length}`).join(', '),
        ],
        failures,
      };
    },
  },
];
export default sims;
