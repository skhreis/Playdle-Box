import { cageOptions, lineDigits, MATH_DEMO_SIZE, mathDemoDeal, planMathDemo } from '../../src/games/math_cages/demo';
import { countSolutions } from '../../src/games/math_cages/engine';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Math Cages demo: fixed puzzle, every planned entry certain and correct',
    run: () => {
      const failures: string[] = [];
      const a = mathDemoDeal();
      const b = mathDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo puzzle is not deterministic');
      check(failures, a.size === MATH_DEMO_SIZE, `size ${a.size}`);
      check(failures, countSolutions(a.size, a.cages, a.cageOf).count === 1, 'demo puzzle not unique');
      const plan = planMathDemo(a);
      check(failures, plan.length === 3, `only ${plan.length} demo entries`);
      check(failures, new Set(plan.map((m) => m.reason)).size === plan.length, 'reasons repeat');
      const n = a.size;
      const label = (cell: number) => `r${Math.floor(cell / n) + 1}c${(cell % n) + 1}`;
      const board = new Array<number>(n * n).fill(0);
      for (const m of plan) {
        const tag = `${label(m.cell)}=${m.value}`;
        const cage = a.cages[m.cage];
        check(failures, board[m.cell] === 0, `${tag}: cell not empty`);
        check(failures, a.cageOf[m.cell] === m.cage, `${tag}: wrong cage`);
        check(failures, m.value === a.solution[m.cell], `${tag}: not the solution`);
        const opts = cageOptions(a, board, m.cell);
        const used = lineDigits(a, board, m.cell);
        check(failures, JSON.stringify(opts) === JSON.stringify(m.options), `${tag}: options differ`);
        check(failures, opts.includes(m.value), `${tag}: cage does not allow it`);
        check(failures, !used.has(m.value), `${tag}: digit already in row/column`);
        if (m.reason === 'given') {
          check(failures, cage.op === '=' && cage.target === m.value, `${tag}: not a one-cell cage`);
        } else if (m.reason === 'cage') {
          check(failures, opts.length === 1 && opts[0] === m.value, `${tag}: cage allows ${opts.join(',')}`);
        } else if (m.reason === 'mixed') {
          const left = opts.filter((d) => !used.has(d));
          check(failures, opts.length > 1 && left.length === 1 && left[0] === m.value, `${tag}: leaves ${left.join(',')}`);
        } else {
          const r = Math.floor(m.cell / n);
          const c = m.cell % n;
          const cells =
            m.line === 'row'
              ? Array.from({ length: n }, (_, x) => r * n + x)
              : Array.from({ length: n }, (_, y) => y * n + c);
          check(failures, cells.filter((i) => !board[i]).length === 1, `${tag}: line has other empty cells`);
        }
        board[m.cell] = m.value;
      }
      return {
        lines: [
          plan
            .map((m) => {
              const cg = a.cages[m.cage];
              return `${label(m.cell)}=${m.value} (${m.reason}, ${cg.target}${cg.op} [${m.options.join(',')}])`;
            })
            .join(', '),
        ],
        failures,
      };
    },
  },
];
export default sims;
