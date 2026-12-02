import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  Path,
  Pattern,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import type { ExtraGameId } from '../games/registry';

/**
 * Themed backdrops for the extra games. Each game gets its own motif drawn in
 * the equipped skin's colours at low opacity, over a soft centre glow, so the
 * board on top stays readable. Only Word Balloons animates (one slow
 * native-driver drift); everything else is a single static SVG.
 */

interface MotifProps {
  w: number;
  h: number;
  accent: string;
  detail: string;
  dark: boolean;
}

export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function scatter(seed: number, count: number, w: number, h: number) {
  const rand = seeded(seed);
  return Array.from({ length: count }, (_, i) => ({
    key: i,
    x: rand() * w,
    y: rand() * h,
    s: rand(),
    r: rand(),
  }));
}

/** Count of scattered items scaled to the screen area. */
function density(w: number, h: number, per100k: number, min = 6) {
  return Math.max(min, Math.round(((w * h) / 100000) * per100k));
}

const SPADE =
  'M10 1 C10 1 2 8 2 12 C2 14.5 4 16 6 16 C7.6 16 8.8 15.2 9.3 14.2 L8 19 L12 19 L10.7 14.2 C11.2 15.2 12.4 16 14 16 C16 16 18 14.5 18 12 C18 8 10 1 10 1 Z';

/* ---------------------------------- Motifs ---------------------------------- */

function Web({ cx, cy, radius, color, opacity }: { cx: number; cy: number; radius: number; color: string; opacity: number }) {
  const spokes = 10;
  const rings = 6;
  const pt = (i: number, r: number) => {
    const a = (i / spokes) * Math.PI * 2;
    return `${cx + Math.cos(a) * r},${cy + Math.sin(a) * r}`;
  };
  return (
    <G opacity={opacity}>
      {Array.from({ length: spokes }, (_, i) => (
        <Line key={`s${i}`} x1={cx} y1={cy} x2={cx + Math.cos((i / spokes) * Math.PI * 2) * radius} y2={cy + Math.sin((i / spokes) * Math.PI * 2) * radius} stroke={color} strokeWidth={1.2} />
      ))}
      {Array.from({ length: rings }, (_, k) => {
        const r = (radius / rings) * (k + 1);
        const pts = Array.from({ length: spokes + 1 }, (_, i) => pt(i % spokes, r)).join(' ');
        return <Polygon key={`r${k}`} points={pts} fill="none" stroke={color} strokeWidth={1} />;
      })}
    </G>
  );
}

