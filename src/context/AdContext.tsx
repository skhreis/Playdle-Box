import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AD_UNIT_IDS, getNativeMobileAdsModule, isNativeAdsAvailable } from '../lib/ads/config';
import {
  AD_PACING_RULES,
  AdSessionState,
  canShowInterstitial,
  canShowRewarded,
  createInitialAdSession,
} from '../lib/ads/pacing';
import { AdSimulatorModal, SimulatedAdRequest } from '../components/AdSimulatorModal';
import { AdPrivacyModal } from '../components/AdPrivacyModal';

const CONSENT_STORAGE_KEY = 'playbox_ad_privacy_v1';

/**
 * The on-screen ad simulator is a development stand-in only (Expo Go, web, or
 * a dev build without the AdMob module). Release builds never show it.
 */
function canUseSimulator(): boolean {
  return __DEV__ && getNativeMobileAdsModule() === null;
}

interface AdContextValue {
  session: AdSessionState;
  isNativeMode: boolean;
  maxSessionAds: number;
  canRequestAds: boolean;
  nonPersonalizedOnly: boolean;
  openPrivacyOptions: () => Promise<void>;
  recordGameCompleted: () => void;
  maybeShowInterstitial: (
    trigger: 'game_complete' | 'game_switch',
    placementLabel?: string
  ) => Promise<boolean>;
  showRewardedAd: (placementLabel: string) => Promise<boolean>;
  resetSession: () => void;
}

const AdContext = createContext<AdContextValue | null>(null);

