import type { CardData } from '../../src/components/cards';
import { isRedSuit } from '../../src/components/cards';
import {
  canAutoComplete,
  canPlaceOnFoundation,
  canPlaceOnTableau,
  createSolitaireGame,
  drawFromStock,
  findSolitaireHint,
  isSolitaireWon,
  moveFoundationToTableau,
  moveTableauToFoundation,
  moveTableauToTableau,
  moveWasteToFoundation,
  moveWasteToTableau,
  SolitaireHint,
  SolitaireState,
  stepAutoComplete,
} from '../../src/games/solitaire/engine';
import { check, forSeeds, pct, Sim } from './lib';

const DEALS = 300;

function allCards(s: SolitaireState): CardData[] {
  return [...s.stock, ...s.waste, ...s.foundations.flat(), ...s.tableau.flat()];
}

/** Structural invariants that must hold in every reachable state. */
function checkState(s: SolitaireState, where: string, failures: string[]): void {
  const cards = allCards(s);
  const ids = new Set(cards.map((c) => c.id));
  check(failures, cards.length === 52 && ids.size === 52, `${where}: ${cards.length} cards, ${ids.size} unique`);
  check(
    failures,
    s.stock.every((c) => !c.faceUp),
    `${where}: face-up card in stock`,
  );
  check(
    failures,
    s.waste.every((c) => c.faceUp),
    `${where}: face-down card on waste`,
  );
  s.foundations.forEach((pile, f) => {
    pile.forEach((c, i) => {
      if (c.rank !== i + 1 || c.suit !== pile[0].suit || !c.faceUp)
        failures.push(`${where}: foundation ${f} out of order at ${i}`);
    });
  });
  s.tableau.forEach((col, ci) => {
    const firstUp = col.findIndex((c) => c.faceUp);
    if (col.length && firstUp < 0) failures.push(`${where}: column ${ci} has no face-up top`);
    if (firstUp < 0) return;
    for (let i = firstUp; i < col.length; i++) {
      if (!col[i].faceUp) failures.push(`${where}: column ${ci} face-down card above face-up`);
      if (i > firstUp) {
        const a = col[i - 1];
        const b = col[i];
        if (b.rank !== a.rank - 1 || isRedSuit(a.suit) === isRedSuit(b.suit))
          failures.push(`${where}: column ${ci} face-up run broken at ${i}`);
      }
    }
  });
  check(failures, s.score >= 0, `${where}: negative score`);
  check(
    failures,
    isSolitaireWon(s) === (s.foundations.reduce((n, f) => n + f.length, 0) === 52),
    `${where}: win detection mismatch`,
  );
}

function applyHint(s: SolitaireState, h: SolitaireHint): SolitaireState | null {
  if (h.sourceType === 'stock') {
    const n = drawFromStock(s);
    return n === s ? null : n;
  }
  if (h.sourceType === 'waste') {
    return h.targetType === 'foundation'
      ? moveWasteToFoundation(s, h.targetIndex!)
      : moveWasteToTableau(s, h.targetIndex!);
  }
  return h.targetType === 'foundation'
    ? moveTableauToFoundation(s, h.sourceIndex!, h.targetIndex!)
    : moveTableauToTableau(s, h.sourceIndex!, h.cardIndex!, h.targetIndex!);
}

/** Any productive move (what the hint system promises to find). */
function hasProductiveMove(s: SolitaireState): boolean {
  if (s.stock.length || s.waste.length) return true;
  for (let c = 0; c < 7; c++) {
    const col = s.tableau[c];
    if (!col.length) continue;
    for (let f = 0; f < 4; f++) if (canPlaceOnFoundation(col[col.length - 1], s.foundations[f])) return true;
    const up = col.findIndex((x) => x.faceUp);
    if (up > 0) for (let t = 0; t < 7; t++) if (t !== c && canPlaceOnTableau(col[up], s.tableau[t])) return true;
  }
  return false;
}

interface Outcome {
  won: boolean;
  moves: number;
}

