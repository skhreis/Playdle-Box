import { createSpiderGame } from "../../src/games/spider/engine";
import { check, forSeeds, Sim } from "./lib";

const sims: Sim[] = [
  {
    name: "harness smoke test (spider deal)",
    run: () => {
      const failures: string[] = [];
      forSeeds(20, failures, () => {
        const g = createSpiderGame(1);
        const cards =
          g.columns.reduce((n, c) => n + c.length, 0) + g.stock.length;
        check(failures, cards === 104, `spider deal has ${cards} cards`);
      });
      return { lines: ["20 deals checked"], failures };
    },
  },
];
export default sims;
