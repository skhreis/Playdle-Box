import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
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
import { planReversiDemo, reversiDemoAiMove, reversiDemoBoard } from './demo';
import {
  Board,
  Difficulty,
  Side,
  applyMove,
  chooseAiMove,
  count,
  initialBoard,
  legalMoves,
} from './engine';

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

type Turn = 'player' | 'ai' | 'anim' | 'over';

interface GameState {
  board: Board;
  lastMove: number | null;
  lastSide: Side;
  /** Flip order of the last move: square -> position in the ripple. */
  flipOrder: Record<number, number>;
  animMs: number;
  yourMoves: number;
}

const FLIP_STEP = 70;

function freshGame(): GameState {
  return {
    board: initialBoard(),
    lastMove: null,
    lastSide: -1,
    flipOrder: {},
    animMs: 0,
    yourMoves: 0,
  };
}

function withMove(g: GameState, sq: number, side: Side): GameState {
  const { board, flips } = applyMove(g.board, sq, side);
  const flipOrder: Record<number, number> = {};
  flips.forEach((f, i) => {
    flipOrder[f] = i;
  });
  return {
    board,
    lastMove: sq,
    lastSide: side,
    flipOrder,
    animMs: 260 + flips.length * FLIP_STEP + 180,
    yourMoves: g.yourMoves + (side === 1 ? 1 : 0),
  };
}

function contrastOn(hex: string): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#000000' : '#FFFFFF';
}

/** Window rectangle around some squares of the grid tagged 'board'. */
async function squaresRect(registry: ViewRegistry, sqs: number[]): Promise<Rect | null> {
  const b = await registry.rect('board');
  if (!b) return null;
  const s = b.width / 8;
  const rows = sqs.map((q) => Math.floor(q / 8));
  const cols = sqs.map((q) => q % 8);
  const r0 = Math.min(...rows);
  const c0 = Math.min(...cols);
  return {
    x: b.x + c0 * s,
    y: b.y + r0 * s,
    width: (Math.max(...cols) - c0 + 1) * s,
    height: (Math.max(...rows) - r0 + 1) * s,
  };
}

