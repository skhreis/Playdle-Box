import { pathFor, planWordWheelDemo, wordWheelDemoDeal } from '../../src/games/word_wheel/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Word Wheel demo: fixed wheel, every planned word is a spellable target',
    run: () => {
      const failures: string[] = [];
      const a = wordWheelDemoDeal();
      const b = wordWheelDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo wheel is not deterministic');
      const plan = planWordWheelDemo(a);
      check(failures, plan.length === 2, `only ${plan.length} demo words`);
      const found = new Set<string>();
      for (const m of plan) {
        check(failures, a.targets.includes(m.word), `${m.word} is not a target`);
        check(failures, !found.has(m.word), `${m.word} planned twice`);
        check(failures, new Set(m.path).size === m.path.length, `${m.word} reuses a wheel letter`);
        check(failures, m.path.map((i) => a.letters[i]).join('') === m.word, `${m.word} path spells something else`);
        check(failures, JSON.stringify(pathFor(a.letters, m.word)) === JSON.stringify(m.path), 'path not reproducible');
        found.add(m.word);
      }
      check(failures, found.size < a.targets.length, 'demo would finish the round');
      return {
        lines: [
          `base ${a.base}, wheel ${a.letters.join('')}, ${a.targets.length} targets`,
          `plan: ${plan.map((m) => m.word).join(', ')}`,
        ],
        failures,
      };
    },
  },
];
export default sims;
