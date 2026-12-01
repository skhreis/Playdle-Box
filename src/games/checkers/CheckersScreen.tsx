import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  ArcadeButton,
  ArcadeResult,
  ArcadeShell,
  HudChip,
  useGameTimer,
} from '../../components/ArcadeShell';
import { formatTime } from '../../components/GameHeader';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useGameSetting } from '../../hooks/useGameSetting';
import { useLocalText } from '../../hooks/useLocalText';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import type { Rect, ViewHandle } from '../../components/CardDrag';
import { checkersDemoAiMove, checkersDemoBoard, planCheckersDemo, sameMove } from './demo';
import {
  AI_DEPTH,
  Board,
  DRAW_PLIES,
  Difficulty,
  Move,
  Side,
  applyMove,
  chooseAiMove,
  colOf,
  countPieces,
  initialBoard,
  isDark,
  legalMoves,
  rowOf,
} from './engine';

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

interface PieceState {
  id: number;
  side: Side;
  king: boolean;
  sq: number;
  alive: boolean;
  route: number[];
  routeKey: number;
}

interface GameState {
  board: Board;
  pieces: PieceState[];
  /** Plies since the last capture. */
  quiet: number;
  yourMoves: number;
  youCaptured: number;
  aiCaptured: number;
  lastFrom: number | null;
  lastTo: number | null;
  lastSide: Side;
  animMs: number;
}

type Turn = 'player' | 'ai' | 'anim' | 'over';

const STEP_MS = 170;

function newGameState(board: Board = initialBoard()): GameState {
  const pieces: PieceState[] = [];
  board.forEach((v, sq) => {
    if (v !== 0) {
      pieces.push({
        id: sq,
        side: v > 0 ? 1 : -1,
        king: false,
        sq,
        alive: true,
        route: [],
        routeKey: 0,
      });
    }
  });
  return {
    board,
    pieces,
    quiet: 0,
    yourMoves: 0,
    youCaptured: 0,
    aiCaptured: 0,
    lastFrom: null,
    lastTo: null,
    lastSide: -1,
    animMs: 0,
  };
}

function withMove(g: GameState, move: Move, side: Side): GameState {
  const board = applyMove(g.board, move);
  const to = move.path[move.path.length - 1];
  const captured = new Set(move.captures);
  const pieces = g.pieces.map((p) => {
    if (!p.alive) return p;
    if (p.sq === move.from) {
      return {
        ...p,
        sq: to,
        king: Math.abs(board[to]) === 2,
        route: move.path,
        routeKey: p.routeKey + 1,
      };
    }
    if (captured.has(p.sq)) return { ...p, alive: false };
    return p;
  });
  return {
    board,
    pieces,
    quiet: move.captures.length ? 0 : g.quiet + 1,
    yourMoves: g.yourMoves + (side === 1 ? 1 : 0),
    youCaptured: g.youCaptured + (side === 1 ? move.captures.length : 0),
    aiCaptured: g.aiCaptured + (side === -1 ? move.captures.length : 0),
    lastFrom: move.from,
    lastTo: to,
    lastSide: side,
    animMs: move.path.length * STEP_MS + 120,
  };
}

/** Black or white, whichever reads better on the given colour. */
function contrastOn(hex: string): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? '#1F2937' : '#FFFFFF';
}

/** Window rectangle around some squares of the board tagged 'board'. */
async function squaresRect(registry: ViewRegistry, sqs: number[]): Promise<Rect | null> {
  const b = await registry.rect('board');
  if (!b) return null;
  const s = b.width / 8;
  const rows = sqs.map(rowOf);
  const cols = sqs.map(colOf);
  const r0 = Math.min(...rows);
  const c0 = Math.min(...cols);
  return {
    x: b.x + c0 * s,
    y: b.y + r0 * s,
    width: (Math.max(...cols) - c0 + 1) * s,
    height: (Math.max(...rows) - r0 + 1) * s,
  };
}

