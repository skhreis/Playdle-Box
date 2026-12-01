import { Difficulty, getLegalCards, playCard, resolveCompletedTrick } from '../../src/games/hearts/engine';
import { demoAiCard, demoPass, heartsDemoDeal, isLegalDemoCard, planHeartsDemo } from '../../src/games/hearts/demo';
import { check, Sim } from './lib';

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

const sims: Sim[] = [
  {
    name: 'Hearts demo: fixed deal, pass and every planned card legal against the AI',
    run: () => {
      const failures: string[] = [];
      const lines: string[] = [];
      const deal = heartsDemoDeal();
      check(failures, JSON.stringify(deal) === JSON.stringify(heartsDemoDeal()), 'demo deal is not deterministic');
      check(failures, deal.phase === 'passing', 'demo deal does not start with passing');
      for (const d of DIFFICULTIES) {
        const plan = planHeartsDemo(d);
        check(failures, JSON.stringify(plan) === JSON.stringify(planHeartsDemo(d)), `${d}: plan not deterministic`);
        check(failures, plan.pass.length === 3, `${d}: passes ${plan.pass.length} cards`);
        check(failures, plan.pass.every((id) => deal.hands[0].some((c) => c.id === id)), `${d}: passes a card not in hand`);
        check(failures, plan.plays.length === 3, `${d}: ${plan.plays.length} demo cards, expected 3`);
        const lessons = plan.plays.map((p) => p.lesson);
        check(failures, lessons.includes('follow'), `${d}: no follow-suit card`);
        check(failures, lessons.includes('dump'), `${d}: no point card dumped`);
        // Replay the way the screen does.
        let s = demoPass(deal, plan.pass, d);
        let i = 0;
        for (let guard = 0; guard < 120 && i < plan.plays.length; guard++) {
          if (s.phase === 'trick_end') {
            s = resolveCompletedTrick(s);
            continue;
          }
          if (s.phase !== 'playing') {
            failures.push(`${d}: round ended during the demo`);
            break;
          }
          if (s.currentPlayer !== 0) {
            const c = demoAiCard(s, d);
            check(failures, getLegalCards(s, s.currentPlayer).some((x) => x.id === c.id), `${d}: AI card illegal`);
            s = playCard(s, s.currentPlayer, c.id);
            continue;
          }
          const p = plan.plays[i];
          check(failures, JSON.stringify(s) === JSON.stringify(p.before), `${d}: table differs before card ${i + 1}`);
          check(failures, isLegalDemoCard(s, p.cardId), `${d}: illegal demo card ${p.cardId}`);
          s = playCard(s, 0, p.cardId);
          i++;
        }
        check(failures, i === plan.plays.length, `${d}: replay reached only ${i} cards`);
        lines.push(`${d}: pass ${plan.pass.join(' ')}; ${plan.plays.map((p) => `${p.lesson} ${p.cardId}`).join(', ')}`);
      }
      return { lines, failures };
    },
  },
];
export default sims;