/** Greedy player built only from the engine's move functions. */
function playGreedy(start: SolitaireState, seed: number, failures: string[]): Outcome {
  let s = start;
  let idleDraws = 0;
  for (let step = 0; step < 3000; step++) {
    const where = `seed ${seed} draw${s.drawCount} step ${step}`;
    checkState(s, where, failures);
    const hint = findSolitaireHint(s);
    if (hint) check(failures, applyHint(s, hint) !== null, `${where}: hint ${JSON.stringify(hint)} is not playable`);
    else check(failures, !hasProductiveMove(s), `${where}: no hint but a productive move exists`);
    if (isSolitaireWon(s)) return { won: true, moves: s.moves };

    const before = JSON.stringify(s);
    let next: SolitaireState | null = null;
    let progress = true;

    if (canAutoComplete(s)) {
      next = stepAutoComplete(s);
      check(failures, next !== null, `${where}: auto-complete offered but stalled`);
    }
    // Tableau / waste to foundation.
    for (let c = 0; c < 7 && !next; c++) {
      const col = s.tableau[c];
      for (let f = 0; f < 4 && !next && col.length; f++) next = moveTableauToFoundation(s, c, f);
    }
    for (let f = 0; f < 4 && !next; f++) next = moveWasteToFoundation(s, f);
    // Tableau moves that turn a card over, or free a column for a King.
    for (let c = 0; c < 7 && !next; c++) {
      const col = s.tableau[c];
      const up = col.findIndex((x) => x.faceUp);
      if (up < 0 || (up === 0 && col[0].rank === 13)) continue;
      for (let t = 0; t < 7 && !next; t++) next = moveTableauToTableau(s, c, up, t);
    }
    // Waste to tableau (Kings only into an empty column).
    for (let t = 0; t < 7 && !next; t++) next = moveWasteToTableau(s, t);
    if (!next) {
      progress = false;
      const cycle = Math.ceil((s.stock.length + s.waste.length) / s.drawCount) + 1;
      if (idleDraws > cycle + 1 || (s.stock.length === 0 && s.waste.length === 0)) break;
      next = drawFromStock(s);
      if (next === s) break;
    }
    check(failures, JSON.stringify(s) === before, `${where}: move mutated the previous state`);
    check(failures, next.moves === s.moves + 1, `${where}: move counter ${s.moves} -> ${next.moves}`);
    idleDraws = progress ? 0 : idleDraws + 1;
    s = next;
  }
  checkState(s, `seed ${seed} final`, failures);
  check(failures, !isSolitaireWon(s), `seed ${seed}: won but player did not notice`);
  return { won: false, moves: s.moves };
}

function dealCheck(s: SolitaireState, seed: number, failures: string[]): void {
  checkState(s, `seed ${seed} deal`, failures);
  s.tableau.forEach((col, i) => {
    check(failures, col.length === i + 1, `seed ${seed}: column ${i} has ${col.length} cards`);
    col.forEach((c, r) => check(failures, !!c.faceUp === (r === i), `seed ${seed}: column ${i} row ${r} wrong face`));
  });
  check(failures, s.stock.length === 24 && s.waste.length === 0, `seed ${seed}: stock ${s.stock.length}`);
  check(failures, s.moves === 0 && s.score === 0, `seed ${seed}: counters not zero`);
}

function runDraw(drawCount: 1 | 3): Sim {
  return {
    name: `Klondike draw-${drawCount}: deals + greedy play`,
    run: () => {
      const failures: string[] = [];
      let wins = 0;
      let moves = 0;
      let foundationMoves = 0;
      forSeeds(DEALS, failures, (seed) => {
        const g = createSolitaireGame(drawCount);
        dealCheck(g, seed, failures);
        // Moving a foundation card back must cost points and stay legal.
        const r = playGreedy(g, seed, failures);
        if (r.won) {
          wins++;
          moves += r.moves;
        }
      });
      // Foundation -> tableau sanity on a crafted position.
      const s = createSolitaireGame(drawCount);
      s.tableau = [[{ id: 'spades-13', suit: 'spades', rank: 13, faceUp: true }], [], [], [], [], [], []];
      s.foundations = [[], [{ id: 'hearts-12', suit: 'hearts', rank: 12, faceUp: true }], [], []];
      const back = moveFoundationToTableau(s, 1, 0);
      if (back) foundationMoves++;
      check(failures, back !== null && back.tableau[0].length === 2, 'foundation -> tableau Q on K failed');
      return {
        lines: [
          `${DEALS} deals checked (28 tableau / 24 stock, one face-up card per column)`,
          `greedy player wins ${pct(wins, DEALS)} (avg ${wins ? Math.round(moves / wins) : 0} moves per win)`,
          `foundation->tableau crafted check ${foundationMoves ? 'ok' : 'FAILED'}`,
        ],
        failures,
      };
    },
  };
}

const sims: Sim[] = [runDraw(1), runDraw(3)];
export default sims;
