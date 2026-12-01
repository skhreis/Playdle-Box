import { move, Tile } from '../../src/games/merge_tiles/engine';
import {
  biggestInCorner,
  MERGE_DEMO_SIZE,
  mergeDemoDeal,
  mergeDemoSpawn,
  planMergeDemo,
} from '../../src/games/merge_tiles/demo';
import { check, Sim } from './lib';

/** Tiles without their (global counter) ids. */
const shape = (tiles: Tile[]) =>
  JSON.stringify(tiles.map((t) => [t.r, t.c, t.value]).sort((a, b) => a[0] * 10 + a[1] - (b[0] * 10 + b[1])));

const sims: Sim[] = [
  {
    name: 'Merge Tiles demo: fixed start and spawns, slides move, a merge, corner kept',
    run: () => {
      const failures: string[] = [];
      check(failures, shape(mergeDemoDeal()) === shape(mergeDemoDeal()), 'demo deal is not deterministic');
      const plan = planMergeDemo(mergeDemoDeal());
      check(failures, JSON.stringify(plan) === JSON.stringify(planMergeDemo(mergeDemoDeal())), 'plan is not deterministic');
      check(failures, plan.length === 3, `only ${plan.length} demo moves`);
      check(failures, plan.some((m) => m.merges.length > 0), 'no merge in the demo');
      let tiles = mergeDemoDeal();
      const lines = [`start ${shape(tiles)}`];
      plan.forEach((m, i) => {
        const res = move(tiles, MERGE_DEMO_SIZE, m.dir);
        check(failures, res.moved, `demo move ${m.dir} does not move`);
        check(failures, JSON.stringify(res.merges) === JSON.stringify(m.merges), `merges differ on ${m.dir}`);
        const spawn = mergeDemoSpawn(res.tiles, i);
        const again = mergeDemoSpawn(res.tiles, i);
        check(failures, !!spawn && !!again && spawn.r === again.r && spawn.c === again.c && spawn.value === again.value, 'spawn not deterministic');
        tiles = spawn ? [...res.tiles, spawn] : res.tiles;
        lines.push(`${m.dir} merges [${m.merges}] -> ${shape(tiles)}`);
      });
      check(failures, biggestInCorner(tiles), 'biggest tile is not in the corner at the end');
      return { lines, failures };
    },
  },
];
export default sims;
