import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, RADIUS, SHADOWS } from '../theme';

interface AdPrivacyModalProps {
  visible: boolean;
  onSelect: (nonPersonalizedOnly: boolean) => void;
  onClose?: () => void;
  allowDismiss?: boolean;
}

export function AdPrivacyModal({
  visible,
  onSelect,
  onClose,
  allowDismiss = true,
}: AdPrivacyModalProps) {
  const { t } = useLanguage();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Ionicons name="shield-checkmark" size={34} color={COLORS.primary} />
          </View>
          <Text style={styles.title}>{t('adPrivacyTitle')}</Text>
          <Text style={styles.desc}>{t('adPrivacyModalDesc')}</Text>

          <Pressable
            onPress={() => onSelect(false)}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
          >
            <Text style={styles.primaryText}>{t('acceptPersonalized')}</Text>
          </Pressable>

          <Pressable
            onPress={() => onSelect(true)}
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.secondaryText}>{t('useNonPersonalized')}</Text>
          </Pressable>

          {allowDismiss && onClose && (
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>{t('close')}</Text>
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
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: 24,
    alignItems: 'center',
    ...SHADOWS.card,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.text,
    textAlign: 'center',
  },
  desc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
    lineHeight: 19,
  },
  primaryBtn: {
    width: '100%',
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    marginBottom: 10,
  },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    width: '100%',
    backgroundColor: COLORS.surfaceMuted,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  secondaryText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  closeBtn: { marginTop: 12, paddingVertical: 6 },
  closeText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700' },
});
