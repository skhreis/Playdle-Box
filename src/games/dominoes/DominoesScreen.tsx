import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ArcadeButton,
  ArcadeResult,
  ArcadeShell,
  HudChip,
  useGameTimer,
} from '../../components/ArcadeShell';
import type { ViewHandle } from '../../components/CardDrag';
import { DemoScript, DemoStep, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { formatTime } from '../../components/GameHeader';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useGameSetting } from '../../hooks/useGameSetting';
import { useLocalText } from '../../hooks/useLocalText';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { RADIUS, SHADOWS } from '../../theme';
import {
  End,
  RoundOutcome,
  RoundState,
  TARGET_SCORE,
  Tile,
  aiChoice,
  Difficulty,
  canPlay,
  deal,
  handPips,
  lineEnds,
  pass,
  play,
  playableEnds,
  roundOutcome,
} from './engine';
import { demoAiChoice, dominoesDemoDeal, isLegalDemoTile, planDominoesDemo } from './demo';
import { LaidTile, layoutLine } from './layout';

type Phase = 'play' | 'roundOver';

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

interface Match {
  players: number;
  round: RoundState;
  roundNo: number;
  scores: number[];
  phase: Phase;
  outcome: RoundOutcome | null;
  /** Player index -> short notice like "Pass". */
  passedBy: number | null;
  passToken: number;
  roundsWon: number;
  /** Rounds the player won by emptying their hand. */
  dominoes: number;
}

function newMatch(players: number): Match {
  return {
    players,
    round: deal(players),
    roundNo: 1,
    scores: new Array(players).fill(0),
    phase: 'play',
    outcome: null,
    passedBy: null,
    passToken: 0,
    roundsWon: 0,
    dominoes: 0,
  };
}

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function tileColors(skin: ArcadeSkin) {
  const face = skin.pieceA;
  const lf = luminance(face);
  const pip = Math.abs(lf - luminance(skin.pieceB)) > 0.35 ? skin.pieceB : lf > 0.55 ? '#1C1917' : '#FFFFFF';
  const edge = lf > 0.55 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.35)';
  return { face, pip, edge };
}

