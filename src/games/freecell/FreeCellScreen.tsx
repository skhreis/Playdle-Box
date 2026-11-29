import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { ArcadeResult, ArcadeShell, HudChip, useGameTimer } from '../../components/ArcadeShell';
import { formatTime } from '../../components/GameHeader';
import { CardData, SUIT_SYMBOLS } from '../../components/PlayingCard';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { CardSlot, CardSprite, cardMetrics, columnOffsets, runShake } from '../spider/CardSprite';
import {
  applyMove,
  canMove,
  CELL_COUNT,
  COLUMN_COUNT,
  createFreeCellGame,
  foundationCount,
  FreeCellState,
  freeCellScore,
  hasLegalMove,
  isAltRun,
  isWon,
  maxMovable,
  Source,
  SUIT_ORDER,
  Target,
} from './engine';

type Location =
  | { kind: 'tableau'; col: number; index: number }
  | { kind: 'cell'; idx: number }
  | { kind: 'foundation'; f: number };

function freeCellLayout(width: number, height: number) {
  const gap = Math.max(3, Math.floor(width * 0.01));
  const byW = (width - gap * (COLUMN_COUNT - 1)) / COLUMN_COUNT;
  const byH = (height - gap * 3) / (1.4 * 3.8);
  const m = cardMetrics(Math.min(byW, byH));
  const boardW = m.width * COLUMN_COUNT + gap * (COLUMN_COUNT - 1);
  const left = Math.max(0, Math.floor((width - boardW) / 2));
  const tableauY = m.height + gap * 3;
  return {
    m,
    tableauY,
    tableauH: Math.max(m.height, height - tableauY),
    colX: (i: number) => left + i * (m.width + gap),
  };
}

function locate(state: FreeCellState, id: string): Location | null {
  for (let c = 0; c < state.columns.length; c++) {
    const i = state.columns[c].findIndex((card) => card.id === id);
    if (i >= 0) return { kind: 'tableau', col: c, index: i };
  }
  const idx = state.cells.findIndex((card) => card?.id === id);
  if (idx >= 0) return { kind: 'cell', idx };
  const f = state.foundations.findIndex((pile) => pile.some((card) => card.id === id));
  if (f >= 0) return { kind: 'foundation', f };
  return null;
}

function selectedCards(state: FreeCellState, sel: Source | null): CardData[] {
  if (!sel) return [];
  if (sel.kind === 'cell') {
    const c = state.cells[sel.idx];
    return c ? [c] : [];
  }
  return state.columns[sel.col].slice(sel.index);
}

interface BoardProps {
  game: FreeCellState;
  width: number;
  height: number;
  skin: ArcadeSkin;
  selection: Source | null;
  lastMoved: string[];
  shakeIds: string[];
  shake: Animated.Value;
  completeLabel: string;
  celebrate: (label: string) => void;
  onCardPress: (id: string) => void;
  onColumnPress: (col: number) => void;
  onCellPress: (idx: number) => void;
  onFoundationPress: () => void;
}

