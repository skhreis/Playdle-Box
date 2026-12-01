import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArcadeButton,
  ArcadeResult,
  ArcadeShell,
  HudChip,
  useGameTimer,
} from '../../components/ArcadeShell';
import { formatTime } from '../../components/GameHeader';
import { useArcadeSkin } from '../../hooks/useArcadeSkin';
import { useLocalText } from '../../hooks/useLocalText';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import type { ArcadeSkin } from '../../data/extraSkins';
import { RADIUS, SHADOWS } from '../../theme';
import { DemoScript, useViewRegistry, ViewRegistry } from '../../components/GameDemo';
import { useLatest, useStableCallback } from '../words/useLatest';
import { planWordBalloonsDemo, wordBalloonsDemoDeal } from './demo';
import {
  BALLOON_COUNT,
  BalloonRound,
  isSolved,
  pickBalloonWord,
  WordLength,
  wrongCount,
} from './engine';

function balloonColors(skin: ArcadeSkin): string[] {
  return [skin.accent, skin.pieceB, skin.success, skin.accentDark, skin.danger, skin.pieceA];
}

/* -------------------------------- Balloons -------------------------------- */

const Balloon = memo(function Balloon({
  color,
  width,
  popped,
  phase,
  stringColor,
}: {
  color: string;
  width: number;
  popped: boolean;
  phase: number;
  stringColor: string;
}) {
  const bodyH = width * 1.2;
  const stringH = width * 0.7;
  const totalH = bodyH + stringH;
  const [bob] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(popped ? 1 : 0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(phase * 180),
        Animated.timing(bob, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bob, phase]);

  useEffect(() => {
    if (!popped) {
      pop.setValue(0);
      return;
    }
    Animated.timing(pop, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [pop, popped]);

  const w = width;
  const knotY = bodyH;
  return (
    <View style={{ width: w, height: totalH }}>
      <Animated.View
        style={{
          width: w,
          height: totalH,
          opacity: pop.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [
            { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -w * 0.08] }) },
            { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) },
          ],
        }}
      >
        <Svg width={w} height={totalH}>
          <Path
            d={`M ${w / 2} ${knotY} q ${-w * 0.12} ${stringH * 0.35} 0 ${stringH * 0.6} t 0 ${stringH * 0.4}`}
            stroke={stringColor}
            strokeWidth={1.5}
            fill="none"
          />
          <Path
            d={`M ${w / 2 - w * 0.08} ${knotY + w * 0.07} L ${w / 2 + w * 0.08} ${knotY + w * 0.07} L ${w / 2} ${knotY - 2} Z`}
            fill={color}
          />
          <Ellipse cx={w / 2} cy={bodyH / 2} rx={w / 2 - 1} ry={bodyH / 2 - 1} fill={color} />
          <Ellipse
            cx={w * 0.34}
            cy={bodyH * 0.3}
            rx={w * 0.1}
            ry={bodyH * 0.14}
            fill="#FFFFFF"
            fillOpacity={0.45}
          />
        </Svg>
      </Animated.View>
      {/* Pop burst ring */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.burst,
          {
            left: w * 0.1,
            top: bodyH / 2 - w * 0.4,
            width: w * 0.8,
            height: w * 0.8,
            borderRadius: w * 0.4,
            borderColor: color,
            opacity: pop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.9, 0] }),
            transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.9] }) }],
          },
        ]}
      />
    </View>
  );
});

/* ------------------------------- Word tiles ------------------------------- */