function MotifSvg({ game, w, h, accent, detail, dark }: MotifProps & { game: ExtraGameId }) {
  const ink = dark ? accent : detail;
  const low = dark ? 0.16 : 0.1;
  const mid = dark ? 0.22 : 0.14;

  switch (game) {
    case 'spider':
      return (
        <>
          <Web cx={w} cy={0} radius={Math.min(w, h) * 0.55} color={ink} opacity={mid} />
          <Web cx={0} cy={h} radius={Math.min(w, h) * 0.45} color={ink} opacity={low} />
          <Line x1={w * 0.78} y1={0} x2={w * 0.78} y2={h * 0.22} stroke={ink} strokeOpacity={mid} strokeWidth={1} />
          <G opacity={mid + 0.06} transform={`translate(${w * 0.78} ${h * 0.22})`}>
            <Ellipse cx={0} cy={6} rx={6} ry={8} fill={ink} />
            <Circle cx={0} cy={-4} r={4} fill={ink} />
            {[-1, 1].map((side) =>
              [0, 1, 2, 3].map((k) => (
                <Path key={`${side}${k}`} d={`M0 ${2 + k * 3} q ${side * 8} ${-6 + k * 3} ${side * 14} ${2 + k * 4}`} stroke={ink} strokeWidth={1.4} fill="none" />
              ))
            )}
          </G>
        </>
      );

    case 'freecell':
      return (
        <>
          <Defs>
            <Pattern id="fcCells" patternUnits="userSpaceOnUse" width={64} height={84}>
              <Rect x={8} y={8} width={46} height={66} rx={7} fill="none" stroke={ink} strokeOpacity={low} strokeWidth={1.5} strokeDasharray="5 5" />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill="url(#fcCells)" />
        </>
      );

    case 'pyramid': {
      const size = 56;
      const rows = Math.ceil(h / (size * 0.866)) + 1;
      const cols = Math.ceil(w / size) + 2;
      const tris: React.ReactNode[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = -1; c < cols; c++) {
          const x = c * size + (r % 2 ? size / 2 : 0);
          const y = r * size * 0.866;
          tris.push(
            <Polygon key={`${r}-${c}`} points={`${x},${y + size * 0.866} ${x + size / 2},${y} ${x + size},${y + size * 0.866}`} fill="none" stroke={ink} strokeOpacity={low * 0.8} strokeWidth={1} />
          );
        }
      }
      return (
        <>
          {tris}
          <Polygon points={`${w * 0.1},${h} ${w * 0.5},${h * 0.62} ${w * 0.9},${h}`} fill={accent} fillOpacity={dark ? 0.12 : 0.07} />
        </>
      );
    }

    case 'tripeaks': {
      const peak = (x: number, height: number) => `${x - w * 0.28},${h} ${x},${h - height} ${x + w * 0.28},${h}`;
      return (
        <>
          <Polygon points={peak(w * 0.2, h * 0.3)} fill={accent} fillOpacity={dark ? 0.12 : 0.07} />
          <Polygon points={peak(w * 0.5, h * 0.42)} fill={accent} fillOpacity={dark ? 0.16 : 0.1} />
          <Polygon points={peak(w * 0.8, h * 0.3)} fill={accent} fillOpacity={dark ? 0.12 : 0.07} />
          {[0.2, 0.5, 0.8].map((fx, i) => {
            const ht = i === 1 ? h * 0.42 : h * 0.3;
            return <Polygon key={fx} points={`${w * fx - 18},${h - ht + 26} ${w * fx},${h - ht} ${w * fx + 18},${h - ht + 26}`} fill={dark ? '#FFFFFF' : '#FFFFFF'} fillOpacity={dark ? 0.12 : 0.7} />;
          })}
          {scatter(5, 10, w, h * 0.45).map((p) => (
            <Circle key={p.key} cx={p.x} cy={p.y} r={1 + p.s * 2} fill={ink} fillOpacity={low} />
          ))}
        </>
      );
    }

    case 'crazy_eights':
      return (
        <>
          {scatter(8, density(w, h, 3), w, h).map((p) => (
            <SvgText key={p.key} x={p.x} y={p.y} fontSize={60 + p.s * 90} fontWeight="900" fontFamily="sans-serif" fill={p.r > 0.5 ? accent : ink} opacity={low} textAnchor="middle" transform={`rotate(${-30 + p.r * 60} ${p.x} ${p.y})`}>
              8
            </SvgText>
          ))}
        </>
      );

    case 'spades':
      return (
        <>
          <Defs>
            <Pattern id="spPips" patternUnits="userSpaceOnUse" width={70} height={70}>
              <G transform="translate(10 10) scale(0.8)" opacity={low}>
                <Path d={SPADE} fill={ink} />
              </G>
              <G transform="translate(45 45) scale(0.55)" opacity={low * 0.8}>
                <Path d={SPADE} fill={accent} />
              </G>
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill="url(#spPips)" />
        </>
      );

    case 'gin_rummy':
      return (
        <>
          <Defs>
            <Pattern id="ginArgyle" patternUnits="userSpaceOnUse" width={60} height={80}>
              <Polygon points="30,0 60,40 30,80 0,40" fill={accent} fillOpacity={dark ? 0.08 : 0.05} />
              <Line x1={0} y1={0} x2={60} y2={80} stroke={ink} strokeOpacity={low} strokeDasharray="3 5" />
              <Line x1={60} y1={0} x2={0} y2={80} stroke={ink} strokeOpacity={low} strokeDasharray="3 5" />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill="url(#ginArgyle)" />
        </>
      );

    case 'minesweeper':
      return (
        <>
          <Defs>
            <Pattern id="msGrid" patternUnits="userSpaceOnUse" width={34} height={34}>
              <Rect x={1} y={1} width={32} height={32} rx={4} fill="none" stroke={ink} strokeOpacity={low} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill="url(#msGrid)" />
          {scatter(13, density(w, h, 2.5), w, h).map((p) =>
            p.r > 0.5 ? (
              <G key={p.key} opacity={mid} transform={`translate(${p.x} ${p.y}) scale(${0.8 + p.s})`}>
                <Line x1={-12} y1={0} x2={12} y2={0} stroke={ink} strokeWidth={2} />
                <Line x1={0} y1={-12} x2={0} y2={12} stroke={ink} strokeWidth={2} />
                <Line x1={-8} y1={-8} x2={8} y2={8} stroke={ink} strokeWidth={2} />
                <Line x1={-8} y1={8} x2={8} y2={-8} stroke={ink} strokeWidth={2} />
                <Circle cx={0} cy={0} r={7} fill={ink} />
              </G>
            ) : (
              <G key={p.key} opacity={mid} transform={`translate(${p.x} ${p.y}) scale(${0.8 + p.s})`}>
                <Line x1={0} y1={-12} x2={0} y2={12} stroke={ink} strokeWidth={2} />
                <Polygon points="0,-12 12,-7 0,-2" fill={accent} />
                <Rect x={-6} y={11} width={12} height={3} fill={ink} />
              </G>
            )
          )}
        </>
      );

    case 'nonogram': {
      const cell = 14;
      const rand = seeded(21);
      const blocks: React.ReactNode[] = [];
      const cluster = (ox: number, oy: number, n: number, id: string) => {
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (rand() > 0.55) {
              blocks.push(<Rect key={`${id}${r}-${c}`} x={ox + c * cell} y={oy + r * cell} width={cell - 2} height={cell - 2} rx={2} fill={rand() > 0.3 ? ink : accent} fillOpacity={mid} />);
            }
          }
        }
      };
      cluster(w - cell * 10 - 8, 8, 10, 'a');
      cluster(8, h - cell * 10 - 8, 10, 'b');
      return (
        <>
          <Defs>
            <Pattern id="ngGrid" patternUnits="userSpaceOnUse" width={cell} height={cell}>
              <Rect x={0} y={0} width={cell} height={cell} fill="none" stroke={ink} strokeOpacity={low * 0.6} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill="url(#ngGrid)" />
          {blocks}
        </>
      );
    }

    case 'killer_sudoku': {
      const rand = seeded(31);
      const cell = 30;
      const cages = Array.from({ length: density(w, h, 3) }, (_, i) => {
        const cw = 1 + Math.floor(rand() * 3);
        const chh = 1 + Math.floor(rand() * 2);
        const x = Math.floor((rand() * w) / cell) * cell;
        const y = Math.floor((rand() * h) / cell) * cell;
        const sum = 3 + Math.floor(rand() * 20);
        return { i, x, y, cw: cw * cell, ch: chh * cell, sum };
      });
      return (
        <>
          <Defs>
            <Pattern id="ksGrid" patternUnits="userSpaceOnUse" width={cell} height={cell}>
              <Rect x={0} y={0} width={cell} height={cell} fill="none" stroke={ink} strokeOpacity={low * 0.7} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill="url(#ksGrid)" />
          {cages.map((c) => (
            <G key={c.i}>
              <Rect x={c.x + 3} y={c.y + 3} width={c.cw - 6} height={c.ch - 6} fill="none" stroke={accent} strokeOpacity={mid + 0.06} strokeDasharray="4 3" strokeWidth={1.5} />
              <SvgText x={c.x + 6} y={c.y + 14} fontSize={9} fontWeight="700" fontFamily="sans-serif" fill={accent} opacity={mid + 0.1}>
                {c.sum}
              </SvgText>
            </G>
          ))}
        </>
      );
    }

    case 'math_cages':
      return (
        <>
          {scatter(41, density(w, h, 4), w, h).map((p) => (
            <SvgText key={p.key} x={p.x} y={p.y} fontSize={40 + p.s * 60} fontWeight="800" fontFamily="sans-serif" fill={p.r > 0.6 ? accent : ink} opacity={low} textAnchor="middle" transform={`rotate(${-20 + p.r * 40} ${p.x} ${p.y})`}>
              {['+', '−', '×', '÷'][Math.floor(p.r * 4) % 4]}
            </SvgText>
          ))}
        </>
      );

    case 'merge_tiles':
      return (
        <>
          {scatter(51, density(w, h, 4), w, h).map((p) => {
            const size = 34 + p.s * 46;
            return (
              <G key={p.key} transform={`translate(${p.x} ${p.y}) rotate(${-15 + p.r * 30})`}>
                <Rect x={-size / 2} y={-size / 2} width={size} height={size} rx={size * 0.18} fill={p.r > 0.5 ? accent : ink} fillOpacity={low * (0.6 + p.s)} />
              </G>
            );
          })}
        </>
      );

    case 'light_switch':
      return (
        <>
          <Defs>
            <RadialGradient id="lsBulb" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={accent} stopOpacity={dark ? 0.55 : 0.4} />
              <Stop offset="1" stopColor={accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          {scatter(61, density(w, h, 3), w, h).map((p) => {
            const r = 18 + p.s * 40;
            return (
              <G key={p.key}>
                <Circle cx={p.x} cy={p.y} r={r * 2} fill="url(#lsBulb)" opacity={p.r > 0.4 ? 1 : 0.4} />
                <Circle cx={p.x} cy={p.y} r={r * 0.35} fill={accent} fillOpacity={p.r > 0.4 ? mid + 0.1 : low} />
              </G>
            );
          })}
        </>
      );

    case 'pipe_link': {
      const rand = seeded(71);
      const paths = Array.from({ length: 6 }, (_, i) => {
        let x = rand() * w;
        let y = rand() * h;
        let d = `M ${x} ${y}`;
        const step = 46;
        for (let k = 0; k < 10; k++) {
          const dir = Math.floor(rand() * 4);
          const nx = x + (dir === 0 ? step : dir === 1 ? -step : 0);
          const ny = y + (dir === 2 ? step : dir === 3 ? -step : 0);
          d += ` Q ${x} ${ny} ${nx} ${ny}`;
          x = nx;
          y = ny;
        }
        return { i, d, color: i % 2 ? accent : ink };
      });
      return (
        <>
          {paths.map((p) => (
            <Path key={p.i} d={p.d} stroke={p.color} strokeOpacity={mid} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
        </>
      );
    }

    case 'word_search': {
      const letters = 'PLAYWORDFINDSEARCHGAMEFUN';
      return (
        <>
          {scatter(81, density(w, h, 6, 20), w, h).map((p, i) => (
            <SvgText key={p.key} x={p.x} y={p.y} fontSize={18 + p.s * 26} fontWeight="800" fontFamily="sans-serif" fill={p.r > 0.7 ? accent : ink} opacity={low} textAnchor="middle">
              {letters[i % letters.length]}
            </SvgText>
          ))}
          <Rect x={w * 0.08} y={h * 0.12} width={w * 0.5} height={30} rx={15} fill="none" stroke={accent} strokeOpacity={mid} strokeWidth={2} transform={`rotate(-12 ${w * 0.3} ${h * 0.12})`} />
          <Rect x={w * 0.45} y={h * 0.82} width={w * 0.45} height={30} rx={15} fill="none" stroke={accent} strokeOpacity={mid} strokeWidth={2} transform={`rotate(8 ${w * 0.65} ${h * 0.82})`} />
        </>
      );
    }

    case 'word_wheel': {
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.max(w, h) * 0.7;
      return (
        <>
          {[0.25, 0.45, 0.65, 0.85, 1.05].map((k) => (
            <Circle key={k} cx={cx} cy={cy} r={R * k * 0.6} fill="none" stroke={ink} strokeOpacity={low} strokeWidth={k * 3} />
          ))}
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return <Line key={i} x1={cx} y1={cy} x2={cx + Math.cos(a) * R} y2={cy + Math.sin(a) * R} stroke={i % 2 ? accent : ink} strokeOpacity={low * 0.8} strokeWidth={1.5} />;
          })}
        </>
      );
    }

    case 'word_balloons':
      // Drawn by BalloonDrift below (animated).
      return null;

    case 'mahjong':
      return (
        <>
          {scatter(91, density(w, h, 3.5), w, h).map((p) => {
            const tw = 30 + p.s * 18;
            const th = tw * 1.3;
            return (
              <G key={p.key} transform={`translate(${p.x} ${p.y}) rotate(${-25 + p.r * 50})`} opacity={mid}>
                <Rect x={-tw / 2 + 3} y={-th / 2 + 4} width={tw} height={th} rx={5} fill={ink} fillOpacity={0.5} />
                <Rect x={-tw / 2} y={-th / 2} width={tw} height={th} rx={5} fill={dark ? '#1F2937' : '#FFFFFF'} stroke={ink} strokeWidth={1.5} />
                <Circle cx={0} cy={0} r={tw * 0.22} fill="none" stroke={accent} strokeWidth={2} />
              </G>
            );
          })}
        </>
      );

    case 'checkers':
      return (
        <>
          <Defs>
            <Pattern id="ckBoard" patternUnits="userSpaceOnUse" width={96} height={96}>
              <Rect x={0} y={0} width={48} height={48} fill={ink} fillOpacity={low * 0.9} />
              <Rect x={48} y={48} width={48} height={48} fill={ink} fillOpacity={low * 0.9} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill="url(#ckBoard)" />
          {scatter(101, 6, w, h).map((p) => (
            <G key={p.key} opacity={mid + 0.06}>
              <Circle cx={p.x} cy={p.y + 3} r={18} fill="#000000" fillOpacity={0.2} />
              <Circle cx={p.x} cy={p.y} r={18} fill={p.r > 0.5 ? accent : detail} />
              <Circle cx={p.x} cy={p.y} r={12} fill="none" stroke="#FFFFFF" strokeOpacity={0.5} strokeWidth={2} />
            </G>
          ))}
        </>
      );

    case 'reversi':
      return (
        <>
          {scatter(111, density(w, h, 4), w, h).map((p) => {
            const r = 14 + p.s * 22;
            return (
              <G key={p.key} opacity={mid + 0.04}>
                <Circle cx={p.x} cy={p.y + 3} r={r} fill="#000000" fillOpacity={0.18} />
                <Circle cx={p.x} cy={p.y} r={r} fill={p.r > 0.5 ? '#111827' : '#F9FAFB'} stroke={ink} strokeOpacity={0.4} />
              </G>
            );
          })}
        </>
      );

    case 'dominoes': {
      const pip = (cx: number, cy: number, n: number, s: number, color: string, id: string) => {
        const o = s * 0.28;
        const spots: [number, number][][] = [
          [],
          [[0, 0]],
          [[-o, -o], [o, o]],
          [[-o, -o], [0, 0], [o, o]],
          [[-o, -o], [o, -o], [-o, o], [o, o]],
          [[-o, -o], [o, -o], [0, 0], [-o, o], [o, o]],
          [[-o, -o], [o, -o], [-o, 0], [o, 0], [-o, o], [o, o]],
        ];
        return spots[n].map(([dx, dy], k) => <Circle key={`${id}${k}`} cx={cx + dx} cy={cy + dy} r={s * 0.08} fill={color} />);
      };
      return (
        <>
          {scatter(121, density(w, h, 3), w, h).map((p) => {
            const s = 26 + p.s * 14;
            const a = Math.floor(p.r * 7);
            const b = Math.floor(p.s * 7);
            return (
              <G key={p.key} transform={`translate(${p.x} ${p.y}) rotate(${-40 + p.r * 80})`} opacity={mid + 0.04}>
                <Rect x={-s} y={-s / 2} width={s * 2} height={s} rx={5} fill={dark ? '#F8FAFC' : '#FFFFFF'} stroke={ink} strokeWidth={1.5} />
                <Line x1={0} y1={-s / 2 + 4} x2={0} y2={s / 2 - 4} stroke={ink} strokeWidth={1.5} />
                {pip(-s / 2, 0, a, s, '#1C1917', `a${p.key}`)}
                {pip(s / 2, 0, b, s, '#1C1917', `b${p.key}`)}
              </G>
            );
          })}
        </>
      );
    }
  }
}

