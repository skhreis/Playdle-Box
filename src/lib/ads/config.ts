import { Platform } from 'react-native';
import { getNativeMobileAdsModule } from './nativeModule';

/**
 * Google AdMob Test Ad Unit IDs (official Google sample IDs).
 * Replace the production IDs below with your real AdMob Unit IDs before publishing.
 */
const TEST_IDS = {
  banner:
    Platform.OS === 'ios'
      ? 'ca-app-pub-3940256099942544/2934735716'
      : 'ca-app-pub-3940256099942544/6300978111',
  interstitial:
    Platform.OS === 'ios'
      ? 'ca-app-pub-3940256099942544/4411468910'
      : 'ca-app-pub-3940256099942544/1033173712',
  rewarded:
    Platform.OS === 'ios'
      ? 'ca-app-pub-3940256099942544/1712485313'
      : 'ca-app-pub-3940256099942544/5224354917',
};

const PROD_IDS = {
  banner:
    Platform.OS === 'ios'
      ? 'ca-app-pub-3940256099942544/2934735716'
      : 'ca-app-pub-3940256099942544/6300978111',
  interstitial:
    Platform.OS === 'ios'
      ? 'ca-app-pub-3940256099942544/4411468910'
      : 'ca-app-pub-3940256099942544/1033173712',
  rewarded:
    Platform.OS === 'ios'
      ? 'ca-app-pub-3940256099942544/1712485313'
      : 'ca-app-pub-3940256099942544/5224354917',
};

export const AD_UNIT_IDS = __DEV__ ? TEST_IDS : PROD_IDS;

export { getNativeMobileAdsModule };

export function isNativeAdsAvailable(): boolean {
  return getNativeMobileAdsModule() !== null;
}