export default function DominoesScreen() {
  const skin = useArcadeSkin('dominoes');
  const L = useLocalText();
  const { triggerHaptic } = usePlayer();
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const secondsRef = useRef(0);
  const registry = useViewRegistry();
  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);
  const [players, setPlayers] = useState(2);
  const [difficulty, setDifficulty] = useGameSetting<Difficulty>('dominoes.difficulty', 'medium', DIFFICULTIES);
  const [match, setMatch] = useState<Match>(() => newMatch(2));
  const [selected, setSelected] = useState<number | null>(null);
  const latestMatch = useRef(match);
  useEffect(() => {
    latestMatch.current = match;
  }, [match]);
  const [shakeToken, setShakeToken] = useState<{ id: number; n: number }>({ id: -1, n: 0 });

  const newGame = useCallback((count?: number) => {
    const n = count ?? players;
    setMatch(newMatch(n));
    setSelected(null);
    setResult(null);
    setRoundKey((k) => k + 1);
  }, [players]);

  const name = useCallback(
    (p: number) => (p === 0 ? L('You', 'أنت') : `${L('AI', 'الكمبيوتر')} ${match.players === 2 ? '' : p}`.trim()),
    [L, match.players]
  );

  /** Apply a new round state and settle the round if it ended. */
  const commit = useCallback(
    (m: Match, next: RoundState, passedBy: number | null): Match => {
      const outcome = roundOutcome(next);
      if (!outcome) {
        return {
          ...m,
          round: next,
          passedBy,
          passToken: passedBy !== null ? m.passToken + 1 : m.passToken,
        };
      }
      const scores = m.scores.slice();
      if (outcome.winner !== null) scores[outcome.winner] += outcome.points;
      const youWon = outcome.winner === 0;
      return {
        ...m,
        round: next,
        scores,
        phase: 'roundOver',
        outcome,
        passedBy: null,
        roundsWon: m.roundsWon + (youWon ? 1 : 0),
        dominoes: m.dominoes + (youWon && !outcome.blocked ? 1 : 0),
      };
    },
    []
  );

  // Match end
  useEffect(() => {
    if (match.phase !== 'roundOver' || !match.outcome || result) return;
    const top = Math.max(...match.scores);
    if (top < TARGET_SCORE) return;
    const winner = match.scores.indexOf(top);
    const id = setTimeout(() => {
      setResult({
        outcome: winner === 0 ? 'win' : 'loss',
        title: winner === 0 ? undefined : `${name(winner)} ${L('wins the match', 'فاز بالمباراة')}`,
        subtitle: match.scores.map((s, p) => `${name(p)} ${s}`).join(' · '),
        timeSec: secondsRef.current,
        score: match.scores[0],
        stats: [
          { label: L('Points', 'النقاط'), value: String(match.scores[0]) },
          { label: L('Rounds', 'الجولات'), value: String(match.roundNo) },
          { label: L('Rounds won', 'جولات فزت بها'), value: String(match.roundsWon) },
        ],
      });
    }, 900);
    return () => clearTimeout(id);
  }, [L, match, name, result]);

  // Turns: the AI picks a tile for its difficulty; anyone without a move passes.
  useEffect(() => {
    if (match.phase !== 'play' || result) return;
    const r = match.round;
    const p = r.current;
    if (p === 0 && canPlay(r, 0)) return;
    const id = setTimeout(
      () => {
        setMatch((m) => {
          if (m.phase !== 'play' || m.round !== r) return m;
          if (p !== 0) {
            // During a demo the AI plays on a fixed random stream, so the scripted opening stays legal.
            const choice = demoActive ? demoAiChoice(r, difficulty) : aiChoice(r, difficulty);
            if (choice) return commit(m, play(r, choice.tileId, choice.end), null);
          }
          return commit(m, pass(r), p);
        });
      },
      p === 0 ? 1000 : 750
    );
    return () => clearTimeout(id);
  }, [commit, demoActive, difficulty, match.phase, match.round, result]);

  const playTile = useCallback(
    (tileId: number, end: End) => {
      triggerHaptic('light');
      setSelected(null);
      setMatch((m) => (m.round.current === 0 ? commit(m, play(m.round, tileId, end), null) : m));
    },
    [commit, triggerHaptic]
  );

  const onTile = useCallback(
    (tile: Tile) => {
      const r = match.round;
      if (match.phase !== 'play' || r.current !== 0) return;
      const ends = playableEnds(r, tile);
      if (!ends.length) {
        triggerHaptic('error');
        setSelected(null);
        setShakeToken((s) => ({ id: tile.id, n: s.n + 1 }));
        return;
      }
      const lineEnd = lineEnds(r.line);
      if (ends.length === 1 || (lineEnd && lineEnd.left === lineEnd.right)) {
        playTile(tile.id, ends[ends.length - 1]);
        return;
      }
      setSelected((s) => (s === tile.id ? null : tile.id));
    },
    [match.phase, match.round, playTile, triggerHaptic]
  );

  const nextRound = useCallback(() => {
    setSelected(null);
    setMatch((m) => ({
      ...m,
      round: deal(m.players),
      roundNo: m.roundNo + 1,
      phase: 'play',
      outcome: null,
      passedBy: null,
    }));
  }, []);

  const names = useMemo(
    () => Array.from({ length: match.players }, (_, p) => name(p)),
    [match.players, name]
  );
  const r = match.round;
  const myTurn = match.phase === 'play' && r.current === 0;
  const mustPass = myTurn && !canPlay(r, 0);
  const status =
    match.phase === 'roundOver'
      ? L('Round over', 'انتهت الجولة')
      : mustPass
        ? L('No tile fits: you pass', 'لا قطعة مناسبة: تمرير')
        : myTurn
          ? L('Your turn', 'دورك')
          : `${name(r.current)} ${L('is playing', 'يلعب')}`;

  const diffLabels: Record<Difficulty, string> = {
    easy: L('Easy', 'سهل'),
    medium: L('Medium', 'متوسط'),
    hard: L('Hard', 'صعب'),
  };

  // "Watch a demo": a fixed 2-player deal against the AI (at your difficulty,
  // with a fixed random stream) where your first tiles play by themselves.
  const buildDemo = useCallback((): DemoScript | null => {
    const round = dominoesDemoDeal();
    const plan = planDominoesDemo(difficulty);
    if (plan.length === 0) return null;
    const saved = { match: latestMatch.current, selected, result };
    const demoMatch: Match = {
      players: round.hands.length,
      round,
      roundNo: 1,
      scores: round.hands.map(() => 0),
      phase: 'play',
      outcome: null,
      passedBy: null,
      passToken: 0,
      roundsWon: 0,
      dominoes: 0,
    };
    const label = (t: Tile) => `${t.a}-${t.b}`;

    const moveSteps = plan.map(({ before, tileId, end }): DemoStep => {
      const tile = before.hands[0].find((t) => t.id === tileId)!;
      const name = label(tile);
      const waitFor = () => {
        const m = latestMatch.current;
        return m.phase === 'play' && m.round.current === 0;
      };
      const run = () => {
        if (isLegalDemoTile(latestMatch.current.round, tileId, end)) playTile(tileId, end);
      };
      const ends = lineEnds(before.line);
      if (!ends) {
        return {
          titleEn: 'Open with a double',
          titleAr: 'ابدأ بدبل',
          textEn: `The highest double opens the round. Lay your ${name}: heavy tiles count against you if the game blocks, so play them early.`,
          textAr: `أعلى دبل يبدأ الجولة. ضع ${name}، فالقطع الثقيلة تُحسب عليك إذا أُغلقت اللعبة، فالعبها مبكراً.`,
          waitFor,
          focus: () => registry.union([`dom-${tileId}`, 'dom-line']),
          run,
        };
      }
      const onto = end === 'left' ? before.line[0] : before.line[before.line.length - 1];
      const match = end === 'left' ? ends.left : ends.right;
      const why =
        tile.a === tile.b
          ? { en: ' Doubles are hard to place later, so play them early.', ar: ' الدبل يصعب وضعه لاحقاً، فالعبه مبكراً.' }
          : { en: ' It is your heaviest tile that fits.', ar: ' وهي أثقل قطعة مناسبة لديك.' };
      return {
        titleEn: 'Match an open end',
        titleAr: 'طابق طرفاً مفتوحاً',
        textEn: `The line ends in ${ends.left} and ${ends.right}. Your ${name} has a ${match}, so it goes on the ${end} end.${why.en}`,
        textAr: `طرفا الخط ${ends.left} و${ends.right}. قطعتك ${name} فيها ${match}، فتوضع على الطرف ${end === 'left' ? 'الأيسر' : 'الأيمن'}.${why.ar}`,
        waitFor,
        focus: () => registry.union([`dom-${tileId}`, `dom-${onto.tile.id}`]),
        run,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setMatch(demoMatch);
        setSelected(null);
        setResult(null);
      },
      teardown: () => {
        setMatch(saved.match);
        setSelected(saved.selected);
        setResult(saved.result);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: 'Play all your tiles first. Each tile must match a number at an open end of the line; the winner scores the pips left with rivals.',
          textAr: 'تخلّص من كل قطعك أولاً. يجب أن يطابق رقم القطعة أحد طرفي الخط المفتوحين، ويكسب الفائز نقاط القطع الباقية مع خصمه.',
          focus: () => registry.union(['dom-line', ...round.hands[0].map((t) => `dom-${t.id}`)]),
          readMs: 4200,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Keep tiles with different numbers so you can always follow, and watch which numbers your rival passes on.',
          textAr: 'احتفظ بقطع بأرقام مختلفة لتجد دائماً ما يناسب، وراقب الأرقام التي يمرّر عليها خصمك.',
        },
      ],
    };
  }, [difficulty, playTile, registry, result, selected]);

  return (
    <ArcadeShell
      game="dominoes"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={() => newGame()}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          {match.scores.map((s, p) => (
            <HudChip
              key={p}
              skin={skin}
              icon={p === 0 ? 'person' : 'hardware-chip-outline'}
              label={name(p)}
              value={s}
              highlight={match.phase === 'play' && r.current === p}
            />
          ))}
          <HudChip skin={skin} icon="flag-outline" value={`${L('to', 'حتى')} ${TARGET_SCORE}`} />
        </>
      }
      controls={
        <View style={styles.row}>
          {[2, 4].map((n) => (
            <ArcadeButton
              key={n}
              skin={skin}
              label={n === 2 ? L('1 AI', 'خصم واحد') : L('3 AI', '3 خصوم')}
              icon={n === 2 ? 'person-outline' : 'people-outline'}
              variant="secondary"
              active={players === n}
              onPress={() => {
                if (players === n) return;
                setPlayers(n);
                newGame(n);
              }}
            />
          ))}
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
          <Celebrator
            // Remounts when a demo starts or ends, so swapping matches is no new domino.
            key={demoActive ? 'demo' : 'game'}
            token={match.dominoes}
            celebrate={celebrate}
            label={L('Domino!', 'دومينو!')}
          />
          <Table
            registry={registry}
            width={width}
            height={height}
            skin={skin}
            match={match}
            status={status}
            selected={selected}
            shake={shakeToken}
            names={names}
            onTile={onTile}
            onEnd={playTile}
            onNextRound={nextRound}
            L={L}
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

/* --------------------------------- Table --------------------------------- */

const OPP_H = 38;

const Table = memo(function Table({
  width,
  height,
  skin,
  match,
  status,
  selected,
  shake,
  names,
  onTile,
  onEnd,
  onNextRound,
  L,
  registry,
}: {
  width: number;
  height: number;
  skin: ArcadeSkin;
  match: Match;
  status: string;
  selected: number | null;
  shake: { id: number; n: number };
  names: string[];
  onTile: (t: Tile) => void;
  onEnd: (tileId: number, end: End) => void;
  onNextRound: () => void;
  L: (en: string, ar: string) => string;
  /** Finds tiles for demo spotlights. */
  registry: ViewRegistry;
}) {
  const r = match.round;
  const colors = useMemo(() => tileColors(skin), [skin]);
  const hand = r.hands[0];
  // Hand tiles stand upright: unit wide, two units tall
  const handUnit = Math.max(
    14,
    Math.min(30, Math.floor((width - 50) / 7) - 4, Math.floor(height * 0.11))
  );
  const handH = handUnit * 2 + 20;
  const statusH = 22;
  const lineW = width - 16;
  const lineH = Math.max(40, height - OPP_H - handH - statusH - 32);
  const capacity = match.players === 2 ? 14 : 28;
  const laid = useMemo(() => layoutLine(r.line, lineW, lineH, capacity), [r.line, lineW, lineH, capacity]);

  const selectedTile = selected !== null ? hand.find((t) => t.id === selected) : undefined;
  const ends = lineEnds(r.line);
  const openerTile = r.hands.flat().find((t) => t.id === r.opener);
  const openerIsDouble = !!openerTile && openerTile.a === openerTile.b;

  return (
    <View style={{ width, height }}>
      {/* Opponents */}
      <View style={[styles.oppRow, { height: OPP_H }]}>
        {r.hands.slice(1).map((h, i) => {
          const p = i + 1;
          const active = match.phase === 'play' && r.current === p;
          return (
            <View
              key={p}
              style={[
                styles.opp,
                {
                  backgroundColor: active ? skin.accent : skin.surface,
                  borderColor: active ? skin.accent : skin.border,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[styles.oppName, { color: active ? '#FFFFFF' : skin.text }]}
              >
                {names[p]}
              </Text>
              <View style={styles.backs}>
                {h.map((t) => (
                  <View
                    key={t.id}
                    style={[
                      styles.back,
                      {
                        backgroundColor: active ? '#FFFFFF' : skin.accent,
                        borderColor: active ? skin.accentDark : skin.accentDark,
                      },
                    ]}
                  />
                ))}
              </View>
              {match.passedBy === p && <PassBadge token={match.passToken} skin={skin} L={L} />}
            </View>
          );
        })}
      </View>

      {/* Line of play */}
      <View
        ref={registry.tag('dom-line')}
        collapsable={false}
        style={[
          styles.felt,
          {
            height: lineH + 16,
            backgroundColor: skin.surfaceAlt,
            borderColor: skin.border,
          },
        ]}
      >
        <View style={{ width: lineW, height: lineH }}>
          {laid.tiles.map((t) => (
            <LineTile
              key={t.id}
              t={t}
              unit={laid.unit}
              colors={colors}
              fresh={t.id === r.lastPlayed}
              register={registry.tag(`dom-${t.id}`)}
            />
          ))}
          {r.line.length === 0 && match.phase === 'play' && (
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              <Text style={[styles.hint, { color: skin.textMuted }]}>
                {r.current === 0
                  ? openerIsDouble
                    ? L('Open with your highest double', 'ابدأ بأعلى دبل لديك')
                    : L('Open with your heaviest tile', 'ابدأ بأثقل قطعة لديك')
                  : `${names[r.current]} ${L('opens', 'يبدأ')}`}
              </Text>
            </View>
          )}
        </View>
        {selectedTile && ends && (
          <View style={styles.endChoice}>
            <ArcadeButton
              skin={skin}
              icon="arrow-back"
              label={`${L('Left', 'اليسار')} ${ends.left}`}
              onPress={() => onEnd(selectedTile.id, 'left')}
            />
            <ArcadeButton
              skin={skin}
              icon="arrow-forward"
              label={`${L('Right', 'اليمين')} ${ends.right}`}
              onPress={() => onEnd(selectedTile.id, 'right')}
            />
          </View>
        )}
        {match.phase === 'roundOver' && match.outcome && (
          <RoundCard
            skin={skin}
            match={match}
            names={names}
            onNext={onNextRound}
            L={L}
          />
        )}
      </View>

      {/* Status */}
      <View style={[styles.center, { height: statusH, marginTop: 4 }]}>
        <Text numberOfLines={1} style={[styles.status, { color: skin.text }]}>
          {status}
        </Text>
      </View>

      {/* Your hand */}
      <View
        style={[
          styles.hand,
          { height: handH, backgroundColor: skin.surface, borderColor: skin.border },
        ]}
      >
        {hand.map((t) => (
          <HandTile
            key={t.id}
            tile={t}
            unit={handUnit}
            colors={colors}
            selected={selected === t.id}
            accent={skin.accent}
            shakeN={shake.id === t.id ? shake.n : 0}
            onPress={onTile}
            register={registry.tag(`dom-${t.id}`)}
          />
        ))}
        {hand.length === 0 && (
          <Text style={[styles.hint, { color: skin.textMuted }]}>{L('Empty hand!', 'يدك فارغة!')}</Text>
        )}
      </View>
    </View>
  );
});

function RoundCard({
  skin,
  match,
  names,
  onNext,
  L,
}: {
  skin: ArcadeSkin;
  match: Match;
  names: string[];
  onNext: () => void;
  L: (en: string, ar: string) => string;
}) {
  const o = match.outcome!;
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }).start();
  }, [pop]);
  const matchOver = Math.max(...match.scores) >= TARGET_SCORE;
  const title =
    o.winner === null
      ? L('Blocked: a tie, no points', 'مغلقة: تعادل بلا نقاط')
      : o.winner === 0
        ? o.blocked
          ? L('Blocked: you have the fewest pips', 'مغلقة: نقاطك الأقل')
          : L('You dominoed!', 'دومينو! فزت بالجولة')
        : `${names[o.winner]} ${o.blocked ? L('wins the block', 'يفوز بالإغلاق') : L('dominoed', 'أنهى قطعه')}`;
  return (
    <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: 'rgba(0,0,0,0.25)' }]}>
      <Animated.View
        style={[
          styles.roundCard,
          {
            backgroundColor: skin.surface,
            borderColor: skin.border,
            opacity: pop,
            transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
          },
        ]}
      >
        <Text style={[styles.roundTitle, { color: skin.text }]}>{title}</Text>
        {o.winner !== null && (
          <Text style={[styles.roundPoints, { color: skin.accent }]}>+{o.points}</Text>
        )}
        <Text style={[styles.roundScores, { color: skin.textMuted }]}>
          {match.scores.map((s, p) => `${names[p]} ${s} (${handPips(match.round.hands[p])})`).join('  ·  ')}
        </Text>
        {!matchOver && (
          <ArcadeButton skin={skin} icon="play" label={L('Next round', 'الجولة التالية')} onPress={onNext} />
        )}
      </Animated.View>
    </View>
  );
}