export default function CheckersScreen() {
  const skin = useArcadeSkin('checkers');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const [difficulty, setDifficulty] = useGameSetting<Difficulty>('checkers.difficulty', 'medium', DIFFICULTIES);
  const [game, setGame] = useState<GameState>(() => newGameState());
  const [turn, setTurn] = useState<Turn>('player');
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [jumpToken, setJumpToken] = useState(0);
  const registry = useViewRegistry();
  const secondsRef = useRef(0);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);
  const latest = useRef({ game, turn });
  useEffect(() => {
    latest.current = { game, turn };
  }, [game, turn]);

  const newGame = useCallback(() => {
    setGame(newGameState());
    setTurn('player');
    setSelected(null);
    setNotice(null);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  const playerMoves = useMemo(
    () => (turn === 'player' ? legalMoves(game.board, 1) : []),
    [game.board, turn]
  );

  const targets = useMemo(() => {
    if (selected === null) return new Map<number, Move>();
    const map = new Map<number, Move>();
    for (const m of playerMoves) {
      if (m.from !== selected) continue;
      const to = m.path[m.path.length - 1];
      const prev = map.get(to);
      if (!prev || m.captures.length > prev.captures.length) map.set(to, m);
    }
    return map;
  }, [playerMoves, selected]);

  const finish = useCallback(
    (g: GameState, outcome: 'win' | 'loss' | 'draw') => {
      const stats = [
        { label: L('Moves', 'النقلات'), value: String(g.yourMoves) },
        { label: L('Captured', 'المأسورة'), value: String(g.youCaptured) },
        { label: L('Lost', 'المفقودة'), value: String(g.aiCaptured) },
      ];
      setResult({
        outcome: outcome === 'win' ? 'win' : 'loss',
        title:
          outcome === 'draw'
            ? L('Draw', 'تعادل')
            : outcome === 'loss'
              ? L('The AI wins', 'فاز الكمبيوتر')
              : undefined,
        subtitle:
          outcome === 'draw'
            ? L('40 moves each without a capture', '40 نقلة لكل لاعب دون أسر')
            : undefined,
        timeSec: secondsRef.current,
        score: countPieces(g.board, 1) * 10 + g.youCaptured * 5,
        stats,
      });
    },
    [L]
  );

  // After a move animates, decide what happens next.
  useEffect(() => {
    if (turn !== 'anim') return;
    const id = setTimeout(() => {
      const next: Side = game.lastSide === 1 ? -1 : 1;
      const nextMoves = legalMoves(game.board, next);
      if (nextMoves.length === 0) {
        setTurn('over');
        finish(game, next === -1 ? 'win' : 'loss');
        return;
      }
      if (game.quiet >= DRAW_PLIES) {
        setTurn('over');
        finish(game, 'draw');
        return;
      }
      setTurn(next === 1 ? 'player' : 'ai');
    }, game.animMs);
    return () => clearTimeout(id);
  }, [finish, game, turn]);

  // AI turn, computed on a timer so the UI paints first.
  useEffect(() => {
    if (turn !== 'ai') return;
    const id = setTimeout(() => {
      // In the demo the AI's replies are seeded, so the scripted moves stay legal.
      const move = demoActive
        ? checkersDemoAiMove(game.board, game.yourMoves - 1)
        : chooseAiMove(game.board, AI_DEPTH[difficulty]);
      if (!move) return;
      setGame((g) => withMove(g, move, -1));
      setTurn('anim');
    }, 320);
    return () => clearTimeout(id);
  }, [demoActive, difficulty, game.board, game.yourMoves, turn]);

  const playMove = useCallback(
    (target: Move) => {
      triggerHaptic(target.captures.length ? 'medium' : 'light');
      if (target.captures.length >= 2) setJumpToken((t) => t + 1);
      setSelected(null);
      setNotice(null);
      setGame((g) => withMove(g, target, 1));
      setTurn('anim');
    },
    [triggerHaptic]
  );

  const onSquare = useCallback(
    (sq: number) => {
      if (turn !== 'player') return;
      const target = targets.get(sq);
      if (target) {
        playMove(target);
        return;
      }
      const v = game.board[sq];
      if (v > 0) {
        if (playerMoves.some((m) => m.from === sq)) {
          triggerHaptic('light');
          setSelected(sq);
          setNotice(null);
        } else {
          triggerHaptic('error');
          setSelected(null);
          setNotice(
            playerMoves.some((m) => m.captures.length)
              ? L('A capture is mandatory', 'الأسر إجباري')
              : L('That piece cannot move', 'هذه القطعة لا تتحرك')
          );
        }
        return;
      }
      setSelected(null);
    },
    [L, game.board, playMove, playerMoves, targets, triggerHaptic, turn]
  );

  // "Watch a demo": a set position where a step traps an AI piece, the jump
  // is forced, and the jumping piece is crowned next move.
  const buildDemo = useCallback((): DemoScript | null => {
    const start = checkersDemoBoard();
    const plan = planCheckersDemo(start);
    if (plan.length === 0) return null;
    const saved = { game: latest.current.game, turn: latest.current.turn, selected, notice, result };
    const myTurn = () => latest.current.turn === 'player';

    const moveSteps: DemoStep[] = plan.map((p) => {
      const m = p.move;
      const to = m.path[m.path.length - 1];
      const run = () => {
        const { game: g, turn: t } = latest.current;
        if (t !== 'player') return;
        const legal = legalMoves(g.board, 1).find((x) => sameMove(x, m));
        if (legal) playMove(legal);
      };
      const focus = () => squaresRect(registry, [m.from, ...m.captures, to]);
      if (p.kind === 'step') {
        return {
          titleEn: 'Move diagonally',
          titleAr: 'تحرّك قطرياً',
          textEn: 'Pieces move one square diagonally forward on dark squares. This step traps the AI piece in front.',
          textAr: 'تتحرك القطع مربعاً واحداً قطرياً إلى الأمام على المربعات الداكنة. هذه النقلة تحاصر قطعة الكمبيوتر أمامها.',
          focus,
          waitFor: myTurn,
          run,
        };
      }
      if (p.kind === 'jump') {
        return {
          titleEn: 'Jumps are forced',
          titleAr: 'الأسر إجباري',
          textEn: 'When you can jump, you must. Hop over the AI piece to capture it and land on the empty square behind.',
          textAr: 'إذا أمكنك القفز فهو إجباري. اقفز فوق قطعة الكمبيوتر لتأسرها وتنزل في المربع الفارغ خلفها.',
          focus,
          waitFor: myTurn,
          run,
        };
      }
      return {
        titleEn: 'Crown a king',
        titleAr: 'توّج ملكاً',
        textEn: 'Reach the far row and your piece becomes a king. Kings move backward too, so they are hard to trap.',
        textAr: 'ابلغ الصف الأخير لتصبح قطعتك ملكاً. الملك يتحرك للخلف أيضاً، فيصعب حصاره.',
        focus,
        waitFor: myTurn,
        run,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setGame(newGameState(start));
        setTurn('player');
        setSelected(null);
        setNotice(null);
        setResult(null);
      },
      teardown: () => {
        setGame(saved.game);
        setTurn(saved.turn);
        setSelected(saved.selected);
        setNotice(saved.notice);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Capture every AI piece, or leave it with no move, to win. Your pieces start at the bottom.',
          textAr: 'تفوز بأسر كل قطع الكمبيوتر أو بمنعه من الحركة. قطعك تبدأ من الأسفل.',
          focus: () => registry.rect('board'),
          readMs: 3800,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Keep your back row filled to stop AI kings, and only offer a trade when it leaves you ahead.',
          textAr: 'أبقِ صفك الخلفي ممتلئاً لتمنع ملوك الكمبيوتر، ولا تقبل المبادلة إلا إذا بقيت متقدماً.',
          waitFor: myTurn,
        },
      ],
    };
  }, [notice, playMove, registry, result, selected]);

  const turnLabel =
    turn === 'player'
      ? L('Your turn', 'دورك')
      : turn === 'over'
        ? L('Game over', 'انتهت')
        : game.lastSide === 1 || turn === 'ai'
          ? L('AI thinking', 'الكمبيوتر يفكر')
          : L('AI moved', 'لعب الكمبيوتر');

  const diffLabels: Record<Difficulty, string> = {
    easy: L('Easy', 'سهل'),
    medium: L('Medium', 'متوسط'),
    hard: L('Hard', 'صعب'),
  };

  return (
    <ArcadeShell
      game="checkers"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="person" label={L('You', 'أنت')} value={countPieces(game.board, 1)} />
          <HudChip skin={skin} icon="hardware-chip-outline" label={L('AI', 'الكمبيوتر')} value={countPieces(game.board, -1)} />
          <HudChip skin={skin} value={notice ?? turnLabel} highlight={turn === 'player' && !notice} />
        </>
      }
      controls={
        <View style={styles.row}>
          {DIFFICULTIES.map((d) => (
            <ArcadeButton
              key={d}
              skin={skin}
              label={diffLabels[d]}
              variant="secondary"
              active={difficulty === d}
              onPress={() => {
                if (d === difficulty) return;
                setDifficulty(d);
                newGame();
              }}
            />
          ))}
        </View>
      }
    >
      {({ width, height, celebrate }) => (
        <>
          <Celebrator token={jumpToken} celebrate={celebrate} label={L('Multi-jump!', 'قفزة متعددة!')} />
          <CheckersBoard
            key={demoActive ? 'demo' : 'game'}
            register={registry.tag('board')}
            size={Math.floor(Math.min(width, height) / 8)}
            skin={skin}
            game={game}
            selected={selected}
            targets={targets}
            onSquare={onSquare}
          />
        </>
      )}
    </ArcadeShell>
  );
}