const FreeCellBoard = React.memo(function FreeCellBoard({
  game,
  width,
  height,
  skin,
  selection,
  lastMoved,
  shakeIds,
  shake,
  completeLabel,
  celebrate,
  onCardPress,
  onColumnPress,
  onCellPress,
  onFoundationPress,
}: BoardProps) {
  const lay = useMemo(() => freeCellLayout(width, height), [width, height]);
  const { m } = lay;

  const fullPiles = game.foundations.filter((f) => f.length === 13).length;
  const prevFull = useRef(fullPiles);
  useEffect(() => {
    if (fullPiles > prevFull.current) celebrate(completeLabel);
    prevFull.current = fullPiles;
  }, [fullPiles, celebrate, completeLabel]);

  const sprites = useMemo(() => {
    const moved = new Set(lastMoved);
    const selIds = new Set(selectedCards(game, selection).map((c) => c.id));
    const out: { card: CardData; x: number; y: number; z: number; delay: number }[] = [];
    game.columns.forEach((col, c) => {
      const ys = columnOffsets(col, m, lay.tableauH);
      col.forEach((card, i) =>
        out.push({ card, x: lay.colX(c), y: lay.tableauY + ys[i], z: i + 1, delay: c * 35 + i * 30 })
      );
    });
    game.cells.forEach((card, idx) => {
      if (card) out.push({ card, x: lay.colX(idx), y: 0, z: 1, delay: 0 });
    });
    game.foundations.forEach((pile, f) =>
      pile.forEach((card, i) => out.push({ card, x: lay.colX(CELL_COUNT + f), y: 0, z: i + 1, delay: 0 }))
    );
    return out
      .map((s) => ({ ...s, z: s.z + (moved.has(s.card.id) ? 500 : 0), selected: selIds.has(s.card.id) }))
      .sort((a, b) => a.z - b.z);
  }, [game, lay, m, lastMoved, selection]);

  const shaking = useMemo(() => new Set(shakeIds), [shakeIds]);
  const originX = Math.round(width / 2 - m.width / 2);

  return (
    <View style={{ width, height }}>
      {Array.from({ length: CELL_COUNT }, (_, idx) => (
        <CardSlot
          key={`cell${idx}`}
          x={lay.colX(idx)}
          y={0}
          width={m.width}
          height={m.height}
          skin={skin}
          highlight={!!selection && game.cells[idx] === null}
          onPress={() => onCellPress(idx)}
        />
      ))}
      {SUIT_ORDER.map((suit, f) => (
        <CardSlot
          key={`f${suit}`}
          x={lay.colX(CELL_COUNT + f)}
          y={0}
          width={m.width}
          height={m.height}
          skin={skin}
          label={SUIT_SYMBOLS[suit]}
          onPress={onFoundationPress}
        />
      ))}

      {game.columns.map((col, c) => (
        <Pressable
          key={`col${c}`}
          onPress={() => onColumnPress(c)}
          style={[
            styles.abs,
            { left: lay.colX(c), top: lay.tableauY, width: m.width, height: lay.tableauH },
          ]}
        >
          {col.length === 0 && (
            <View
              style={[
                styles.emptyCol,
                {
                  width: m.width,
                  height: m.height,
                  borderRadius: Math.max(6, Math.round(m.width * 0.14)),
                  borderColor: selection ? skin.accent : skin.border,
                  backgroundColor: skin.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.45)',
                },
              ]}
            />
          )}
        </Pressable>
      ))}

      {sprites.map((s) => (
        <CardSprite
          key={s.card.id}
          card={s.card}
          x={s.x}
          y={s.y}
          z={s.z + 10}
          width={m.width}
          height={m.height}
          originX={originX}
          originY={lay.tableauY}
          delay={s.delay}
          selected={s.selected}
          compact={m.compact}
          shake={shaking.has(s.card.id) ? shake : undefined}
          skin={skin}
          onPress={onCardPress}
        />
      ))}
    </View>
  );
});

