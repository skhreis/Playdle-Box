import { planSudokuDemo, sudokuCandidates, sudokuDemoDeal, unitCells } from '../../src/games/sudoku/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Sudoku demo: fixed puzzle, every planned entry certain and correct',
    run: () => {
      const failures: string[] = [];
      const a = sudokuDemoDeal();
      const b = sudokuDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo puzzle is not deterministic');
      check(failures, a.difficulty === 'easy', 'demo puzzle is not easy');
      const plan = planSudokuDemo(a);
      check(failures, plan.length === 3, `only ${plan.length} demo entries`);
      check(failures, plan[0]?.reason === 'last', 'first entry is not a last-empty-cell');
      check(failures, plan.some((m) => m.reason === 'single'), 'no single-candidate entry');
      const board = a.puzzle.slice();
      for (const m of plan) {
        const tag = `r${Math.floor(m.cell / 9) + 1}c${(m.cell % 9) + 1}=${m.value}`;
        check(failures, board[m.cell] === 0, `${tag}: cell not empty`);
        check(failures, m.value === a.solution[m.cell], `${tag}: not the solution`);
        if (m.reason === 'last') {
          const cells = unitCells(m.unit ?? 'row', m.cell);
          check(failures, cells.filter((i) => !board[i]).length === 1, `${tag}: ${m.unit} has more than one empty cell`);
          check(failures, !cells.some((i) => board[i] === m.value), `${tag}: digit already in ${m.unit}`);
        } else {
          const c = sudokuCandidates(board, m.cell);
          check(failures, c.length === 1 && c[0] === m.value, `${tag}: candidates are ${c.join(',')}`);
        }
        board[m.cell] = m.value;
      }
      const label = (cell: number) => `r${Math.floor(cell / 9) + 1}c${(cell % 9) + 1}`;
      return {
        lines: [plan.map((m) => `${label(m.cell)}=${m.value} (${m.reason}${m.unit ? ' ' + m.unit : ''})`).join(', ')],
        failures,
      };
    },
  },
];
export default sims;