const LetterTile = memo(function LetterTile({
  letter,
  revealed,
  missed,
  size,
  skin,
}: {
  letter: string;
  revealed: boolean;
  /** Shown after a loss, in the danger colour. */
  missed: boolean;
  size: number;
  skin: ArcadeSkin;
}) {
  const show = revealed || missed;
  const [flip] = useState(() => new Animated.Value(show ? 1 : 0));
  useEffect(() => {
    if (!show) {
      flip.setValue(0);
      return;
    }
    Animated.spring(flip, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start();
  }, [flip, show]);

  return (
    <View style={{ width: size, height: size * 1.15 }}>
      {/* Blank back */}
      <Animated.View
        style={[
          styles.tile,
          {
            backgroundColor: skin.surface,
            borderColor: skin.border,
            opacity: flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] }),
            transform: [
              { perspective: 400 },
              { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) },
            ],
          },
        ]}
      >
        <View style={[styles.blank, { backgroundColor: skin.textMuted }]} />
      </Animated.View>
      {/* Letter face */}
      <Animated.View
        style={[
          styles.tile,
          {
            backgroundColor: missed ? skin.surfaceAlt : skin.accent,
            borderColor: missed ? skin.danger : skin.accentDark,
            opacity: flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] }),
            transform: [
              { perspective: 400 },
              { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['-180deg', '0deg'] }) },
            ],
          },
        ]}
      >
        <Text
          style={[
            styles.tileText,
            { fontSize: Math.floor(size * 0.55), color: missed ? skin.danger : '#FFFFFF' },
          ]}
        >
          {letter}
        </Text>
      </Animated.View>
    </View>
  );
});

/* --------------------------------- Board --------------------------------- */

interface BoardProps {
  round: BalloonRound;
  guessed: string[];
  lost: boolean;
  width: number;
  height: number;
  skin: ArcadeSkin;
  category: string;
  categoryLabel: string;
  registry: ViewRegistry;
}

const BalloonBoard = memo(function BalloonBoard({
  round,
  guessed,
  lost,
  width,
  height,
  skin,
  category,
  categoryLabel,
  registry,
}: BoardProps) {
  const set = useMemo(() => new Set(guessed), [guessed]);
  const misses = wrongCount(round.word, set);
  const colors = useMemo(() => balloonColors(skin), [skin]);
  const len = round.word.length;

  const tagH = 30;
  const tile = Math.max(
    18,
    Math.min(48, Math.floor((width - 16) / len) - 6, Math.floor(height * 0.2))
  );
  const wordH = tile * 1.15 + 12;
  const balloonAreaH = height - tagH - wordH - 16;
  const balloonW = Math.max(
    18,
    Math.min(Math.floor((width - 16) / BALLOON_COUNT) - 8, Math.floor(balloonAreaH / 1.9), 70)
  );

  return (
    <View ref={registry.tag('board')} collapsable={false} style={[styles.board, { width, height }]}>
      <LinearGradient
        colors={skin.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.tag, { height: tagH - 4 }]}
      >
        <Text style={styles.tagLabel}>{categoryLabel}</Text>
        <Text style={styles.tagText}>{category}</Text>
      </LinearGradient>

      <View ref={registry.tag('balloons')} collapsable={false} style={[styles.balloonRow, { height: balloonAreaH }]}>
        {colors.slice(0, BALLOON_COUNT).map((c, i) => (
          <Balloon
            key={i}
            color={c}
            width={balloonW}
            // Balloons pop from the right.
            popped={i >= BALLOON_COUNT - misses}
            phase={i}
            stringColor={skin.textMuted}
          />
        ))}
      </View>

      <View
        ref={registry.tag('word')}
        collapsable={false}
        style={[styles.wordRow, { gap: Math.max(3, Math.floor(tile * 0.12)) }]}
      >
        {round.word.split('').map((ch, i) => (
          <LetterTile
            key={`${round.word}-${i}`}
            letter={ch}
            revealed={set.has(ch)}
            missed={lost && !set.has(ch)}
            size={tile}
            skin={skin}
          />
        ))}
      </View>
    </View>
  );
});

/* -------------------------------- Keyboard -------------------------------- */

const QWERTY = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const ALPHA6 = ['ABCDEF', 'GHIJKL', 'MNOPQR', 'STUVWX', 'YZ'];

