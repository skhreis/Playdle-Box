import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useLanguage } from '../context/LanguageContext';
import { usePlayer } from '../context/PlayerContext';
import { resolveTheme } from '../data/shopCatalog';
import type { AnyGameId } from '../games/registry';
import { TutorialModal, useTutorial } from './TutorialModal';
import { HowToVideoModal } from './HowToVideo';
import { COLORS, RADIUS, SHADOWS } from '../theme';

interface GameHeaderProps {
  title: string;
  accentColor: string;
  onNewGame?: () => void;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  /** Shows the "?" how-to-play button (and the first-time tutorial) for this game. */
  tutorialGame?: AnyGameId;
}

export function GameHeader({
  title,
  accentColor,
  onNewGame,
  onBack,
  rightSlot,
  tutorialGame,
  darkText = false,
  showHints = true,
}: GameHeaderProps & { darkText?: boolean; showHints?: boolean }) {
  const router = useRouter();
  const { isRTL } = useLanguage();
  const { state, triggerHaptic } = usePlayer();
  // Match the screen behind the header (a game's own light or dark table),
  // not the app-wide mode, so buttons and title always stay readable.
  const headerTheme = resolveTheme(state.equippedThemeId, darkText);

  const tutorial = useTutorial(tutorialGame);
  const [videoOpen, setVideoOpen] = useState(false);

  const handleBack = () => {
    triggerHaptic('light');
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  const titleColor = darkText ? '#FFFFFF' : headerTheme.text;
  const surfaceBg = headerTheme.surface;

  return (
    <View style={[styles.container, isRTL && styles.rowReverse]}>
      <Pressable
        onPress={handleBack}
        style={({ pressed }) => [
          styles.iconBtn,
          { backgroundColor: surfaceBg },
          pressed && { opacity: 0.7 },
        ]}
        hitSlop={8}
      >
        <Ionicons
          name={isRTL ? 'chevron-forward' : 'chevron-back'}
          size={22}
          color={headerTheme.text}
        />
      </Pressable>

      <View style={[styles.titleWrap, isRTL && { alignItems: 'flex-end' }]}>
        <Text style={[styles.title, { color: titleColor }]} numberOfLines={1}>
          {title}
        </Text>
      </View>

      <View style={[styles.rightGroup, isRTL && styles.rowReverse]}>
        {showHints && (
          <View style={[styles.pill, { backgroundColor: surfaceBg }]}>
            <Ionicons name="bulb" size={14} color={COLORS.gold} />
            <Text style={[styles.pillText, { color: headerTheme.text }]}>{state.hints}</Text>
          </View>
        )}
        {rightSlot}
        {tutorialGame && (
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              setVideoOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={isRTL ? 'فيديو طريقة اللعب' : 'How to play video'}
            hitSlop={6}
            style={({ pressed }) => [
              styles.newBtn,
              { backgroundColor: surfaceBg },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Ionicons name="play" size={17} color={accentColor} />
          </Pressable>
        )}
        {tutorialGame && (
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              tutorial.open();
            }}
            accessibilityRole="button"
            accessibilityLabel={isRTL ? 'طريقة اللعب' : 'How to play'}
            hitSlop={6}
            style={({ pressed }) => [
              styles.newBtn,
              { backgroundColor: surfaceBg },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Ionicons name="help" size={20} color={accentColor} />
          </Pressable>
        )}
        {onNewGame && (
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              onNewGame();
            }}
            style={({ pressed }) => [
              styles.newBtn,
              { backgroundColor: accentColor },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Ionicons name="refresh" size={17} color="#FFFFFF" />
          </Pressable>
        )}
      </View>

      {tutorialGame && (
        <TutorialModal
          game={tutorialGame}
          title={title}
          accent={accentColor}
          visible={tutorial.visible}
          firstRun={tutorial.firstRun}
          onClose={tutorial.close}
          onWatchVideo={() => setVideoOpen(true)}
        />
      )}
      {tutorialGame && (
        <HowToVideoModal
          game={tutorialGame}
          title={title}
          accent={accentColor}
          visible={videoOpen}
          onClose={() => setVideoOpen(false)}
        />
      )}
    </View>
  );
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  rowReverse: {
    flexDirection: 'row-reverse',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.soft,
  },
  titleWrap: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    ...SHADOWS.soft,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  newBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.soft,
  },
});