/** Slowly bobbing balloons for Word Balloons. */
function BalloonDrift({ w, h, accent, detail, dark }: MotifProps) {
  const [drift] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 5000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 5000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [drift]);
  const translateY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });
  const balloons = useMemo(() => scatter(131, density(w, h, 3.5), w, h), [w, h]);
  const colors = [accent, detail, '#F59E0B', '#10B981', '#6366F1'];

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY }] }]}>
      <Svg width={w} height={h}>
        {balloons.map((p, i) => {
          const r = 16 + p.s * 18;
          const c = colors[i % colors.length];
          return (
            <G key={p.key} opacity={dark ? 0.24 : 0.16}>
              <Path d={`M ${p.x} ${p.y + r * 1.2} q ${-8} ${r * 0.8} 0 ${r * 1.8}`} stroke={c} strokeWidth={1.2} fill="none" />
              <Ellipse cx={p.x} cy={p.y} rx={r} ry={r * 1.2} fill={c} />
              <Polygon points={`${p.x - 4},${p.y + r * 1.25} ${p.x + 4},${p.y + r * 1.25} ${p.x},${p.y + r * 1.15}`} fill={c} />
              <Ellipse cx={p.x - r * 0.35} cy={p.y - r * 0.4} rx={r * 0.18} ry={r * 0.3} fill="#FFFFFF" fillOpacity={0.6} />
            </G>
          );
        })}
      </Svg>
    </Animated.View>
  );
}

export function MotifBackground({ game, ...props }: MotifProps & { game: ExtraGameId }) {
  const { w, h, accent, dark } = props;
  const id = `mb_${game}`;
  return (
    <>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`${id}_glow`} cx="50%" cy="45%" rx="70%" ry="60%">
            <Stop offset="0" stopColor={accent} stopOpacity={dark ? 0.22 : 0.12} />
            <Stop offset="0.75" stopColor={accent} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}_edge`} cx="50%" cy="50%" rx="75%" ry="70%">
            <Stop offset="0.6" stopColor="#000000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={dark ? 0.35 : 0.06} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}_glow)`} />
        <MotifSvg game={game} {...props} />
        <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}_edge)`} />
      </Svg>
      {game === 'word_balloons' && (
        <View style={StyleSheet.absoluteFill}>
          <BalloonDrift {...props} />
        </View>
      )}
    </>
  );
}
