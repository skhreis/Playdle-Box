import { CardData, isRedSuit, Rank, Suit } from '../../components/PlayingCard';

export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export interface SolitaireState {
  stock: CardData[];
  waste: CardData[];
  foundations: CardData[][]; // 4 piles
  tableau: CardData[][]; // 7 columns
  moves: number;
  score: number;
  drawCount: 1 | 3;
}

export interface SolitaireHint {
  sourceType: 'waste' | 'tableau' | 'stock';
  sourceIndex?: number; // tableau col index
  cardIndex?: number; // index inside tableau col
  targetType: 'foundation' | 'tableau' | 'stock';
  targetIndex?: number;
}

function createShuffledDeck(): CardData[] {
  const deck: CardData[] = [];
  for (const suit of SUITS) {
    for (let r = 1; r <= 13; r++) {
      deck.push({
        id: `${suit}-${r}`,
        suit,
        rank: r as Rank,
        faceUp: false,
      });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function createSolitaireGame(drawCount: 1 | 3 = 1): SolitaireState {
  const deck = createShuffledDeck();
  const tableau: CardData[][] = [[], [], [], [], [], [], []];
  let cursor = 0;

  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = { ...deck[cursor++], faceUp: row === col };
      tableau[col].push(card);
    }
  }

  const stock = deck.slice(cursor).map((c) => ({ ...c, faceUp: false }));

  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    moves: 0,
    score: 0,
    drawCount,
  };
}

export function cloneState(state: SolitaireState): SolitaireState {
  return {
    stock: state.stock.map((c) => ({ ...c })),
    waste: state.waste.map((c) => ({ ...c })),
    foundations: state.foundations.map((f) => f.map((c) => ({ ...c }))),
    tableau: state.tableau.map((col) => col.map((c) => ({ ...c }))),
    moves: state.moves,
    score: state.score,
    drawCount: state.drawCount,
  };
}

export function canPlaceOnFoundation(card: CardData, pile: CardData[]): boolean {
  if (pile.length === 0) {
    return card.rank === 1;
  }
  const top = pile[pile.length - 1];
  return top.suit === card.suit && card.rank === top.rank + 1;
}

export function canPlaceOnTableau(card: CardData, col: CardData[]): boolean {
  if (col.length === 0) {
    return card.rank === 13;
  }
  const top = col[col.length - 1];
  if (!top.faceUp) return false;
  return isRedSuit(card.suit) !== isRedSuit(top.suit) && card.rank === top.rank - 1;
}

export function drawFromStock(state: SolitaireState): SolitaireState {
  const next = cloneState(state);
  if (next.stock.length === 0) {
    if (next.waste.length === 0) return state;
    // Recycle waste back to stock
    next.stock = next.waste.reverse().map((c) => ({ ...c, faceUp: false }));
    next.waste = [];
    next.moves += 1;
    next.score = Math.max(0, next.score - 15);
    return next;
  }

  const count = Math.min(next.drawCount, next.stock.length);
  for (let i = 0; i < count; i++) {
    const card = next.stock.pop()!;
    card.faceUp = true;
    next.waste.push(card);
  }
  next.moves += 1;
  return next;
}

export function moveWasteToFoundation(
  state: SolitaireState,
  foundationIndex: number
): SolitaireState | null {
  if (state.waste.length === 0) return null;
  const card = state.waste[state.waste.length - 1];
  if (!canPlaceOnFoundation(card, state.foundations[foundationIndex])) return null;

  const next = cloneState(state);
  const moved = next.waste.pop()!;
  next.foundations[foundationIndex].push(moved);
  next.moves += 1;
  next.score += 10;
  return next;
}

export function moveWasteToTableau(
  state: SolitaireState,
  colIndex: number
): SolitaireState | null {
  if (state.waste.length === 0) return null;
  const card = state.waste[state.waste.length - 1];
  if (!canPlaceOnTableau(card, state.tableau[colIndex])) return null;

  const next = cloneState(state);
  const moved = next.waste.pop()!;
  next.tableau[colIndex].push(moved);
  next.moves += 1;
  next.score += 5;
  return next;
}

export function moveTableauToFoundation(
  state: SolitaireState,
  colIndex: number,
  foundationIndex: number
): SolitaireState | null {
  const col = state.tableau[colIndex];
  if (col.length === 0) return null;
  const card = col[col.length - 1];
  if (!card.faceUp || !canPlaceOnFoundation(card, state.foundations[foundationIndex])) return null;

  const next = cloneState(state);
  const moved = next.tableau[colIndex].pop()!;
  next.foundations[foundationIndex].push(moved);
  const remaining = next.tableau[colIndex];
  if (remaining.length > 0 && !remaining[remaining.length - 1].faceUp) {
    remaining[remaining.length - 1].faceUp = true;
    next.score += 5;
  }
  next.moves += 1;
  next.score += 10;
  return next;
}

