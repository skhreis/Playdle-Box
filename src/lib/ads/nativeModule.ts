import Constants from 'expo-constants';

let cachedNativeModule: any | null | undefined;

/**
 * Loads react-native-google-mobile-ads on native dev/production builds.
 * Returns null in Expo Go (storeClient) so the app falls back to the Ad Simulator.
 */
export function getNativeMobileAdsModule(): any | null {
  if (cachedNativeModule !== undefined) {
    return cachedNativeModule;
  }

  if (Constants.executionEnvironment === 'storeClient') {
    cachedNativeModule = null;
    return null;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-google-mobile-ads');
    if (mod && mod.InterstitialAd && mod.RewardedAd) {
      cachedNativeModule = mod;
      return mod;
    }
  } catch {
    // Native module not linked in current binary
  }

  cachedNativeModule = null;
  return null;
}
