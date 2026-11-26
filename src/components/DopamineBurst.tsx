import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS, SHADOWS } from '../theme';

export interface DopamineEvent {
  id: number;
  label: string;
  color?: string;
}

interface DopamineBurstProps {
  event: DopamineEvent | null;
}

const PARTICLE_COLORS = ['#F59E0B', '#10B981', '#6366F1', '#F43F5E', '#06B6D4', '#FBBF24'];

export function DopamineBurst({ event }: DopamineBurstProps) {
  if (!event) return null;
  return <DopamineBurstInner key={event.id} event={event} />;
}

function DopamineBurstInner({ event }: { event: DopamineEvent }) {
  const [progress] = useState(() => new Animated.Value(0));
  const [badgeScale] = useState(() => new Animated.Value(0.4));
  const [badgeOpacity] = useState(() => new Animated.Value(0));

  const particles = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const angle = (i / 14) * Math.PI * 2 + (i % 2 === 0 ? 0.12 : -0.12);
        const dist = 54 + (i % 3) * 26;
        return {
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist - 14,
          size: i % 2 === 0 ? 8 : 6,
          color: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
          rotate: `${(i % 2 === 0 ? 1 : -1) * 140}deg`,
        };
      }),
    []
  );

  useEffect(() => {
    Animated.parallel([
      Animated.timing(progress, {
        toValue: 1,
        duration: 850,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.parallel([
          Animated.spring(badgeScale, {
            toValue: 1,
            friction: 5,
            tension: 160,
            useNativeDriver: true,
          }),
          Animated.timing(badgeOpacity, {
            toValue: 1,
            duration: 140,
            useNativeDriver: true,
          }),
        ]),
        Animated.delay(520),
        Animated.timing(badgeOpacity, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [badgeOpacity, badgeScale, progress]);

  const badgeTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [12, -26],
  });

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={styles.centerAnchor}>
        {particles.map((p, idx) => {
          const tx = progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, p.dx],
          });
          const ty = progress.interpolate({
            inputRange: [0, 0.7, 1],
            outputRange: [0, p.dy, p.dy + 18],
          });
          const opacity = progress.interpolate({
            inputRange: [0, 0.2, 0.75, 1],
            outputRange: [0, 1, 0.9, 0],
          });
          const scale = progress.interpolate({
            inputRange: [0, 0.3, 1],
            outputRange: [0.3, 1.15, 0.2],
          });
          const rot = progress.interpolate({
            inputRange: [0, 1],
            outputRange: ['0deg', p.rotate],
          });

          return (
            <Animated.View
              key={idx}
              style={[
                styles.particle,
                {
                  width: p.size,
                  height: p.size,
                  backgroundColor: p.color,
                  opacity,
                  transform: [
                    { translateX: tx },
                    { translateY: ty },
                    { scale },
                    { rotate: rot },
                  ],
                },
              ]}
            />
          );
        })}

        <Animated.View
          style={[
            styles.badge,
            {
              backgroundColor: event.color ?? COLORS.primary,
              opacity: badgeOpacity,
              transform: [{ translateY: badgeTranslateY }, { scale: badgeScale }],
            },
          ]}
        >
          <Text style={styles.badgeText}>{event.label}</Text>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  centerAnchor: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  particle: {
    position: 'absolute',
    borderRadius: 3,
  },
  badge: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    ...SHADOWS.card,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
});