export default function FreeCellScreen() {
  const skin = useArcadeSkin('freecell');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const seconds = useGameTimer(result === null, roundKey);
  const secondsRef = useRef(0);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);

  const [game, setGame] = useState<FreeCellState>(() => createFreeCellGame());
  const [selection, setSelection] = useState<Source | null>(null);
  const [lastMoved, setLastMoved] = useState<string[]>([]);
  const [shakeIds, setShakeIds] = useState<string[]>([]);
  const [shake] = useState(() => new Animated.Value(0));

  const newGame = useCallback(() => {
    setGame(createFreeCellGame());
    setSelection(null);
    setLastMoved([]);
    setShakeIds([]);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  const shakeCards = useCallback(
    (ids: string[]) => {
      setShakeIds(ids);
      runShake(shake);
      triggerHaptic('error');
    },
    [shake, triggerHaptic]
  );

  const tryMove = useCallback(
    (src: Source, target: Target) => {
      const ids = selectedCards(game, src).map((c) => c.id);
      setSelection(null);
      if (!canMove(game, src, target)) {
        shakeCards(ids);
        return;
      }
      const next = applyMove(game, src, target);
      triggerHaptic('light');
      setGame(next);
      setLastMoved(ids);
      if (isWon(next)) {
        const score = freeCellScore(next);
        setResult({
          outcome: 'win',
          timeSec: secondsRef.current,
          score,
          stats: [
            { label: L('Time', 'الوقت'), value: formatTime(secondsRef.current) },
            { label: L('Moves', 'الحركات'), value: String(next.moves) },
            { label: L('Score', 'النقاط'), value: String(score) },
          ],
        });
      } else if (!hasLegalMove(next)) {
        setResult({
          outcome: 'loss',
          title: L('No moves left', 'لا توجد حركات متبقية'),
          timeSec: secondsRef.current,
          stats: [
            { label: L('Home', 'المؤسسة'), value: `${foundationCount(next)}/52` },
            { label: L('Moves', 'الحركات'), value: String(next.moves) },
          ],
        });
      }
    },
    [L, game, shakeCards, triggerHaptic]
  );

  const onCardPress = useCallback(
    (id: string) => {
      if (result) return;
      const loc = locate(game, id);
      if (!loc) return;
      if (!selection) {
        if (loc.kind === 'cell') {
          setSelection(loc);
          triggerHaptic('light');
        } else if (loc.kind === 'tableau' && isAltRun(game.columns[loc.col].slice(loc.index))) {
          setSelection(loc);
          triggerHaptic('light');
        } else {
          shakeCards([id]);
        }
        return;
      }
      if (loc.kind === 'cell' && selection.kind === 'cell' && loc.idx === selection.idx) {
        setSelection(null);
        return;
      }
      if (loc.kind === 'tableau' && selection.kind === 'tableau' && loc.col === selection.col) {
        if (loc.index !== selection.index && isAltRun(game.columns[loc.col].slice(loc.index))) {
          setSelection(loc);
          triggerHaptic('light');
        } else {
          setSelection(null);
        }
        return;
      }
      const target: Target =
        loc.kind === 'tableau'
          ? { kind: 'tableau', col: loc.col }
          : loc.kind === 'cell'
            ? { kind: 'cell', idx: loc.idx }
            : { kind: 'foundation' };
      tryMove(selection, target);
    },
    [game, result, selection, shakeCards, triggerHaptic, tryMove]
  );

  const onColumnPress = useCallback(
    (c: number) => {
      if (result || !selection) return;
      if (selection.kind === 'tableau' && selection.col === c) setSelection(null);
      else tryMove(selection, { kind: 'tableau', col: c });
    },
    [result, selection, tryMove]
  );

  const onCellPress = useCallback(
    (idx: number) => {
      if (result || !selection) return;
      tryMove(selection, { kind: 'cell', idx });
    },
    [result, selection, tryMove]
  );

  const onFoundationPress = useCallback(() => {
    if (result || !selection) return;
    tryMove(selection, { kind: 'foundation' });
  }, [result, selection, tryMove]);

  return (
    <ArcadeShell
      game="freecell"
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="footsteps-outline" label={L('Moves', 'الحركات')} value={game.moves} />
          <HudChip skin={skin} icon="home-outline" value={`${foundationCount(game)}/52`} />
          <HudChip
            skin={skin}
            icon="git-merge-outline"
            label={L('Max run', 'أقصى نقل')}
            value={maxMovable(game, false)}
          />
        </>
      }
    >
      {({ width, height, celebrate }) => (
        <FreeCellBoard
          key={roundKey}
          game={game}
          width={width}
          height={height}
          skin={skin}
          selection={selection}
          lastMoved={lastMoved}
          shakeIds={shakeIds}
          shake={shake}
          completeLabel={L('Suit home!', 'اكتمل النوع!')}
          celebrate={celebrate}
          onCardPress={onCardPress}
          onColumnPress={onColumnPress}
          onCellPress={onCellPress}
          onFoundationPress={onFoundationPress}
        />
      )}
    </ArcadeShell>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  emptyCol: { borderWidth: 1.5, borderStyle: 'dashed' },
});