/** Fires a celebration whenever `token` changes. */
function Celebrator({
  token,
  celebrate,
  label,
}: {
  token: number;
  celebrate: (label: string) => void;
  label: string;
}) {
  const shown = useRef(token);
  useEffect(() => {
    if (token !== shown.current) {
      shown.current = token;
      celebrate(label);
    }
  }, [celebrate, label, token]);
  return null;
}

/* --------------------------------- Board --------------------------------- */

const CheckersBoard = memo(function CheckersBoard({
  register,
  size,
  skin,
  game,
  selected,
  targets,
  onSquare,
}: {
  register: (el: ViewHandle | null) => void;
  size: number;
  skin: ArcadeSkin;
  game: GameState;
  selected: number | null;
  targets: Map<number, Move>;
  onSquare: (sq: number) => void;
}) {
  const boardPx = size * 8;
  const squares = [];
  for (let sq = 0; sq < 64; sq++) {
    const dark = isDark(sq);
    const isLast = sq === game.lastFrom || sq === game.lastTo;
    squares.push(
      <Square
        key={sq}
        sq={sq}
        size={size}
        dark={dark}
        light={skin.surfaceAlt}
        darkColor={skin.accentDark}
        accent={skin.accent}
        selected={selected === sq}
        target={targets.has(sq)}
        last={isLast}
        onPress={onSquare}
      />
    );
  }
  return (
    <View
      style={[
        styles.board,
        {
          width: boardPx + 8,
          height: boardPx + 8,
          borderColor: skin.border,
          backgroundColor: skin.border,
        },
      ]}
    >
      <View ref={register} collapsable={false} style={{ width: boardPx, height: boardPx }}>
        {squares}
        {game.pieces.map((p) => (
          <Piece
            key={p.id}
            piece={p}
            size={size}
            color={p.side === 1 ? skin.pieceA : skin.pieceB}
          />
        ))}
      </View>
    </View>
  );
});