const Key = memo(function Key({
  letter,
  state,
  disabled,
  skin,
  onPress,
}: {
  letter: string;
  state: 'idle' | 'hit' | 'miss';
  disabled: boolean;
  skin: ArcadeSkin;
  onPress: (l: string) => void;
}) {
  const bg = state === 'hit' ? skin.success : state === 'miss' ? skin.surfaceAlt : skin.surface;
  const fg = state === 'hit' ? '#FFFFFF' : state === 'miss' ? skin.textMuted : skin.text;
  return (
    <Pressable
      onPress={() => onPress(letter)}
      disabled={disabled || state !== 'idle'}
      style={({ pressed }) => [
        styles.key,
        {
          backgroundColor: bg,
          borderColor: state === 'hit' ? skin.success : skin.border,
          opacity: state === 'miss' ? 0.55 : 1,
        },
        pressed && { transform: [{ scale: 0.92 }] },
      ]}
    >
      <Text style={[styles.keyText, { color: fg }]}>{letter}</Text>
    </Pressable>
  );
});

const Keyboard = memo(function Keyboard({
  word,
  guessed,
  locked,
  compact,
  skin,
  onGuess,
  registry,
}: {
  word: string;
  guessed: string[];
  locked: boolean;
  compact: boolean;
  skin: ArcadeSkin;
  onGuess: (l: string) => void;
  registry: ViewRegistry;
}) {
  const rows = compact ? ALPHA6 : QWERTY;
  const cols = compact ? 6 : 10;
  return (
    <View style={styles.keyboard}>
      {rows.map((row) => {
        const pad = compact ? cols - row.length : 0;
        return (
          <View key={row} style={styles.keyRow}>
            {row.split('').map((l) => (
              <View
                key={l}
                ref={registry.tag(`key:${l}`)}
                collapsable={false}
                style={compact ? styles.keyCellFixed : styles.keyCell}
              >
                <Key
                  letter={l}
                  state={!guessed.includes(l) ? 'idle' : word.includes(l) ? 'hit' : 'miss'}
                  disabled={locked}
                  skin={skin}
                  onPress={onGuess}
                />
              </View>
            ))}
            {Array.from({ length: pad }, (_, i) => (
              <View key={`pad${i}`} style={styles.keyCellFixed} />
            ))}
          </View>
        );
      })}
    </View>
  );
});

/* --------------------------------- Screen --------------------------------- */