export default function ReversiScreen() {
  const skin = useArcadeSkin('reversi');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const registry = useViewRegistry();
  const secondsRef = useRef(0);
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);
  const [difficulty, setDifficulty] = useGameSetting<Difficulty>('reversi.difficulty', 'medium', DIFFICULTIES);
  const [game, setGame] = useState<GameState>(freshGame);
  const [turn, setTurn] = useState<Turn>('player');
  const [notice, setNotice] = useState<string | null>(null);
  const [bigFlip, setBigFlip] = useState(0);
  const latest = useRef({ game, turn });
  useEffect(() => {
    latest.current = { game, turn };
  }, [game, turn]);

  const newGame = useCallback(() => {
    setGame(freshGame());
    setTurn('player');
    setNotice(null);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, []);

  const playerMoves = useMemo(
    () => (turn === 'player' ? new Set(legalMoves(game.board, 1)) : new Set<number>()),
    [game.board, turn]
  );

  const finish = useCallback(
    (board: Board, yourMoves: number) => {
      const you = count(board, 1);
      const ai = count(board, -1);
      setResult({
        outcome: you > ai ? 'win' : 'loss',
        title:
          you === ai ? L('Draw', 'تعادل') : you < ai ? L('The AI wins', 'فاز الكمبيوتر') : undefined,
        subtitle: `${you} - ${ai}`,
        timeSec: secondsRef.current,
        score: you,
        stats: [
          { label: L('Your discs', 'أقراصك'), value: String(you) },
          { label: L('AI discs', 'أقراص الكمبيوتر'), value: String(ai) },
          { label: L('Moves', 'النقلات'), value: String(yourMoves) },
        ],
      });
    },
    [L]
  );

  // Resolve the next turn once the flips finish
  useEffect(() => {
    if (turn !== 'anim') return;
    const id = setTimeout(() => {
      const mover = game.lastSide;
      const next: Side = mover === 1 ? -1 : 1;
      if (legalMoves(game.board, next).length) {
        setNotice(null);
        setTurn(next === 1 ? 'player' : 'ai');
      } else if (legalMoves(game.board, mover).length) {
        setNotice(next === 1 ? L('No move: you pass', 'لا نقلة: تمرير') : L('AI passes', 'الكمبيوتر يمرر'));
        setTurn(mover === 1 ? 'player' : 'ai');
      } else {
        setTurn('over');
        finish(game.board, game.yourMoves);
      }
    }, game.animMs);
    return () => clearTimeout(id);
  }, [L, finish, game, turn]);

  // AI move on a timer so the UI stays responsive
  useEffect(() => {
    if (turn !== 'ai') return;
    const id = setTimeout(() => {
      // In the demo the AI's replies are seeded, so the scripted moves stay legal.
      const sq = demoActive
        ? reversiDemoAiMove(game.board, game.yourMoves - 1)
        : chooseAiMove(game.board, difficulty);
      if (sq === null) return;
      setGame((g) => withMove(g, sq, -1));
      setTurn('anim');
    }, 450);
    return () => clearTimeout(id);
  }, [demoActive, difficulty, game.board, game.yourMoves, turn]);

  const place = useCallback(
    (g: GameState, sq: number) => {
      const next = withMove(g, sq, 1);
      const flipped = Object.keys(next.flipOrder).length;
      triggerHaptic(flipped >= 5 ? 'medium' : 'light');
      if (flipped >= 6) setBigFlip((n) => n + 1);
      setNotice(null);
      setGame(next);
      setTurn('anim');
    },
    [triggerHaptic]
  );

  const onSquare = useCallback(
    (sq: number) => {
      if (turn !== 'player') return;
      if (!playerMoves.has(sq)) {
        if (game.board[sq] === 0) triggerHaptic('error');
        return;
      }
      place(game, sq);
    },
    [game, place, playerMoves, triggerHaptic, turn]
  );

  // "Watch a demo": a fixed early position; a sandwich that flips a line of
  // discs, then grabbing a corner the AI left open.
  const buildDemo = useCallback((): DemoScript | null => {
    const start = reversiDemoBoard();
    const plan = planReversiDemo(start);
    if (plan.length === 0) return null;
    const saved = { game: latest.current.game, turn: latest.current.turn, notice, result };
    const myTurn = () => latest.current.turn === 'player';

    const moveSteps: DemoStep[] = plan.map((m) => ({
      ...(m.corner
        ? {
            titleEn: 'Take the corner',
            titleAr: 'خذ الزاوية',
            textEn: 'A corner disc can never be flipped back, so grab corners when you can. Avoid squares next to an empty corner.',
            textAr: 'قرص الزاوية لا ينقلب أبداً، فاغتنم الزوايا متى استطعت. وتجنّب المربعات المجاورة لزاوية فارغة.',
          }
        : {
            titleEn: 'Sandwich to flip',
            titleAr: 'احصر لتقلب',
            textEn: `A move must trap AI discs in a line between your new disc and one of yours. Here ${m.flips.length} discs flip to your side.`,
            textAr: `يجب أن تحصر النقلة أقراص الكمبيوتر في خط بين قرصك الجديد وأحد أقراصك. هنا تنقلب ${m.flips.length} أقراص لصالحك.`,
          }),
      focus: () => squaresRect(registry, [m.sq, ...m.flips]),
      waitFor: myTurn,
      run: () => {
        const { game: g, turn: t } = latest.current;
        if (t !== 'player' || !legalMoves(g.board, 1).includes(m.sq)) return;
        place(g, m.sq);
      },
      afterMs: 1500,
    }));

    return {
      setup: () => {
        setDemoActive(true);
        setGame({ ...freshGame(), board: start });
        setTurn('player');
        setNotice(null);
        setResult(null);
      },
      teardown: () => {
        setGame(saved.game);
        setTurn(saved.turn);
        setNotice(saved.notice);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Own more discs than the AI when nobody can move. The dots show where you may play.',
          textAr: 'امتلك أقراصاً أكثر من الكمبيوتر حين لا يستطيع أحد اللعب. النقاط تبيّن أين يمكنك اللعب.',
          focus: () => registry.rect('board'),
          readMs: 3600,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Early on, fewer discs often means more choices later. Build toward corners and edges.',
          textAr: 'في البداية، قلة الأقراص تعني غالباً خيارات أكثر لاحقاً. ابنِ نحو الزوايا والحواف.',
          waitFor: myTurn,
        },
      ],
    };
  }, [notice, place, registry, result]);

  const turnLabel =
    turn === 'player'
      ? L('Your turn', 'دورك')
      : turn === 'over'
        ? L('Game over', 'انتهت')
        : L('AI turn', 'دور الكمبيوتر');

  const diffLabels: Record<Difficulty, string> = {
    easy: L('Easy', 'سهل'),
    medium: L('Medium', 'متوسط'),
    hard: L('Hard', 'صعب'),
  };

  return (
    <ArcadeShell
      game="reversi"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="person" label={L('You', 'أنت')} value={count(game.board, 1)} />
          <HudChip skin={skin} icon="hardware-chip-outline" label={L('AI', 'الكمبيوتر')} value={count(game.board, -1)} />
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
          <Celebrator token={bigFlip} celebrate={celebrate} label={L('Big flip!', 'قلب كبير!')} />
          <ReversiBoard
            key={`${roundKey}-${demoActive ? 'demo' : 'game'}`}
            register={registry.tag('board')}
            size={Math.floor(Math.min(width - 8, height - 8) / 8)}
            skin={skin}
            game={game}
            moves={playerMoves}
            onSquare={onSquare}
          />
        </>
      )}
    </ArcadeShell>
  );
}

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

