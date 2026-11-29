import React, { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  Path,
  Pattern,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { MotifBackground } from './MotifBackground';
import type { ExtraGameId } from '../games/registry';

/**
 * Decorative, non-interactive backdrops for each game mode.
 *
 * Every layer is tinted from the equipped skin's colors, so all skins get a
 * matching background. Drawn as a single static SVG (plus one slow
 * native-driver float on Hearts), kept at low opacity so the game UI on top
 * stays readable.
 */

export type GameBackgroundVariant = 'solitaire' | 'sudoku' | 'crossword' | 'hearts';

interface GameBackgroundProps {
  game: GameBackgroundVariant | ExtraGameId;
  /** Skin accent color, used for motifs. */
  accent: string;
  /** Secondary skin color (slot border, grid border, black square, accent dark). */
  detail: string;
  /** Screen base color, used to tell light and dark skins apart. */
  baseColor: string;
}

export function isDarkColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

/** Small deterministic PRNG so scattered motifs stay put between renders. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// Suit glyphs drawn in a 20x20 box.
const HEART_PATH =
  'M10 18 C10 18 1 12 1 6.5 C1 3.5 3.3 1.5 6 1.5 C7.8 1.5 9.2 2.5 10 4 C10.8 2.5 12.2 1.5 14 1.5 C16.7 1.5 19 3.5 19 6.5 C19 12 10 18 10 18 Z';
const DIAMOND_PATH = 'M10 1 L18 10 L10 19 L2 10 Z';
const SPADE_PATH =
  'M10 1 C10 1 2 8 2 12 C2 14.5 4 16 6 16 C7.6 16 8.8 15.2 9.3 14.2 L8 19 L12 19 L10.7 14.2 C11.2 15.2 12.4 16 14 16 C16 16 18 14.5 18 12 C18 8 10 1 10 1 Z';

function Club({ fill }: { fill: string }) {
  return (
    <G fill={fill}>
      <Circle cx={10} cy={5.5} r={4} />
      <Circle cx={5.5} cy={11.5} r={4} />
      <Circle cx={14.5} cy={11.5} r={4} />
      <Path d="M9 12 L8 19 L12 19 L11 12 Z" />
    </G>
  );
}

/* ---------------------------------- Solitaire ---------------------------------- */
/* Card-table felt: lit center with darker rim, stitched rail, tiled suit pips.   */

function SolitaireLayer({ w, h, accent, detail, dark }: LayerProps) {
  const pip = dark ? accent : detail;
  const pipOpacity = dark ? 0.1 : 0.12;
  return (
    <Svg width={w} height={h}>
      <Defs>
        <RadialGradient id="solVignette" cx="50%" cy="45%" rx="75%" ry="70%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={dark ? 0.06 : 0.35} />
          <Stop offset="0.65" stopColor="#FFFFFF" stopOpacity={0} />
          <Stop offset="1" stopColor="#000000" stopOpacity={dark ? 0.35 : 0.1} />
        </RadialGradient>
        <Pattern id="solPips" patternUnits="userSpaceOnUse" width={88} height={88}>
          <G opacity={pipOpacity}>
            <G transform="translate(8 8) scale(0.7)">
              <Path d={SPADE_PATH} fill={pip} />
            </G>
            <G transform="translate(52 8) scale(0.7)">
              <Path d={HEART_PATH} fill={accent} />
            </G>
            <G transform="translate(8 52) scale(0.7)">
              <Path d={DIAMOND_PATH} fill={accent} />
            </G>
            <G transform="translate(52 52) scale(0.7)">
              <Club fill={pip} />
            </G>
          </G>
        </Pattern>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill="url(#solPips)" />
      <Rect x={0} y={0} width={w} height={h} fill="url(#solVignette)" />
      {/* Stitched felt rail */}
      <Rect
        x={10}
        y={10}
        width={Math.max(0, w - 20)}
        height={Math.max(0, h - 20)}
        rx={28}
        fill="none"
        stroke={dark ? accent : detail}
        strokeOpacity={dark ? 0.35 : 0.55}
        strokeWidth={1.5}
        strokeDasharray="6 6"
      />
    </Svg>
  );
}

/* ----------------------------------- Sudoku ----------------------------------- */
/* Graph paper: fine cells with heavier 3x3 box lines, faint oversized digits.   */

function SudokuLayer({ w, h, accent, detail, dark }: LayerProps) {
  const cell = 22;
  const box = cell * 3;
  const digits = useMemo(() => {
    const rand = seeded(7);
    const count = Math.max(6, Math.round((w * h) / 60000));
    return Array.from({ length: count }, (_, i) => ({
      d: String(1 + Math.floor(rand() * 9)),
      x: rand() * w,
      y: 80 + rand() * Math.max(0, h - 80),
      size: 70 + rand() * 80,
      rot: -18 + rand() * 36,
      key: i,
    }));
  }, [w, h]);

  const line = dark ? accent : detail;
  return (
    <Svg width={w} height={h}>
      <Defs>
        <Pattern id="sudMinor" patternUnits="userSpaceOnUse" width={cell} height={cell}>
          <Path
            d={`M ${cell} 0 L 0 0 0 ${cell}`}
            fill="none"
            stroke={line}
            strokeOpacity={dark ? 0.1 : 0.08}
            strokeWidth={1}
          />
        </Pattern>
        <Pattern id="sudMajor" patternUnits="userSpaceOnUse" width={box} height={box}>
          <Path
            d={`M ${box} 0 L 0 0 0 ${box}`}
            fill="none"
            stroke={line}
            strokeOpacity={dark ? 0.2 : 0.16}
            strokeWidth={2}
          />
        </Pattern>
        <RadialGradient id="sudGlowA" cx="0%" cy="0%" r="70%">
          <Stop offset="0" stopColor={accent} stopOpacity={dark ? 0.22 : 0.14} />
          <Stop offset="1" stopColor={accent} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="sudGlowB" cx="100%" cy="100%" r="70%">
          <Stop offset="0" stopColor={accent} stopOpacity={dark ? 0.18 : 0.12} />
          <Stop offset="1" stopColor={accent} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill="url(#sudGlowA)" />
      <Rect x={0} y={0} width={w} height={h} fill="url(#sudGlowB)" />
      <Rect x={0} y={0} width={w} height={h} fill="url(#sudMinor)" />
      <Rect x={0} y={0} width={w} height={h} fill="url(#sudMajor)" />
      {digits.map((g) => (
        <SvgText
          key={g.key}
          x={g.x}
          y={g.y}
          fontSize={g.size}
          fontWeight="800"
          fontFamily="sans-serif"
          fill={accent}
          opacity={dark ? 0.08 : 0.06}
          textAnchor="middle"
          transform={`rotate(${g.rot} ${g.x} ${g.y})`}
        >
          {g.d}
        </SvgText>
      ))}
    </Svg>
  );
}

/* --------------------------------- Crossword --------------------------------- */
/* Newsprint: halftone dots, with crossword-block clusters fading from corners. */

// '#' black square, '.' empty white square, letter = white square with letter, ' ' nothing.
const CW_CLUSTER = ['#W.#', 'O#.P', 'R.#L', 'D#.A', '  #Y'];

function CrosswordCluster({
  x,
  y,
  size,
  flip,
  ink,
  paper,
  opacity,
}: {
  x: number;
  y: number;
  size: number;
  flip: boolean;
  ink: string;
  paper: string;
  opacity: number;
}) {
  const rows = flip ? [...CW_CLUSTER].reverse() : CW_CLUSTER;
  const cols = rows[0].length;
  const transform = flip ? `translate(${x + cols * size} ${y}) scale(-1 1)` : `translate(${x} ${y})`;
  return (
    <G opacity={opacity} transform={transform}>
      {rows.map((row, r) =>
        row.split('').map((ch, c) => {
          if (ch === ' ') return null;
          const cx = c * size;
          const cy = r * size;
          const black = ch === '#';
          return (
            <G key={`${r}-${c}`}>
              <Rect
                x={cx}
                y={cy}
                width={size}
                height={size}
                fill={black ? ink : paper}
                stroke={ink}
                strokeWidth={1.5}
              />
              {!black && ch !== '.' && (
                <SvgText
                  x={cx + size / 2}
                  y={cy + size * 0.7}
                  fontSize={size * 0.55}
                  fontWeight="700"
                  fontFamily="sans-serif"
                  fill={ink}
                  textAnchor="middle"
                  // Un-mirror letters in flipped clusters
                  transform={flip ? `translate(${2 * (cx + size / 2)} 0) scale(-1 1)` : undefined}
                >
                  {ch}
                </SvgText>
              )}
            </G>
          );
        })
      )}
    </G>
  );
}

function CrosswordLayer({ w, h, accent, detail, dark }: LayerProps) {
  const ink = dark ? accent : detail;
  const paper = dark ? 'transparent' : '#FFFFFF';
  const size = 30;
  return (
    <Svg width={w} height={h}>
      <Defs>
        <Pattern id="cwDots" patternUnits="userSpaceOnUse" width={12} height={12}>
          <Circle cx={3} cy={3} r={1.2} fill={ink} fillOpacity={dark ? 0.14 : 0.1} />
          <Circle cx={9} cy={9} r={1.2} fill={ink} fillOpacity={dark ? 0.14 : 0.1} />
        </Pattern>
        <RadialGradient id="cwWash" cx="50%" cy="50%" rx="60%" ry="55%">
          <Stop offset="0" stopColor={dark ? '#000000' : '#FFFFFF'} stopOpacity={dark ? 0.25 : 0.7} />
          <Stop offset="1" stopColor={dark ? '#000000' : '#FFFFFF'} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill="url(#cwDots)" />
      {/* Clears the dots behind the grid in the middle */}
      <Rect x={0} y={0} width={w} height={h} fill="url(#cwWash)" />
      {/* Accent column rule, like a newspaper page */}
      <Line x1={18} y1={0} x2={18} y2={h} stroke={accent} strokeOpacity={0.18} strokeWidth={2} />
      <Line
        x1={w - 18}
        y1={0}
        x2={w - 18}
        y2={h}
        stroke={accent}
        strokeOpacity={0.18}
        strokeWidth={2}
      />
      <CrosswordCluster
        x={w - size * 4 + size * 0.6}
        y={-size * 0.4}
        size={size}
        flip={false}
        ink={ink}
        paper={paper}
        opacity={dark ? 0.16 : 0.12}
      />
      <CrosswordCluster
        x={-size * 0.6}
        y={h - size * 5 + size * 0.4}
        size={size}
        flip
        ink={ink}
        paper={paper}
        opacity={dark ? 0.16 : 0.12}
      />
    </Svg>
  );
}

/* ----------------------------------- Hearts ----------------------------------- */
/* Warm glow with scattered hearts; one layer drifts slowly up and down.        */

function useHeartScatter(w: number, h: number, seed: number, count: number) {
  return useMemo(() => {
    const rand = seeded(seed);
    return Array.from({ length: count }, (_, i) => ({
      x: rand() * w,
      y: rand() * h,
      scale: 0.9 + rand() * 2.4,
      rot: -28 + rand() * 56,
      opacity: 0.05 + rand() * 0.08,
      key: i,
    }));
  }, [w, h, seed, count]);
}

function HeartsField({
  w,
  h,
  color,
  seed,
  count,
  strokeOnly,
}: {
  w: number;
  h: number;
  color: string;
  seed: number;
  count: number;
  strokeOnly?: boolean;
}) {
  const hearts = useHeartScatter(w, h, seed, count);
  return (
    <Svg width={w} height={h}>
      {hearts.map((p) => (
        <G
          key={p.key}
          opacity={p.opacity}
          transform={`translate(${p.x} ${p.y}) rotate(${p.rot}) scale(${p.scale}) translate(-10 -10)`}
        >
          <Path
            d={HEART_PATH}
            fill={strokeOnly ? 'none' : color}
            stroke={strokeOnly ? color : 'none'}
            strokeWidth={strokeOnly ? 1.4 : 0}
          />
        </G>
      ))}
    </Svg>
  );
}

function HeartsLayer({ w, h, accent, detail, dark }: LayerProps) {
  const [drift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 6000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 6000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [drift]);

  const translateY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -14] });

  return (
    <>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="hrtGlow" cx="50%" cy="48%" rx="65%" ry="55%">
            <Stop offset="0" stopColor={accent} stopOpacity={dark ? 0.28 : 0.16} />
            <Stop offset="0.7" stopColor={accent} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="hrtEdge" cx="50%" cy="50%" rx="75%" ry="70%">
            <Stop offset="0.6" stopColor={detail} stopOpacity={0} />
            <Stop offset="1" stopColor={detail} stopOpacity={dark ? 0.35 : 0.12} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill="url(#hrtEdge)" />
        <Rect x={0} y={0} width={w} height={h} fill="url(#hrtGlow)" />
      </Svg>
      <View style={StyleSheet.absoluteFill}>
        <HeartsField w={w} h={h} color={accent} seed={11} count={10} strokeOnly />
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY }] }]}>
        <HeartsField w={w} h={h} color={accent} seed={23} count={14} />
      </Animated.View>
    </>
  );
}

/* ------------------------------------ Root ------------------------------------ */

interface LayerProps {
  w: number;
  h: number;
  accent: string;
  detail: string;
  dark: boolean;
}

function GameBackgroundBase({ game, accent, detail, baseColor }: GameBackgroundProps) {
  const { width, height } = useWindowDimensions();
  const dark = isDarkColor(baseColor);
  const props: LayerProps = { w: width, h: height, accent, detail, dark };

  return (
    <View pointerEvents="none" style={styles.root}>
      {game === 'solitaire' && <SolitaireLayer {...props} />}
      {game === 'sudoku' && <SudokuLayer {...props} />}
      {game === 'crossword' && <CrosswordLayer {...props} />}
      {game === 'hearts' && <HeartsLayer {...props} />}
      {game !== 'solitaire' &&
        game !== 'sudoku' &&
        game !== 'crossword' &&
        game !== 'hearts' && <MotifBackground game={game} {...props} />}
    </View>
  );
}

export const GameBackground = memo(GameBackgroundBase);

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
});
