import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useLanguage } from '../context/LanguageContext';
import { usePlayer } from '../context/PlayerContext';
import { HOW_TO_VIDEOS } from '../data/howToVideos';
import type { AnyGameId } from '../games/registry';
import { RADIUS, SHADOWS } from '../theme';

/** Recorded clips are portrait phone captures: 540 x 1072. */
const CLIP_ASPECT = 540 / 1072;

interface Props {
  game: AnyGameId;
  title: string;
  accent: string;
  visible: boolean;
  onClose: () => void;
}

/**
 * "How to play" video for a game: a short recording of the game's opening
 * with captions explaining each move, in the player's language.
 */
export function HowToVideoModal({ game, title, accent, visible, onClose }: Props) {
  const { language, isRTL } = useLanguage();
  const { activeTheme: theme } = usePlayer();
  const { width, height } = useWindowDimensions();
  const ar = language === 'ar';
  // Fit the portrait clip inside the screen with room for the title bar.
  const clipH = Math.min(height * 0.72, (Math.min(width - 48, 420) / CLIP_ASPECT));
  const clipW = clipH * CLIP_ASPECT;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.head, isRTL && styles.rowReverse]}>
            <View style={[styles.badge, { backgroundColor: accent }]}>
              <Ionicons name="play" size={11} color="#FFFFFF" />
            </View>
            <Text style={[styles.title, { color: theme.text }, isRTL && styles.textRight]} numberOfLines={1}>
              {ar ? `فيديو طريقة اللعب · ${title}` : `How to play · ${title}`}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={ar ? 'إغلاق' : 'Close'}
            >
              <Ionicons name="close" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>
          {visible && (
            <Clip
              key={`${game}-${language}`}
              source={ar ? HOW_TO_VIDEOS[game].ar : HOW_TO_VIDEOS[game].en}
              width={clipW}
              height={clipH}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

/** Mounted only while the popup is open, so the player is released on close. */
function Clip({ source, width, height }: { source: number; width: number; height: number }) {
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  // Start as soon as the clip is ready too (play() before loading can be ignored).
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay' && !player.playing) player.play();
    });
    return () => sub.remove();
  }, [player]);
  return (
    <View style={[styles.clipWrap, { width, height }]}>
      <VideoView player={player} style={{ width, height }} contentFit="contain" nativeControls />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 12, 24, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
    ...SHADOWS.card,
  },
  rowReverse: { flexDirection: 'row-reverse' },
  textRight: { textAlign: 'right' },
  head: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  badge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 14, fontWeight: '800' },
  clipWrap: { borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: '#000000' },
});
