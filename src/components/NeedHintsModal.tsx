import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../context/LanguageContext';
import { HINT_AD_COOLDOWN_MS, usePlayer } from '../context/PlayerContext';
import { COLORS, RADIUS, SHADOWS } from '../theme';

interface NeedHintsModalProps {
  visible: boolean;
  onClose: () => void;
  onWatchAd: () => void;
}

function formatCooldown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function NeedHintsModal({ visible, onClose, onWatchAd }: NeedHintsModalProps) {
  const { t } = useLanguage();
  const { state } = usePlayer();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [visible]);

  const remainingMs =
    state.lastHintAdAt !== null
      ? Math.max(0, HINT_AD_COOLDOWN_MS - (now - state.lastHintAdAt))
      : 0;
  const canWatch = remainingMs === 0;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="bulb" size={34} color={COLORS.gold} />
          </View>
          <Text style={styles.title}>{t('needHintsTitle')}</Text>
          <Text style={styles.desc}>{t('needHintsDesc')}</Text>

          <Pressable
            disabled={!canWatch}
            onPress={onWatchAd}
            style={({ pressed }) => [
              styles.primaryBtn,
              !canWatch && styles.disabledBtn,
              pressed && canWatch && { opacity: 0.9 },
            ]}
          >
            <Ionicons
              name={canWatch ? 'play-circle' : 'time-outline'}
              size={20}
              color="#FFFFFF"
            />
            <Text style={styles.primaryBtnText}>
              {canWatch
                ? t('watchAdForHints')
                : `${t('hintAdCooldown')} ${formatCooldown(remainingMs)}`}
            </Text>
          </Pressable>

          <Pressable onPress={onClose} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>{t('cancel')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 330,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 24,
    alignItems: 'center',
    ...SHADOWS.card,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
    textAlign: 'center',
  },
  desc: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
    lineHeight: 20,
  },
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  disabledBtn: {
    backgroundColor: COLORS.textMuted,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  cancelBtn: {
    marginTop: 12,
    paddingVertical: 8,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
});
