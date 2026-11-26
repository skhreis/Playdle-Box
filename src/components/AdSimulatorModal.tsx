import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLanguage } from '../context/LanguageContext';
import { COLORS, RADIUS, SHADOWS } from '../theme';

export interface SimulatedAdRequest {
  type: 'interstitial' | 'rewarded';
  placementLabel: string;
  onComplete: (rewarded: boolean) => void;
}

interface Props {
  request: SimulatedAdRequest | null;
}

export function AdSimulatorModal({ request }: Props) {
  if (!request) return null;
  return (
    <AdSimulatorModalInner
      key={`${request.type}-${request.placementLabel}`}
      request={request}
    />
  );
}

function AdSimulatorModalInner({ request }: { request: SimulatedAdRequest }) {
  const { t } = useLanguage();
  const [secondsLeft, setSecondsLeft] = useState(() => (request.type === 'rewarded' ? 3 : 2));

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const isRewarded = request.type === 'rewarded';
  const canClose = secondsLeft === 0;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <LinearGradient
            colors={isRewarded ? ['#4F46E5', '#7C3AED'] : ['#0F172A', '#334155']}
            style={styles.banner}
          >
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{t('adLabel')}</Text>
            </View>
            <Ionicons
              name={isRewarded ? 'gift' : 'sparkles'}
              size={48}
              color="#FFFFFF"
              style={{ marginVertical: 12 }}
            />
            <Text style={styles.title}>
              {isRewarded ? t('adRewardedTitle') : t('adInterstitialTitle')}
            </Text>
            <Text style={styles.placement}>{request.placementLabel}</Text>
          </LinearGradient>

          <View style={styles.body}>
            <Text style={styles.note}>{t('adSimulatedNote')}</Text>

            <Pressable
              disabled={!canClose}
              onPress={() => request.onComplete(isRewarded)}
              style={({ pressed }) => [
                styles.button,
                !canClose && styles.buttonDisabled,
                pressed && canClose && { opacity: 0.9, transform: [{ scale: 0.98 }] },
              ]}
            >
              <Text style={styles.buttonText}>
                {canClose
                  ? isRewarded
                    ? t('adClaimReward')
                    : t('adCloseNow')
                  : `${isRewarded ? t('adSkipIn') : t('adCloseIn')} ${secondsLeft}s...`}
              </Text>
            </Pressable>

            {isRewarded && !canClose && (
              <Pressable
                onPress={() => request.onComplete(false)}
                style={styles.cancelLink}
              >
                <Text style={styles.cancelText}>{t('cancel')}</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  banner: {
    padding: 24,
    alignItems: 'center',
  },
  badge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  placement: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  body: {
    padding: 20,
    alignItems: 'center',
  },
  note: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 16,
  },
  button: {
    width: '100%',
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  buttonDisabled: {
    backgroundColor: COLORS.textMuted,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelLink: {
    marginTop: 12,
    paddingVertical: 6,
  },
  cancelText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});