const ReversiBoard = memo(function ReversiBoard({
  register,
  size,
  skin,
  game,
  moves,
  onSquare,
}: {
  register: (el: ViewHandle | null) => void;
  size: number;
  skin: ArcadeSkin;
  game: GameState;
  moves: Set<number>;
  onSquare: (sq: number) => void;
}) {
  const dotColor = contrastOn(skin.surfaceAlt);
  const cells = [];
  for (let sq = 0; sq < 64; sq++) {
    const order = game.flipOrder[sq];
    cells.push(
      <Cell
        key={sq}
        sq={sq}
        size={size}
        value={game.board[sq]}
        delay={order === undefined ? 0 : 200 + order * FLIP_STEP}
        legal={moves.has(sq)}
        last={game.lastMove === sq}
        colorA={skin.pieceA}
        colorB={skin.pieceB}
        dotColor={dotColor}
        lineColor={skin.border}
        accent={skin.accent}
        onPress={onSquare}
      />
    );
  }
  return (
    <View
      style={[
        styles.board,
        {
          width: size * 8 + 8,
          height: size * 8 + 8,
          backgroundColor: skin.surfaceAlt,
          borderColor: skin.border,
        },
      ]}
    >
      <View ref={register} collapsable={false} style={[styles.grid, { width: size * 8, height: size * 8 }]}>
        {cells}
      </View>
    </View>
  );
});

const Cell = memo(function Cell({
  sq,
  size,
  value,
  delay,
  legal,
  last,
  colorA,
  colorB,
  dotColor,
  lineColor,
  accent,
  onPress,
}: {
  sq: number;
  size: number;
  value: number;
  delay: number;
  legal: boolean;
  last: boolean;
  colorA: string;
  colorB: string;
  dotColor: string;
  lineColor: string;
  accent: string;
  onPress: (sq: number) => void;
}) {
  return (
    <Pressable
      onPress={() => onPress(sq)}
      style={{
        width: size,
        height: size,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: lineColor,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {value !== 0 ? (
        <Disc value={value} delay={delay} size={size} colorA={colorA} colorB={colorB} last={last} accent={accent} />
      ) : legal ? (
        <View
          style={{
            width: size * 0.22,
            height: size * 0.22,
            borderRadius: size,
            backgroundColor: dotColor,
            opacity: 0.35,
          }}
        />
      ) : null}
    </Pressable>
  );
});

/** A disc that pops in when placed and flips (scaleX) when it changes side. */
function Disc({
  value,
  delay,
  size,
  colorA,
  colorB,
  last,
  accent,
}: {
  value: number;
  delay: number;
  size: number;
  colorA: string;
  colorB: string;
  last: boolean;
  accent: string;
}) {
  const [shown, setShown] = useState(value);
  const [scaleX] = useState(() => new Animated.Value(1));
  const [pop] = useState(() => new Animated.Value(last ? 0 : 1));
  const prev = useRef(value);

  useEffect(() => {
    if (last) {
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
    }
  }, [last, pop]);

  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(scaleX, { toValue: 0, duration: 90, useNativeDriver: true }),
    ]).start(() => {
      setShown(value);
      Animated.timing(scaleX, { toValue: 1, duration: 90, useNativeDriver: true }).start();
    });
  }, [delay, scaleX, value]);

  const d = size * 0.8;
  const color = shown === 1 ? colorA : colorB;
  const rim = contrastOn(color) === '#FFFFFF' ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)';
  return (
    <Animated.View
      style={[
        styles.disc,
        {
          width: d,
          height: d,
          borderRadius: d / 2,
          backgroundColor: color,
          borderColor: last ? accent : rim,
          borderWidth: last ? 2 : 1.5,
          transform: [{ scaleX: Animated.multiply(scaleX, pop) }, { scaleY: pop }],
        },
      ]}
    >
      <View
        style={{
          width: d * 0.55,
          height: d * 0.55,
          borderRadius: d,
          borderWidth: 1.5,
          borderColor: rim,
        }}
      />
    </Animated.View>
  );
}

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
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 3,
  },
});
