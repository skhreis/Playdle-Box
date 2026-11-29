import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../../context/LanguageContext';
import { usePlayer } from '../../context/PlayerContext';
import { useAds } from '../../context/AdContext';
import { AD_PACING_RULES } from '../../lib/ads/pacing';
import type { Appearance } from '../../data/shopCatalog';
import { COLORS, RADIUS, SHADOWS } from '../../theme';

export default function SettingsScreen() {
  const { t, isRTL, language, setLanguage } = useLanguage();
  const {
    state,
    activeTheme,
    setAppearance,
    toggleHaptics,
    resetProgress,
    resetShopAdCooldown,
    triggerHaptic,
  } = usePlayer();
  const {
    session,
    isNativeMode,
    maxSessionAds,
    nonPersonalizedOnly,
    openPrivacyOptions,
    resetSession,
  } = useAds();

  const totalSessionAds = session.interstitialsShown + session.rewardedShown;

  const appearanceOptions: { id: Appearance; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
    { id: 'system', icon: 'phone-portrait-outline', label: language === 'ar' ? 'النظام' : 'System' },
    { id: 'light', icon: 'sunny', label: language === 'ar' ? 'فاتح' : 'Light' },
    { id: 'dark', icon: 'moon', label: language === 'ar' ? 'داكن' : 'Dark' },
  ];

  const handleResetProgress = () => {
    Alert.alert(t('resetConfirmTitle'), t('resetConfirmDesc'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('confirm'),
        style: 'destructive',
        onPress: () => {
          resetProgress();
          triggerHaptic('medium');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: activeTheme.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[styles.heading, { color: activeTheme.text }, isRTL && styles.textRight]}>
          {t('settings')}
        </Text>

        {/* Language */}
        <View style={[styles.card, { backgroundColor: activeTheme.surface }]}>
          <Text style={[styles.cardTitle, { color: activeTheme.text }, isRTL && styles.textRight]}>
            {t('language')}
          </Text>
          <View style={styles.langRow}>
            <Pressable
              onPress={() => {
                setLanguage('en');
                triggerHaptic('light');
              }}
              style={[
                styles.langOption,
                { backgroundColor: activeTheme.bg },
                language === 'en' && {
                  backgroundColor: activeTheme.primaryLight,
                  borderColor: activeTheme.primary,
                },
              ]}
            >
              <Text
                style={[
                  styles.langText,
                  { color: activeTheme.textSecondary },
                  language === 'en' && { color: activeTheme.primary, fontWeight: '800' },
                ]}
              >
                {t('english')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setLanguage('ar');
                triggerHaptic('light');
              }}
              style={[
                styles.langOption,
                { backgroundColor: activeTheme.bg },
                language === 'ar' && {
                  backgroundColor: activeTheme.primaryLight,
                  borderColor: activeTheme.primary,
                },
              ]}
            >
              <Text
                style={[
                  styles.langText,
                  { color: activeTheme.textSecondary },
                  language === 'ar' && { color: activeTheme.primary, fontWeight: '800' },
                ]}
              >
                {t('arabic')}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Appearance: light / dark mode */}
        <View style={[styles.card, { backgroundColor: activeTheme.surface }]}>
          <Text style={[styles.cardTitle, { color: activeTheme.text }, isRTL && styles.textRight]}>
            {language === 'ar' ? 'المظهر' : 'Appearance'}
          </Text>
          <Text style={[styles.appearanceDesc, { color: activeTheme.textSecondary }, isRTL && styles.textRight]}>
            {language === 'ar'
              ? 'الوضع الداكن يعمل مع كل الثيمات والألعاب الجديدة'
              : 'Dark mode works with every theme and the newer games'}
          </Text>
          <View style={[styles.langRow, isRTL && styles.rowReverse]}>
            {appearanceOptions.map((o) => {
              const active = state.appearance === o.id;
              return (
                <Pressable
                  key={o.id}
                  onPress={() => {
                    setAppearance(o.id);
                    triggerHaptic('light');
                  }}
                  style={[
                    styles.langOption,
                    styles.appearanceOption,
                    { backgroundColor: activeTheme.bg },
                    active && {
                      backgroundColor: activeTheme.primaryLight,
                      borderColor: activeTheme.primary,
                    },
                  ]}
                >
                  <Ionicons
                    name={o.icon}
                    size={16}
                    color={active ? activeTheme.primary : activeTheme.textSecondary}
                  />
                  <Text
                    style={[
                      styles.langText,
                      { color: activeTheme.textSecondary },
                      active && { color: activeTheme.primary, fontWeight: '800' },
                    ]}
                  >
                    {o.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Haptics */}
        <View
          style={[
            styles.card,
            { backgroundColor: activeTheme.surface },
            styles.rowBetween,
            isRTL && styles.rowReverse,
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: activeTheme.text }, isRTL && styles.textRight]}>
              {t('haptics')}
            </Text>
            <Text
              style={[
                styles.cardDesc,
                { color: activeTheme.textSecondary },
                isRTL && styles.textRight,
              ]}
            >
              {t('hapticsDesc')}
            </Text>
          </View>
          <Switch
            value={state.hapticsEnabled}
            onValueChange={toggleHaptics}
            trackColor={{ false: COLORS.borderStrong, true: activeTheme.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        {/* Ad Pacing Telemetry */}
        <View style={[styles.card, { backgroundColor: activeTheme.surface }]}>
          <View style={[styles.adHeader, isRTL && styles.rowReverse]}>
            <Ionicons name="analytics" size={20} color={activeTheme.primary} />
            <Text style={[styles.cardTitle, { color: activeTheme.text }]}>
              {t('adPacingTitle')}
            </Text>
          </View>
          <Text
            style={[
              styles.cardDesc,
              { color: activeTheme.textSecondary },
              isRTL && styles.textRight,
            ]}
          >
            {t('adPacingDesc')}
          </Text>

          <View style={styles.adGrid}>
            <View style={[styles.adBox, { backgroundColor: activeTheme.bg }]}>
              <Text style={[styles.adNum, { color: activeTheme.primary }]}>
                {totalSessionAds}/{maxSessionAds}
              </Text>
              <Text style={[styles.adLbl, { color: activeTheme.textSecondary }]}>
                {t('sessionAdsShown')}
              </Text>
            </View>
            <View style={[styles.adBox, { backgroundColor: activeTheme.bg }]}>
              <Text style={[styles.adNum, { color: activeTheme.primary }]}>
                {session.interstitialsShown}/{AD_PACING_RULES.MAX_SESSION_INTERSTITIALS}
              </Text>
              <Text style={[styles.adLbl, { color: activeTheme.textSecondary }]}>
                {t('interstitialsShown')}
              </Text>
            </View>
            <View style={[styles.adBox, { backgroundColor: activeTheme.bg }]}>
              <Text style={[styles.adNum, { color: activeTheme.primary }]}>
                {session.rewardedShown}/{AD_PACING_RULES.MAX_SESSION_REWARDED}
              </Text>
              <Text style={[styles.adLbl, { color: activeTheme.textSecondary }]}>
                {t('rewardedShown')}
              </Text>
            </View>
          </View>

          <View style={[styles.modeRow, isRTL && styles.rowReverse]}>
            <Text style={[styles.modeLabel, { color: activeTheme.textSecondary }]}>
              {t('adMode')}:
            </Text>
            <Text style={[styles.modeValue, { color: activeTheme.text }]}>
              {isNativeMode ? t('adModeNative') : t('adModeSimulated')}
            </Text>
          </View>

          <View style={[styles.modeRow, isRTL && styles.rowReverse]}>
            <Text style={[styles.modeLabel, { color: activeTheme.textSecondary }]}>
              {t('adConsentStatus')}:
            </Text>
            <Text style={[styles.modeValue, { color: activeTheme.text }]}>
              {nonPersonalizedOnly ? t('adConsentNonPersonalized') : t('adConsentPersonalized')}
            </Text>
          </View>

          <View style={styles.compliancePill}>
            <Ionicons name="shield-checkmark" size={15} color={COLORS.games.solitaire.dark} />
            <Text style={styles.complianceText}>{t('betterAdsBadge')}</Text>
          </View>

          <Pressable
            onPress={() => {
              triggerHaptic('light');
              openPrivacyOptions();
            }}
            style={[styles.privacyBtn, { backgroundColor: activeTheme.primary }]}
          >
            <Ionicons name="lock-closed" size={16} color="#FFFFFF" />
            <Text style={styles.privacyBtnText}>{t('manageAdPrivacy')}</Text>
          </Pressable>

          {/* Testing helpers: development builds only */}
          {__DEV__ && (
            <>
              <Pressable
                onPress={() => {
                  resetSession();
                  triggerHaptic('light');
                }}
                style={[styles.secondaryBtn, { backgroundColor: activeTheme.surfaceMuted }]}
              >
                <Text style={[styles.secondaryBtnText, { color: activeTheme.text }]}>
                  {t('resetSessionAds')}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  resetShopAdCooldown();
                  triggerHaptic('light');
                }}
                style={[styles.secondaryBtn, { backgroundColor: activeTheme.surfaceMuted }]}
              >
                <Text style={[styles.secondaryBtnText, { color: activeTheme.text }]}>
                  {t('resetShopCooldown')}
                </Text>
              </Pressable>
            </>
          )}
        </View>

        {/* Danger Zone */}
        <Pressable onPress={handleResetProgress} style={styles.dangerBtn}>
          <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
          <Text style={styles.dangerText}>{t('resetProgress')}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  appearanceDesc: { fontSize: 12, fontWeight: '600', marginTop: -4, marginBottom: 10 },
  appearanceOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  heading: { fontSize: 26, fontWeight: '900', color: COLORS.text },
  rowReverse: { flexDirection: 'row-reverse' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  textRight: { textAlign: 'right' },

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 10,
    ...SHADOWS.soft,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  cardDesc: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 18 },

  langRow: { flexDirection: 'row', gap: 10 },
  langOption: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  langText: { fontSize: 15, fontWeight: '700', color: COLORS.textSecondary },

  adHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  adGrid: { flexDirection: 'row', gap: 8, marginTop: 4 },
  adBox: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  adNum: { fontSize: 18, fontWeight: '900', color: COLORS.primary },
  adLbl: { fontSize: 10, fontWeight: '600', color: COLORS.textSecondary, marginTop: 2, textAlign: 'center' },
  modeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  modeLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  modeValue: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  compliancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.successLight,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    marginTop: 2,
  },
  complianceText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.games.solitaire.dark,
  },
  privacyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    marginTop: 2,
  },
  privacyBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: COLORS.surfaceMuted,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.text },

  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerLight,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
  },
  dangerText: { fontSize: 14, fontWeight: '800', color: COLORS.danger },
});
