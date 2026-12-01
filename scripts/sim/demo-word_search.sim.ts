import { matchSelection } from '../../src/games/word_search/engine';
import { planWordSearchDemo, wordSearchDemoDeal } from '../../src/games/word_search/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Word Search demo: fixed grid, every planned selection finds its word',
    run: () => {
      const failures: string[] = [];
      const a = wordSearchDemoDeal();
      const b = wordSearchDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo grid is not deterministic');
      const plan = planWordSearchDemo(a);
      check(failures, plan.length === 2, `only ${plan.length} demo words`);
      const found = new Set<string>();
      for (const m of plan) {
        const w = matchSelection(a.grid, m.cells, a.words, found);
        check(failures, w === m.word, `selection for ${m.word} matched ${w}`);
        if (w) found.add(w);
      }
      const lines = [
        `words: ${a.words.map((w) => w.word).join(', ')}`,
        `plan: ${plan.map((m) => `${m.word} (${m.a.r},${m.a.c})->(${m.b.r},${m.b.c})`).join(', ')}`,
        ...a.grid.map((r) => r.join(' ')),
      ];
      return { lines, failures };
    },
  },
];
export default sims;