export function AdProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AdSessionState>(() => createInitialAdSession());
  const sessionRef = useRef(session);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const [simRequest, setSimRequest] = useState<SimulatedAdRequest | null>(null);
  const [canRequestAds, setCanRequestAds] = useState(false);
  const [nonPersonalizedOnly, setNonPersonalizedOnly] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [privacyDismissible, setPrivacyDismissible] = useState(true);

  const isNativeMode = isNativeAdsAvailable();

  const nativeInterstitialRef = useRef<any>(null);
  const nativeInterstitialLoadedRef = useRef(false);
  const nativeRewardedRef = useRef<any>(null);
  const nativeRewardedLoadedRef = useRef(false);

  /**
   * Google Play & GDPR UMP Consent Flow:
   * 1. On native builds: calls AdsConsent.requestInfoUpdate() -> AdsConsent.showForm() if REQUIRED.
   * 2. Configures safe MaxAdContentRating (PG) via mobileAds().setRequestConfiguration().
   * 3. Only initializes mobileAds() & loads ads AFTER consent is resolved (delayAppMeasurementInit: true).
   * 4. On Expo Go / Web: loads saved consent preference (never blocks with unexpected ads on launch).
   */
  useEffect(() => {
    let mounted = true;

    const loadNativeAds = (mod: any, npa: boolean) => {
      const loadInterstitial = () => {
        try {
          const ad = mod.InterstitialAd.createForAdRequest(AD_UNIT_IDS.interstitial, {
            requestNonPersonalizedAdsOnly: npa,
          });
          ad.addAdEventListener(mod.AdEventType.LOADED, () => {
            nativeInterstitialLoadedRef.current = true;
          });
          ad.addAdEventListener(mod.AdEventType.CLOSED, () => {
            nativeInterstitialLoadedRef.current = false;
            loadInterstitial();
          });
          ad.addAdEventListener(mod.AdEventType.ERROR, () => {
            nativeInterstitialLoadedRef.current = false;
          });
          ad.load();
          nativeInterstitialRef.current = ad;
        } catch {
          // Ignore
        }
      };

      const loadRewarded = () => {
        try {
          const ad = mod.RewardedAd.createForAdRequest(AD_UNIT_IDS.rewarded, {
            requestNonPersonalizedAdsOnly: npa,
          });
          ad.addAdEventListener(mod.RewardedAdEventType.LOADED, () => {
            nativeRewardedLoadedRef.current = true;
          });
          ad.addAdEventListener(mod.AdEventType.CLOSED, () => {
            nativeRewardedLoadedRef.current = false;
            loadRewarded();
          });
          ad.addAdEventListener(mod.AdEventType.ERROR, () => {
            nativeRewardedLoadedRef.current = false;
          });
          ad.load();
          nativeRewardedRef.current = ad;
        } catch {
          // Ignore
        }
      };

      loadInterstitial();
      loadRewarded();
    };

    (async () => {
      let savedNpa = false;
      try {
        const raw = await AsyncStorage.getItem(CONSENT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          savedNpa = Boolean(parsed.nonPersonalizedOnly);
          if (mounted) setNonPersonalizedOnly(savedNpa);
        }
      } catch {
        // Ignore storage errors
      }

      const mod = getNativeMobileAdsModule();
      if (!mod) {
        if (mounted) setCanRequestAds(true);
        return;
      }

      try {
        // 1. Run Google UMP Consent flow before initializing Mobile Ads SDK
        let allowedToRequest = true;
        if (mod.AdsConsent) {
          const consentInfo = await mod.AdsConsent.requestInfoUpdate();
          if (
            consentInfo.isConsentFormAvailable &&
            consentInfo.status === mod.AdsConsentStatus?.REQUIRED
          ) {
            const formResult = await mod.AdsConsent.showForm();
            allowedToRequest = formResult.canRequestAds ?? true;
          } else {
            allowedToRequest = consentInfo.canRequestAds ?? true;
          }
        }

        if (!mounted) return;
        setCanRequestAds(allowedToRequest);

        if (allowedToRequest) {
          // 2. Enforce Google Play general-audience safe ad content rating
          await mod.default?.().setRequestConfiguration?.({
            maxAdContentRating: mod.MaxAdContentRating?.PG ?? 'PG',
            tagForChildDirectedTreatment: false,
            tagForUnderAgeOfConsent: false,
          });
          await mod.default?.().initialize?.();
          loadNativeAds(mod, savedNpa);
        }
      } catch {
        if (mounted) setCanRequestAds(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const openPrivacyOptions = useCallback(async () => {
    const mod = getNativeMobileAdsModule();
    if (mod?.AdsConsent?.showPrivacyOptionsForm) {
      try {
        await mod.AdsConsent.showPrivacyOptionsForm();
        return;
      } catch {
        // Fall through to in-app privacy modal if UMP privacy form is unavailable
      }
    }
    setPrivacyDismissible(true);
    setPrivacyModalOpen(true);
  }, []);

  const handleSelectPrivacy = useCallback((npa: boolean) => {
    setNonPersonalizedOnly(npa);
    setCanRequestAds(true);
    setPrivacyModalOpen(false);
    AsyncStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ nonPersonalizedOnly: npa, updatedAt: Date.now() })
    ).catch(() => {});
  }, []);

  const recordGameCompleted = useCallback(() => {
    setSession((prev) => {
      const next = {
        ...prev,
        completedGamesInSession: prev.completedGamesInSession + 1,
      };
      sessionRef.current = next;
      return next;
    });
  }, []);

  const maybeShowInterstitial = useCallback(
    async (
      trigger: 'game_complete' | 'game_switch',
      placementLabel = 'Post-Game Transition'
    ): Promise<boolean> => {
      if (!canRequestAds) return false;
      const check = canShowInterstitial(sessionRef.current, trigger);
      if (!check.allowed) {
        return false;
      }

      const markShown = () => {
        setSession((prev) => {
          const next = {
            ...prev,
            interstitialsShown: prev.interstitialsShown + 1,
            lastInterstitialAt: Date.now(),
          };
          sessionRef.current = next;
          return next;
        });
      };

      const mod = getNativeMobileAdsModule();
      if (mod && nativeInterstitialRef.current && nativeInterstitialLoadedRef.current) {
        return new Promise<boolean>((resolve) => {
          const ad = nativeInterstitialRef.current;
          const unsub = ad.addAdEventListener(mod.AdEventType.CLOSED, () => {
            unsub();
            markShown();
            resolve(true);
          });
          ad.show().catch(() => {
            unsub();
            resolve(false);
          });
        });
      }

      // Google Play: never show a stand-in for a real ad. On a native build with
      // no ad loaded yet, simply skip this break.
      if (!canUseSimulator()) return false;

      return new Promise<boolean>((resolve) => {
        setSimRequest({
          type: 'interstitial',
          placementLabel,
          onComplete: () => {
            setSimRequest(null);
            markShown();
            resolve(true);
          },
        });
      });
    },
    [canRequestAds]
  );

  const showRewardedAd = useCallback(
    async (placementLabel: string): Promise<boolean> => {
      if (!canRequestAds) return false;
      const check = canShowRewarded(sessionRef.current);
      if (!check.allowed) {
        return false;
      }

      const markRewarded = () => {
        setSession((prev) => {
          const next = {
            ...prev,
            rewardedShown: prev.rewardedShown + 1,
            lastRewardedAt: Date.now(),
          };
          sessionRef.current = next;
          return next;
        });
      };

      const mod = getNativeMobileAdsModule();
      if (mod && nativeRewardedRef.current && nativeRewardedLoadedRef.current) {
        return new Promise<boolean>((resolve) => {
          let earned = false;
          const ad = nativeRewardedRef.current;
          const unsubEarn = ad.addAdEventListener(mod.RewardedAdEventType.EARNED_REWARD, () => {
            earned = true;
          });
          const unsubClose = ad.addAdEventListener(mod.AdEventType.CLOSED, () => {
            unsubEarn();
            unsubClose();
            if (earned) markRewarded();
            resolve(earned);
          });
          ad.show().catch(() => {
            unsubEarn();
            unsubClose();
            resolve(false);
          });
        });
      }

      // No real rewarded ad ready: report "not shown" so no reward is granted.
      if (!canUseSimulator()) return false;

      return new Promise<boolean>((resolve) => {
        setSimRequest({
          type: 'rewarded',
          placementLabel,
          onComplete: (rewarded) => {
            setSimRequest(null);
            if (rewarded) markRewarded();
            resolve(rewarded);
          },
        });
      });
    },
    [canRequestAds]
  );

  const resetSession = useCallback(() => {
    const fresh = createInitialAdSession();
    sessionRef.current = fresh;
    setSession(fresh);
  }, []);

  return (
    <AdContext.Provider
      value={{
        session,
        isNativeMode,
        maxSessionAds: AD_PACING_RULES.MAX_SESSION_TOTAL,
        canRequestAds,
        nonPersonalizedOnly,
        openPrivacyOptions,
        recordGameCompleted,
        maybeShowInterstitial,
        showRewardedAd,
        resetSession,
      }}
    >
      {children}
      <AdSimulatorModal request={simRequest} />
      <AdPrivacyModal
        visible={privacyModalOpen}
        allowDismiss={privacyDismissible}
        onSelect={handleSelectPrivacy}
        onClose={() => setPrivacyModalOpen(false)}
      />
    </AdContext.Provider>
  );
}

export function useAds() {
  const ctx = useContext(AdContext);
  if (!ctx) throw new Error('useAds must be used within AdProvider');
  return ctx;
}