export function moveTableauToTableau(
  state: SolitaireState,
  fromCol: number,
  cardIndex: number,
  toCol: number
): SolitaireState | null {
  if (fromCol === toCol) return null;
  const col = state.tableau[fromCol];
  if (cardIndex < 0 || cardIndex >= col.length) return null;
  const leadCard = col[cardIndex];
  if (!leadCard.faceUp) return null;
  if (!canPlaceOnTableau(leadCard, state.tableau[toCol])) return null;

  const next = cloneState(state);
  const stack = next.tableau[fromCol].splice(cardIndex);
  next.tableau[toCol].push(...stack);

  const remaining = next.tableau[fromCol];
  if (remaining.length > 0 && !remaining[remaining.length - 1].faceUp) {
    remaining[remaining.length - 1].faceUp = true;
    next.score += 5;
  }
  next.moves += 1;
  return next;
}

export function moveFoundationToTableau(
  state: SolitaireState,
  foundationIndex: number,
  toCol: number
): SolitaireState | null {
  const pile = state.foundations[foundationIndex];
  if (pile.length === 0) return null;
  const card = pile[pile.length - 1];
  if (!canPlaceOnTableau(card, state.tableau[toCol])) return null;

  const next = cloneState(state);
  const moved = next.foundations[foundationIndex].pop()!;
  next.tableau[toCol].push(moved);
  next.moves += 1;
  next.score = Math.max(0, next.score - 10);
  return next;
}

export function tryAutoMoveWaste(state: SolitaireState): SolitaireState | null {
  if (state.waste.length === 0) return null;
  for (let f = 0; f < 4; f++) {
    const res = moveWasteToFoundation(state, f);
    if (res) return res;
  }
  for (let c = 0; c < 7; c++) {
    const res = moveWasteToTableau(state, c);
    if (res) return res;
  }
  return null;
}

export function tryAutoMoveTableau(
  state: SolitaireState,
  colIndex: number,
  cardIndex: number
): SolitaireState | null {
  const col = state.tableau[colIndex];
  if (cardIndex === col.length - 1) {
    for (let f = 0; f < 4; f++) {
      const res = moveTableauToFoundation(state, colIndex, f);
      if (res) return res;
    }
  }
  for (let c = 0; c < 7; c++) {
    if (c === colIndex) continue;
    const res = moveTableauToTableau(state, colIndex, cardIndex, c);
    if (res) return res;
  }
  return null;
}

export function isSolitaireWon(state: SolitaireState): boolean {
  return state.foundations.every((f) => f.length === 13);
}

export function canAutoComplete(state: SolitaireState): boolean {
  if (isSolitaireWon(state)) return false;
  if (state.stock.length > 0 || state.waste.length > 0) return false;
  return state.tableau.every((col) => col.every((c) => c.faceUp));
}

export function stepAutoComplete(state: SolitaireState): SolitaireState | null {
  for (let c = 0; c < 7; c++) {
    for (let f = 0; f < 4; f++) {
      const res = moveTableauToFoundation(state, c, f);
      if (res) return res;
    }
  }
  return null;
}

export function findSolitaireHint(state: SolitaireState): SolitaireHint | null {
  // 1. Tableau -> Foundation
  for (let c = 0; c < 7; c++) {
    const col = state.tableau[c];
    if (col.length === 0) continue;
    const top = col[col.length - 1];
    for (let f = 0; f < 4; f++) {
      if (canPlaceOnFoundation(top, state.foundations[f])) {
        return {
          sourceType: 'tableau',
          sourceIndex: c,
          cardIndex: col.length - 1,
          targetType: 'foundation',
          targetIndex: f,
        };
      }
    }
  }

  // 2. Waste -> Foundation
  if (state.waste.length > 0) {
    const top = state.waste[state.waste.length - 1];
    for (let f = 0; f < 4; f++) {
      if (canPlaceOnFoundation(top, state.foundations[f])) {
        return {
          sourceType: 'waste',
          targetType: 'foundation',
          targetIndex: f,
        };
      }
    }
  }

  // 3. Tableau -> Tableau that reveals a hidden card or moves a non-base King
  for (let c = 0; c < 7; c++) {
    const col = state.tableau[c];
    const firstFaceUp = col.findIndex((card) => card.faceUp);
    if (firstFaceUp === -1) continue;
    const lead = col[firstFaceUp];
    // Avoid moving a King from index 0 to another empty column endlessly
    for (let target = 0; target < 7; target++) {
      if (target === c) continue;
      if (firstFaceUp === 0 && lead.rank === 13 && state.tableau[target].length === 0) {
        continue;
      }
      if (canPlaceOnTableau(lead, state.tableau[target])) {
        return {
          sourceType: 'tableau',
          sourceIndex: c,
          cardIndex: firstFaceUp,
          targetType: 'tableau',
          targetIndex: target,
        };
      }
    }
  }

  // 4. Waste -> Tableau
  if (state.waste.length > 0) {
    const top = state.waste[state.waste.length - 1];
    for (let target = 0; target < 7; target++) {
      if (canPlaceOnTableau(top, state.tableau[target])) {
        return {
          sourceType: 'waste',
          targetType: 'tableau',
          targetIndex: target,
        };
      }
    }
  }

  // 5. Draw from stock
  if (state.stock.length > 0 || state.waste.length > 0) {
    return { sourceType: 'stock', targetType: 'stock' };
  }

  return null;
}
