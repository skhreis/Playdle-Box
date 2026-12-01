import { isFree } from '../../src/games/mahjong/engine';
import { canMatch, mahjongDemoDeal, planMahjongDemo } from '../../src/games/mahjong/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Mahjong demo: fixed Quick deal (both orientations), blocked tile + 2 legal pairs',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      for (const transposed of [false, true]) {
        const deal = mahjongDemoDeal(transposed);
        check(
          failures,
          JSON.stringify(deal) === JSON.stringify(mahjongDemoDeal(transposed)),
          `demo deal (transposed=${transposed}) is not deterministic`
        );
        const plan = planMahjongDemo(deal);
        const present = deal.tiles.map(() => true);
        check(failures, plan.blocked >= 0, 'no blocked tile to show');
        check(failures, plan.blocked < 0 || !isFree(plan.blocked, present, deal), 'the "blocked" tile is free');
        check(failures, plan.pairs.length === 2, `only ${plan.pairs.length} demo pairs`);
        for (const [a, b] of plan.pairs) {
          check(failures, canMatch(deal, present, a, b), `illegal demo pair ${a},${b}`);
          present[a] = false;
          present[b] = false;
        }
        const desc = plan.pairs
          .map(([a, b]) => `${deal.tiles[a].face}@z${deal.tiles[a].z}+${deal.tiles[b].face}@z${deal.tiles[b].z}`)
          .join(', ');
        lines.push(`transposed=${transposed}: blocked ${plan.blocked} (${deal.tiles[plan.blocked]?.face}), pairs ${desc}`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