export default function WordBalloonsScreen() {
  const skin = useArcadeSkin('word_balloons');
  const L = useLocalText();
  const { language } = useLanguage();
  const { triggerHaptic } = usePlayer();
  const { width: winW, height: winH } = useWindowDimensions();
  const landscape = winW > winH;

  const [length, setLength] = useState<WordLength>('medium');
  const [recent, setRecent] = useState<string[]>([]);
  const [round, setRound] = useState<BalloonRound>(() => pickBalloonWord('medium', []));
  const [guessed, setGuessed] = useState<string[]>([]);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [roundKey, setRoundKey] = useState(0);
  const [result, setResult] = useState<ArcadeResult | null>(null);
  const [demoActive, setDemoActive] = useState(false);
  const seconds = useGameTimer(result === null && !demoActive, roundKey);
  const registry = useViewRegistry();
  const latestRound = useLatest(round);

  const startRound = (len: WordLength) => {
    const nextRecent = [round.word, ...recent].slice(0, 12);
    setRecent(nextRecent);
    setRound(pickBalloonWord(len, nextRecent));
    setGuessed([]);
    setResult(null);
    setRoundKey((k) => k + 1);
  };
  const newGame = () => {
    // Leaving a round before it ends breaks the streak.
    if (!result && guessed.length > 0) setStreak(0);
    startRound(length);
  };

  const guessedSet = useMemo(() => new Set(guessed), [guessed]);
  const misses = wrongCount(round.word, guessedSet);
  const lost = result?.outcome === 'loss';

  const onGuess = useStableCallback((letter: string) => {
    if (result || guessed.includes(letter)) return;
    const next = [...guessed, letter];
    setGuessed(next);
    const set = new Set(next);
    const hit = round.word.includes(letter);
    triggerHaptic(hit ? 'light' : 'medium');
    if (hit && isSolved(round.word, set)) {
      const s = streak + 1;
      setStreak(s);
      setBest((b) => Math.max(b, s));
      const m = wrongCount(round.word, set);
      setResult({
        outcome: 'win',
        title: m === 0 ? L('Perfect!', 'ممتاز!') : undefined,
        subtitle: L(`You saved ${BALLOON_COUNT - m} balloons`, `أنقذت ${BALLOON_COUNT - m} بالونات`),
        timeSec: seconds,
        score: (BALLOON_COUNT - m) * 10 + round.word.length * 5,
        stats: [
          { label: L('Word', 'الكلمة'), value: round.word },
          { label: L('Misses', 'الأخطاء'), value: String(m) },
          { label: L('Streak', 'السلسلة'), value: String(s) },
        ],
      });
    } else if (!hit && wrongCount(round.word, set) >= BALLOON_COUNT) {
      setStreak(0);
      setResult({
        outcome: 'loss',
        title: L('All balloons popped', 'انفجرت كل البالونات'),
        subtitle: L(`The word was ${round.word}`, `الكلمة كانت ${round.word}`),
        timeSec: seconds,
        stats: [
          { label: L('Found', 'المكتشفة'), value: `${round.word.split('').filter((c) => set.has(c)).length}/${round.word.length}` },
          { label: L('Best streak', 'أفضل سلسلة'), value: String(Math.max(best, streak)) },
        ],
      });
    }
  });

  const category = language === 'ar' ? round.themeAr : round.themeEn;

  // "Watch a demo": a fixed word, one right guess, one wrong, one right.
  const buildDemo = useCallback((): DemoScript | null => {
    const deal = wordBalloonsDemoDeal();
    const plan = planWordBalloonsDemo(deal);
    if (plan.length === 0) return null;
    const saved = { round, guessed, result, streak };

    let rightSoFar = 0;
    const moveSteps = plan.map((g) => {
      const l = g.letter;
      const firstHit = g.hit && rightSoFar++ === 0;
      return {
        titleEn: g.hit ? (firstHit ? 'Guess a letter' : 'Another hit') : 'A wrong guess',
        titleAr: g.hit ? (firstHit ? 'خمّن حرفاً' : 'إصابة أخرى') : 'تخمين خاطئ',
        textEn: g.hit
          ? firstHit
            ? `Tap ${l}. It is in the word, so every ${l} shows up in place. Vowels make great first guesses.`
            : `${l} fits too. Each right letter fills more of the word; reveal them all to win.`
          : `${l} is not in the word, so one balloon pops. If all ${BALLOON_COUNT} pop, the round is lost.`,
        textAr: g.hit
          ? firstHit
            ? `المس ${l}. الحرف موجود في الكلمة، فيظهر كل ${l} في مكانه. أحرف العلة تخمين أول ممتاز.`
            : `${l} موجود أيضاً. كل حرف صحيح يكمل جزءاً من الكلمة، واكشفها كلها لتفوز.`
          : `${l} ليس في الكلمة، فينفجر بالون واحد. وإذا انفجرت البالونات الـ${BALLOON_COUNT} كلها خسرت الجولة.`,
        focus: () => registry.union([`key:${l}`, g.hit ? 'word' : 'balloons']),
        run: () => {
          if (latestRound.current !== deal) return;
          onGuess(l);
        },
        afterMs: 1300,
      };
    });

    return {
      setup: () => {
        setDemoActive(true);
        setRound(deal);
        setGuessed([]);
        setResult(null);
      },
      teardown: () => {
        setRound(saved.round);
        setGuessed(saved.guessed);
        setResult(saved.result);
        setStreak(saved.streak);
        setDemoActive(false);
      },
      steps: [
        {
          titleEn: 'The goal',
          titleAr: 'الهدف',
          textEn: `Guess the hidden word letter by letter before the balloons run out. The category, ${deal.themeEn}, is your clue.`,
          textAr: `خمّن الكلمة المخفية حرفاً بعد حرف قبل أن تنفد البالونات. الفئة (${deal.themeAr}) هي دليلك.`,
          focus: () => registry.rect('board'),
          readMs: 4000,
        },
        ...moveSteps,
        {
          titleEn: 'Your turn',
          titleAr: 'دورك الآن',
          textEn: 'Start with vowels and common letters like E, A, R, S and T, and keep the category in mind.',
          textAr: 'ابدأ بأحرف العلة والأحرف الشائعة مثل E وA وR وS وT، وتذكّر الفئة دائماً.',
        },
      ],
    };
  }, [guessed, latestRound, onGuess, registry, result, round, streak]);

  return (
    <ArcadeShell
      game="word_balloons"
      demo={buildDemo}
      roundKey={roundKey}
      onNewGame={newGame}
      result={result}
      hud={
        <>
          <HudChip skin={skin} icon="time-outline" value={formatTime(seconds)} />
          <HudChip skin={skin} icon="balloon-outline" value={`${BALLOON_COUNT - misses}/${BALLOON_COUNT}`} />
          <HudChip
            skin={skin}
            icon="flame"
            label={L('Streak', 'السلسلة')}
            value={streak}
            highlight={streak >= 3}
          />
        </>
      }
      controls={
        <>
          <Keyboard
            word={round.word}
            guessed={guessed}
            locked={result !== null}
            compact={landscape}
            skin={skin}
            onGuess={onGuess}
            registry={registry}
          />
          <View style={styles.buttonRow}>
            {(
              [
                ['short', L('Short', 'قصيرة')],
                ['medium', L('Medium', 'متوسطة')],
                ['long', L('Long', 'طويلة')],
              ] as [WordLength, string][]
            ).map(([k, label]) => (
              <ArcadeButton
                key={k}
                skin={skin}
                variant="secondary"
                active={length === k}
                label={label}
                onPress={() => {
                  if (k === length) return;
                  if (!result && guessed.length > 0) setStreak(0);
                  setLength(k);
                  startRound(k);
                }}
              />
            ))}
          </View>
        </>
      }
    >
      {({ width, height }) => (
        <BalloonBoard
          round={round}
          guessed={guessed}
          lost={lost}
          width={width}
          height={height}
          skin={skin}
          category={category}
          categoryLabel={L('Category', 'الفئة')}
          registry={registry}
        />
      )}
    </ArcadeShell>
  );
}

const styles = StyleSheet.create({
  board: { alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: RADIUS.full,
  },
  tagLabel: { color: '#FFFFFF', fontSize: 11, fontWeight: '700', opacity: 0.85 },
  tagText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900', letterSpacing: 0.5 },
  balloonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  burst: { position: 'absolute', borderWidth: 3 },
  wordRow: { flexDirection: 'row', justifyContent: 'center', paddingBottom: 6 },
  tile: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    borderRadius: RADIUS.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backfaceVisibility: 'hidden',
    ...SHADOWS.soft,
  },
  blank: { position: 'absolute', bottom: '18%', width: '50%', height: 3, borderRadius: 2 },
  tileText: { fontWeight: '900' },
  keyboard: { gap: 5 },
  keyRow: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  keyCell: { flex: 1, maxWidth: 40 },
  keyCellFixed: { flex: 1 },
  key: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.soft,
  },
  keyText: { fontSize: 16, fontWeight: '900' },
  buttonRow: { flexDirection: 'row', gap: 6 },
});
