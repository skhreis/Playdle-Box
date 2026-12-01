import { crosswordDemoDeal, planCrosswordDemo, wordCells } from '../../src/games/crossword/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Crossword demo: fixed mini grid, across answer then a crossing down answer',
    run: () => {
      const failures: string[] = [];
      const a = crosswordDemoDeal();
      const b = crosswordDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo grid is not deterministic');
      const plan = planCrosswordDemo(a);
      check(failures, plan.length === 2, `only ${plan.length} demo words`);
      const entries: Record<string, string> = {};
      for (const m of plan) {
        for (const c of m.cells) {
          check(failures, a.grid[c.r][c.c] === c.letter, `${c.letter} at ${c.r},${c.c} does not match the solution`);
          check(failures, !entries[`${c.r},${c.c}`], `${c.r},${c.c} typed twice`);
          entries[`${c.r},${c.c}`] = c.letter;
        }
        const solved = wordCells(m.word).every((c, i) => entries[`${c.r},${c.c}`] === m.word.word[i]);
        check(failures, solved, `${m.word.word} not solved after typing`);
      }
      if (plan.length === 2) {
        check(failures, plan[1].cells.length < plan[1].word.word.length, 'second word does not cross the first');
      }
      const white = a.grid.flat().filter((x) => x !== null).length;
      check(failures, Object.keys(entries).length < white, 'demo would finish the puzzle');
      return {
        lines: [
          `${a.words.length} words; plan: ${plan
            .map((m) => `${m.word.number} ${m.word.direction} ${m.word.word} (${m.word.clue})`)
            .join(' | ')}`,
          ...a.grid.map((r) => r.map((x) => x ?? '#').join(' ')),
        ],
        failures,
      };
    },
  },
];
export default sims;