function PassBadge({
  token,
  skin,
  L,
}: {
  token: number;
  skin: ArcadeSkin;
  L: (en: string, ar: string) => string;
}) {
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    fade.setValue(1);
    Animated.sequence([
      Animated.delay(900),
      Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [fade, token]);
  return (
    <Animated.View style={[styles.passBadge, { backgroundColor: skin.danger, opacity: fade }]}>
      <Text style={styles.passText}>{L('Pass', 'تمرير')}</Text>
    </Animated.View>
  );
}

/* --------------------------------- Tiles --------------------------------- */

const PIP_SPOTS: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function Half({ value, unit, pip, rotate }: { value: number; unit: number; pip: string; rotate: boolean }) {
  const d = Math.max(2, unit * 0.19);
  const step = unit / 3.4;
  const origin = (unit - step * 2) / 2;
  return (
    <View style={{ width: unit, height: unit }}>
      {PIP_SPOTS[value].map((spot) => {
        let col = spot % 3;
        let row = Math.floor(spot / 3);
        // Sixes read across the long side of the tile
        if (rotate) [col, row] = [row, col];
        return (
          <View
            key={spot}
            style={{
              position: 'absolute',
              left: origin + col * step - d / 2,
              top: origin + row * step - d / 2,
              width: d,
              height: d,
              borderRadius: d / 2,
              backgroundColor: pip,
            }}
          />
        );
      })}
    </View>
  );
}

function DominoFace({
  first,
  second,
  unit,
  horizontal,
  colors,
}: {
  first: number;
  second: number;
  unit: number;
  horizontal: boolean;
  colors: { face: string; pip: string; edge: string };
}) {
  return (
    <View
      style={[
        styles.domino,
        {
          flexDirection: horizontal ? 'row' : 'column',
          width: horizontal ? unit * 2 : unit,
          height: horizontal ? unit : unit * 2,
          backgroundColor: colors.face,
          borderColor: colors.edge,
          borderRadius: Math.max(3, unit * 0.16),
        },
      ]}
    >
      <Half value={first} unit={unit - 2} pip={colors.pip} rotate={horizontal} />
      <View
        style={
          horizontal
            ? { width: 1, height: unit * 0.7, alignSelf: 'center', backgroundColor: colors.pip, opacity: 0.35 }
            : { height: 1, width: unit * 0.7, alignSelf: 'center', backgroundColor: colors.pip, opacity: 0.35 }
        }
      />
      <Half value={second} unit={unit - 2} pip={colors.pip} rotate={horizontal} />
    </View>
  );
}

const LineTile = memo(function LineTile({
  t,
  unit,
  colors,
  fresh,
  register,
}: {
  t: LaidTile;
  unit: number;
  colors: { face: string; pip: string; edge: string };
  fresh: boolean;
  /** Callback ref (demo spotlights). */
  register?: (el: ViewHandle | null) => void;
}) {
  const [pos] = useState(() => new Animated.ValueXY({ x: t.x, y: t.y }));
  const [pop] = useState(() => new Animated.Value(fresh ? 0 : 1));
  useEffect(() => {
    Animated.timing(pos, { toValue: { x: t.x, y: t.y }, duration: 220, useNativeDriver: true }).start();
  }, [pos, t.x, t.y]);
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
  }, [pop]);
  return (
    <Animated.View
      ref={register}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        opacity: pop,
        transform: [
          { translateX: pos.x },
          { translateY: pos.y },
          { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [1.4, 1] }) },
        ],
      }}
    >
      <DominoFace first={t.first} second={t.second} unit={unit} horizontal={t.horizontal} colors={colors} />
    </Animated.View>
  );
});

