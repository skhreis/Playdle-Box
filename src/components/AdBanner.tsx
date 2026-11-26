import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AD_UNIT_IDS, getNativeMobileAdsModule } from '../lib/ads/config';
import { COLORS, RADIUS } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { usePlayer } from '../context/PlayerContext';
import { useAds } from '../context/AdContext';

/**
 * Google Play Better Ads Compliant Banner:
 * - Placed ONLY on non-gameplay screens (Home Hub / Stats), never over active puzzles.
 * - Clearly separated from navigation tabs with top/bottom buffer to prevent accidental clicks.
 * - Respects UMP consent (`canRequestAds`) and `requestNonPersonalizedAdsOnly`.
 */
export function AdBanner() {
  const { t } = useLanguage();
  const { activeTheme } = usePlayer();
  const { canRequestAds, nonPersonalizedOnly } = useAds();

  if (!canRequestAds) return null;

  const nativeAds = getNativeMobileAdsModule();

  if (nativeAds && nativeAds.BannerAd && nativeAds.BannerAdSize) {
    const NativeBannerAd = nativeAds.BannerAd;
    return (
      <View
        style={[
          styles.nativeContainer,
          { backgroundColor: activeTheme.bg, borderTopColor: activeTheme.border },
        ]}
      >
        <NativeBannerAd
          unitId={AD_UNIT_IDS.banner}
          size={nativeAds.BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          requestOptions={{ requestNonPersonalizedAdsOnly: nonPersonalizedOnly }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.outerWrap, { borderTopColor: activeTheme.border }]}>
      <View
        style={[
          styles.placeholder,
          { backgroundColor: activeTheme.surface, borderColor: activeTheme.border },
        ]}
      >
        <View style={styles.adPill}>
          <Text style={styles.adPillText}>AD</Text>
        </View>
        <Text
          style={[styles.placeholderText, { color: activeTheme.textSecondary }]}
          numberOfLines={1}
        >
          Google AdMob • {nonPersonalizedOnly ? t('adConsentNonPersonalized') : t('adModeSimulated')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nativeContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    paddingBottom: 6,
    borderTopWidth: 1,
  },
  outerWrap: {
    paddingTop: 6,
    paddingBottom: 8,
    borderTopWidth: 1,
  },
  placeholder: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 16,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  adPill: {
    backgroundColor: COLORS.goldLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  adPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.goldDark,
  },
  placeholderText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
