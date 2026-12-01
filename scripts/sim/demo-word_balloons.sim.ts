import { isSolved, wrongCount } from '../../src/games/word_balloons/engine';
import { planWordBalloonsDemo, wordBalloonsDemoDeal } from '../../src/games/word_balloons/demo';
import { check, Sim } from './lib';

const sims: Sim[] = [
  {
    name: 'Word Balloons demo: fixed word, one right, one wrong, one right guess',
    run: () => {
      const failures: string[] = [];
      const a = wordBalloonsDemoDeal();
      const b = wordBalloonsDemoDeal();
      check(failures, JSON.stringify(a) === JSON.stringify(b), 'demo word is not deterministic');
      const plan = planWordBalloonsDemo(a);
      check(failures, plan.length === 3, `only ${plan.length} demo guesses`);
      check(failures, plan.map((g) => g.hit).join() === 'true,false,true', 'guesses are not right, wrong, right');
      const guessed = new Set<string>();
      for (const g of plan) {
        check(failures, !guessed.has(g.letter), `${g.letter} guessed twice`);
        check(failures, a.word.includes(g.letter) === g.hit, `${g.letter} hit flag wrong`);
        guessed.add(g.letter);
      }
      check(failures, !isSolved(a.word, guessed), 'demo solves the word');
      check(failures, wrongCount(a.word, guessed) === 1, 'demo should pop exactly one balloon');
      return { lines: [`word ${a.word} (${a.themeEn}), guesses ${plan.map((g) => g.letter).join(', ')}`], failures };
    },
  },
];
export default sims;
