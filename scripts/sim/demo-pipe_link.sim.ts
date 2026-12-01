import { isConnected, isSolved, Paths } from '../../src/games/pipe_link/engine';
import { drawPipe, pipeDemoLevel, planPipeDemo, solvePipeLevel } from '../../src/games/pipe_link/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Pipe Link demo: fixed level, solvable, planned pipes link without solving it',
    run: () => {
      const failures: string[] = [];
      const level = pipeDemoLevel();
      check(failures, JSON.stringify(level) === JSON.stringify(pipeDemoLevel()), 'demo level is not deterministic');
      const solution = solvePipeLevel(level);
      check(failures, !!solution && isSolved(level, solution), 'solver found no full solution');
      const plan = planPipeDemo(level);
      check(failures, plan.length === 3, `only ${plan.length} demo pipes`);
      let paths: Paths = level.pairs.map(() => []);
      for (const m of plan) {
        const before = paths;
        paths = drawPipe(level, paths, m.color, m.cells);
        check(failures, JSON.stringify(paths[m.color]) === JSON.stringify(m.cells), `pipe ${m.color} was not drawn as planned`);
        check(failures, isConnected(level, paths[m.color], m.color), `pipe ${m.color} does not link`);
        check(failures, before.every((p, k) => k === m.color || JSON.stringify(p) === JSON.stringify(paths[k])), 'a demo pipe cut another');
      }
      check(failures, !isSolved(level, paths), 'demo should leave the level unsolved');
      return {
        lines: [`${level.pairs.length} colours; demo pipes ${plan.map((m) => `${m.color}:${m.cells.length}`).join(', ')}`],
        failures,
      };
    },
  },
];
export default sims;
