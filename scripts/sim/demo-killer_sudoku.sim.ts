import { isSolved } from '../../src/games/killer_sudoku/engine';
import { combinations, killerDemoDeal, peerDigits, planKillerDemo } from '../../src/games/killer_sudoku/demo';
import { check, Sim } from './lib';

const label = (cell: number) => `r${Math.floor(cell / 9) + 1}c${(cell % 9) + 1}`;

const sims: Sim[] = [
  {
    name: 'Killer Sudoku demo: fixed puzzle, every planned entry certain and correct',
    run: () => {
      const failures: string[] = [];
      const a = killerDemoDeal();
      const b = killerDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo puzzle is not deterministic');
      const plan = planKillerDemo(a);
      check(failures, plan.length === 3, `only ${plan.length} demo entries`);
      check(failures, new Set(plan.map((m) => m.reason)).size === plan.length, 'reasons repeat');
      check(failures, plan.every((m) => m.reason !== 'single'), 'a plain-sudoku entry was needed');
      const board = a.givens.slice();
      for (const m of plan) {
        const tag = `${label(m.cell)}=${m.value}`;
        const cage = a.cages[m.cage];
        check(failures, board[m.cell] === 0, `${tag}: cell not empty`);
        check(failures, a.cageOf[m.cell] === m.cage, `${tag}: wrong cage`);
        check(failures, m.value === a.solution[m.cell], `${tag}: not the solution`);
        const peers = peerDigits(board, m.cell);
        check(failures, !peers.has(m.value), `${tag}: digit already a peer`);
        if (m.reason === 'cage1') {
          check(failures, cage.cells.length === 1 && cage.sum === m.value, `${tag}: not a one-cell cage`);
        } else if (m.reason === 'rest') {
          const others = cage.cells.filter((c) => c !== m.cell);
          check(failures, others.every((c) => board[c]), `${tag}: cage has other empty cells`);
          check(failures, others.reduce((s, c) => s + board[c], 0) + m.value === cage.sum, `${tag}: sum does not add up`);
        } else if (m.reason === 'combo') {
          const combos = combinations(cage.cells.length, cage.sum);
          check(failures, combos.length === 1, `${tag}: ${combos.length} combinations`);
          check(failures, JSON.stringify(combos[0]) === JSON.stringify(m.combo), `${tag}: wrong combination`);
          check(failures, cage.cells.every((c) => !board[c]), `${tag}: cage already started`);
          const left = (combos[0] ?? []).filter((d) => !peers.has(d));
          check(failures, left.length === 1 && left[0] === m.value, `${tag}: combination leaves ${left.join(',')}`);
          check(failures, (m.excluded ?? []).every((d) => peers.has(d)), `${tag}: excluded digit not a peer`);
        } else {
          const left = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !peers.has(d));
          check(failures, left.length === 1, `${tag}: ${left.length} candidates`);
        }
        board[m.cell] = m.value;
      }
      check(failures, !isSolved(board, a.solution), 'demo solves the puzzle');
      return {
        lines: [
          `${a.givens.filter(Boolean).length} givens; ` +
            plan.map((m) => `${label(m.cell)}=${m.value} (${m.reason}, cage ${a.cages[m.cage].sum})`).join(', '),
        ],
        failures,
      };
    },
  },
];
export default sims;