const HandTile = memo(function HandTile({
  tile,
  unit,
  colors,
  selected,
  accent,
  shakeN,
  onPress,
  register,
}: {
  tile: Tile;
  unit: number;
  colors: { face: string; pip: string; edge: string };
  selected: boolean;
  accent: string;
  shakeN: number;
  onPress: (t: Tile) => void;
  /** Callback ref (demo spotlights). */
  register?: (el: ViewHandle | null) => void;
}) {
  const [lift] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(lift, { toValue: selected ? 1 : 0, friction: 6, useNativeDriver: true }).start();
  }, [lift, selected]);
  useEffect(() => {
    if (!shakeN) return;
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 50, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 70, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 1, duration: 70, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  }, [shake, shakeN]);
  return (
    <Pressable ref={register} onPress={() => onPress(tile)} hitSlop={4}>
      <Animated.View
        style={[
          styles.handTile,
          {
            borderColor: selected ? accent : 'transparent',
            borderRadius: Math.max(4, unit * 0.2),
            transform: [
              { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
              { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] }) },
            ],
          },
        ]}
      >
        <DominoFace first={tile.a} second={tile.b} unit={unit} horizontal={false} colors={colors} />
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  center: { alignItems: 'center', justifyContent: 'center' },
  oppRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  opp: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    overflow: 'hidden',
  },
  oppName: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
  backs: { flexDirection: 'row', gap: 2, flexShrink: 1, overflow: 'hidden' },
  back: { width: 7, height: 14, borderRadius: 2, borderWidth: 1 },
  passBadge: {
    position: 'absolute',
    right: 4,
    top: 4,
    bottom: 4,
    paddingHorizontal: 8,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
  },
  passText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  felt: {
    borderRadius: RADIUS.md,
    borderWidth: 2,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...SHADOWS.soft,
  },
  hint: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  status: { fontSize: 13, fontWeight: '800' },
  endChoice: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    flexDirection: 'row',
    gap: 8,
  },
  hand: {
    marginTop: 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  handTile: { borderWidth: 2, padding: 0 },
  domino: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 0,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 1.5,
    elevation: 2,
  },
  roundCard: {
    width: '86%',
    maxWidth: 340,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
    gap: 8,
    alignItems: 'stretch',
    ...SHADOWS.card,
  },
  roundTitle: { fontSize: 17, fontWeight: '900', textAlign: 'center' },
  roundPoints: { fontSize: 26, fontWeight: '900', textAlign: 'center' },
  roundScores: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
});