const Square = memo(function Square({
  sq,
  size,
  dark,
  light,
  darkColor,
  accent,
  selected,
  target,
  last,
  onPress,
}: {
  sq: number;
  size: number;
  dark: boolean;
  light: string;
  darkColor: string;
  accent: string;
  selected: boolean;
  target: boolean;
  last: boolean;
  onPress: (sq: number) => void;
}) {
  const style = {
    position: 'absolute' as const,
    left: colOf(sq) * size,
    top: rowOf(sq) * size,
    width: size,
    height: size,
    backgroundColor: dark ? darkColor : light,
  };
  if (!dark) return <View style={style} />;
  return (
    <Pressable onPress={() => onPress(sq)} style={style}>
      {last && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.12)' }]} />}
      {selected && (
        <View style={[StyleSheet.absoluteFill, { borderWidth: 3, borderColor: accent }]} />
      )}
      {target && (
        <View style={styles.center}>
          <View
            style={{
              width: size * 0.34,
              height: size * 0.34,
              borderRadius: size,
              backgroundColor: 'rgba(255,255,255,0.55)',
              borderWidth: 2,
              borderColor: accent,
            }}
          />
        </View>
      )}
    </Pressable>
  );
});

const Piece = memo(function Piece({
  piece,
  size,
  color,
}: {
  piece: PieceState;
  size: number;
  color: string;
}) {
  const xy = (sq: number) => ({ x: colOf(sq) * size, y: rowOf(sq) * size });
  const [pos] = useState(() => new Animated.ValueXY(xy(piece.sq)));
  const [fade] = useState(() => new Animated.Value(1));
  const animatedKey = useRef(piece.routeKey);
  const [lift] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (animatedKey.current !== piece.routeKey && piece.route.length) {
      animatedKey.current = piece.routeKey;
      const steps = piece.route.map((sq) =>
        Animated.timing(pos, {
          toValue: { x: colOf(sq) * size, y: rowOf(sq) * size },
          duration: STEP_MS,
          useNativeDriver: true,
        })
      );
      Animated.parallel([
        Animated.sequence(steps),
        Animated.sequence([
          Animated.timing(lift, { toValue: 1.12, duration: 90, useNativeDriver: true }),
          Animated.delay(Math.max(0, steps.length * STEP_MS - 180)),
          Animated.spring(lift, { toValue: 1, friction: 5, useNativeDriver: true }),
        ]),
      ]).start();
    } else {
      pos.setValue({ x: colOf(piece.sq) * size, y: rowOf(piece.sq) * size });
    }
    // Only re-run on a new route or a resize
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [piece.routeKey, size]);

  useEffect(() => {
    Animated.timing(fade, {
      toValue: piece.alive ? 1 : 0,
      duration: piece.alive ? 0 : 320,
      useNativeDriver: true,
    }).start();
  }, [fade, piece.alive]);

  const d = size * 0.8;
  const ink = contrastOn(color);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.pieceWrap,
        {
          width: size,
          height: size,
          opacity: fade,
          transform: [
            { translateX: pos.x },
            { translateY: pos.y },
            { scale: Animated.multiply(lift, fade.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] })) },
          ],
        },
      ]}
    >
      <View
        style={[
          styles.piece,
          {
            width: d,
            height: d,
            borderRadius: d / 2,
            backgroundColor: color,
            borderColor: ink === '#FFFFFF' ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.25)',
          },
        ]}
      >
        <View
          style={{
            width: d * 0.66,
            height: d * 0.66,
            borderRadius: d,
            borderWidth: 2,
            borderColor: ink === '#FFFFFF' ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.18)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {piece.king && (
            <Svg width={d * 0.5} height={d * 0.5} viewBox="0 0 24 24">
              <Path d="M2 19 L3.5 7 L8.5 12 L12 4 L15.5 12 L20.5 7 L22 19 Z" fill={ink} />
            </Svg>
          )}
        </View>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  board: {
    borderRadius: 10,
    borderWidth: 4,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 6,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pieceWrap: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  piece: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 4,
  },
});
