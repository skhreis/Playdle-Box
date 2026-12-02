import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLanguage } from '../context/LanguageContext';
import { usePlayer } from '../context/PlayerContext';
import { TUTORIALS } from '../data/tutorials';
import type { AnyGameId } from '../games/registry';
import { RADIUS, SHADOWS } from '../theme';

const SEEN_KEY = 'playbox_tutorials_seen_v1';

/** Games whose tutorial has been seen, loaded once per app launch. */
let seenCache: Promise<Set<string>> | null = null;
function loadSeen(): Promise<Set<string>> {
  if (!seenCache) {
    seenCache = AsyncStorage.getItem(SEEN_KEY)
      .then((raw) => new Set<string>(raw ? (JSON.parse(raw) as string[]) : []))
      .catch(() => new Set<string>());
  }
  return seenCache;
}
function markSeen(game: string) {
  loadSeen().then((seen) => {
    if (seen.has(game)) return;
    seen.add(game);
    AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...seen])).catch(() => {});
  });
}

/**
 * How-to-play state for one game: opens by itself the first time the game is
 * played (and must be read through once), and on demand from the "?" button.
 */
export function useTutorial(game: AnyGameId | undefined) {
  const [visible, setVisible] = useState(false);
  const [firstRun, setFirstRun] = useState(false);

  useEffect(() => {
    if (!game || TUTORIALS[game].length === 0) return;
    let alive = true;
    loadSeen().then((seen) => {
      if (alive && !seen.has(game)) {
        setFirstRun(true);
        setVisible(true);
      }
    });
    return () => {
      alive = false;
    };
  }, [game]);

  const open = useCallback(() => {
    setFirstRun(false);
    setVisible(true);
  }, []);
  const close = useCallback(() => {
    setVisible(false);
    if (game) markSeen(game);
  }, [game]);

  return { visible, firstRun, open, close };
}

interface Props {
  game: AnyGameId;
  title: string;
  accent: string;
  visible: boolean;
  /** First automatic showing: the player reads through it (no skipping). */
  firstRun: boolean;
  onClose: () => void;
  /** Shows a "Watch the video" link that opens the game's how-to-play clip. */
  onWatchVideo?: () => void;
}

export function TutorialModal({ game, title, accent, visible, firstRun, onClose, onWatchVideo }: Props) {
  const { language, isRTL } = useLanguage();
  const { activeTheme: theme, triggerHaptic } = usePlayer();
  const steps = TUTORIALS[game];
  const [index, setIndex] = useState(0);
  const [shownFor, setShownFor] = useState(visible);
  // Every time the popup opens, start again from the first step.
  if (visible !== shownFor) {
    setShownFor(visible);
    if (visible) setIndex(0);
  }

  if (steps.length === 0) return null;
  const ar = language === 'ar';
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;
  const go = (delta: number) => {
    const next = Math.max(0, Math.min(steps.length - 1, index + delta));
    if (next !== index) {
      triggerHaptic('light');
      setIndex(next);
    }
  };
  // Arrows point the way the steps move on screen, so they swap in Arabic.
  const backIcon = isRTL ? 'chevron-forward' : 'chevron-back';
  const nextIcon = isRTL ? 'chevron-back' : 'chevron-forward';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={firstRun && !last ? () => go(1) : onClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.head, isRTL && styles.rowReverse]}>
            <Text style={[styles.kicker, { color: theme.textSecondary }]} numberOfLines={1}>
              {ar ? `طريقة اللعب · ${title}` : `How to play · ${title}`}
            </Text>
            {!firstRun && (
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={ar ? 'إغلاق' : 'Close'}
              >
                <Ionicons name="close" size={22} color={theme.textSecondary} />
              </Pressable>
            )}
          </View>

          <View style={[styles.iconWrap, { backgroundColor: `${accent}22` }]}>
            <Ionicons name={step.icon} size={34} color={accent} />
          </View>
          <Text style={[styles.stepTitle, { color: theme.text }]}>
            {ar ? step.titleAr : step.titleEn}
          </Text>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            {ar ? step.bodyAr : step.bodyEn}
          </Text>

          <View style={[styles.nav, isRTL && styles.rowReverse]}>
            <Pressable
              onPress={() => go(-1)}
              disabled={index === 0}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={ar ? 'السابق' : 'Previous'}
              style={({ pressed }) => [
                styles.arrow,
                { borderColor: theme.border, opacity: index === 0 ? 0.3 : pressed ? 0.6 : 1 },
              ]}
            >
              <Ionicons name={backIcon} size={22} color={theme.text} />
            </Pressable>

            <View style={[styles.dots, isRTL && styles.rowReverse]}>
              {steps.map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    { backgroundColor: i === index ? accent : theme.border },
                    i === index && styles.dotActive,
                  ]}
                />
              ))}
            </View>

            {last ? (
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.play,
                  { backgroundColor: accent },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.playText}>{ar ? 'هيا نلعب' : "Let's play"}</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => go(1)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={ar ? 'التالي' : 'Next'}
                style={({ pressed }) => [
                  styles.arrow,
                  styles.arrowNext,
                  { backgroundColor: accent, borderColor: accent },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Ionicons name={nextIcon} size={22} color="#FFFFFF" />
              </Pressable>
            )}
          </View>

          {onWatchVideo && (
            <Pressable
              onPress={() => {
                onClose();
                onWatchVideo();
              }}
              hitSlop={6}
              accessibilityRole="button"
              style={[styles.videoLink, { borderColor: accent }, isRTL && styles.rowReverse]}
            >
              <Ionicons name="play-circle" size={18} color={accent} />
              <Text style={[styles.videoLinkText, { color: accent }]}>
                {ar ? 'شاهد الفيديو' : 'Watch the video'}
              </Text>
            </Pressable>
          )}

          {!firstRun && !last && (
            <Pressable onPress={onClose} hitSlop={6} style={styles.skip}>
              <Text style={[styles.skipText, { color: theme.textMuted }]}>{ar ? 'تخطي' : 'Skip'}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 18,
    alignItems: 'center',
    ...SHADOWS.card,
  },
  rowReverse: { flexDirection: 'row-reverse' },
  head: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
    minHeight: 24,
  },
  kicker: { flex: 1, fontSize: 13, fontWeight: '700' },
  iconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  stepTitle: { fontSize: 20, fontWeight: '900', textAlign: 'center' },
  body: {
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 8,
    minHeight: 66,
  },
  nav: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
  },
  arrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowNext: { ...SHADOWS.soft },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotActive: { width: 20 },
  play: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.soft,
  },
  playText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  skip: { marginTop: 12, paddingVertical: 2 },
  videoLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
  },
  videoLinkText: { fontSize: 13, fontWeight: '800' },
  skipText: { fontSize: 13, fontWeight: '700' },
});
