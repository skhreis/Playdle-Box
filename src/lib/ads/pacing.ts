/**
 * Optimal Casual-Game Ad Pacing Engine (Target: 3–5 ads per session).
 *
 * Strategy:
 * - Split: 1–2 forced Interstitials + 2–3 high-value opt-in Rewarded Videos.
 * - Honeymoon protection: 0 forced interstitials in the first 90s or after game #1.
 * - Cooldown: at least 3 minutes between interstitials.
 * - Post-rewarded grace: 90s grace window after a user voluntarily watches a rewarded ad.
 * - Hard ceiling: never exceed 5 full-screen ads per session (protecting D1/D7 retention).
 */

export const AD_PACING_RULES = {
  MAX_SESSION_TOTAL: 5,
  MAX_SESSION_INTERSTITIALS: 2,
  MAX_SESSION_REWARDED: 3,
  HONEYMOON_MS: 90_000,
  INTERSTITIAL_COOLDOWN_MS: 180_000,
  POST_REWARDED_GRACE_MS: 90_000,
  REWARDED_COOLDOWN_MS: 45_000,
  GAMES_BETWEEN_INTERSTITIALS: 2,
};

export interface AdSessionState {
  sessionStartedAt: number;
  interstitialsShown: number;
  rewardedShown: number;
  lastInterstitialAt: number | null;
  lastRewardedAt: number | null;
  completedGamesInSession: number;
}

export function createInitialAdSession(now = Date.now()): AdSessionState {
  return {
    sessionStartedAt: now,
    interstitialsShown: 0,
    rewardedShown: 0,
    lastInterstitialAt: null,
    lastRewardedAt: null,
    completedGamesInSession: 0,
  };
}

export function canShowInterstitial(
  state: AdSessionState,
  trigger: 'game_complete' | 'game_switch',
  now = Date.now()
): { allowed: boolean; reason: string } {
  const totalShown = state.interstitialsShown + state.rewardedShown;

  if (totalShown >= AD_PACING_RULES.MAX_SESSION_TOTAL) {
    return { allowed: false, reason: 'session_cap_reached' };
  }

  if (state.interstitialsShown >= AD_PACING_RULES.MAX_SESSION_INTERSTITIALS) {
    return { allowed: false, reason: 'interstitial_cap_reached' };
  }

  if (now - state.sessionStartedAt < AD_PACING_RULES.HONEYMOON_MS) {
    return { allowed: false, reason: 'honeymoon_period' };
  }

  if (
    state.lastInterstitialAt !== null &&
    now - state.lastInterstitialAt < AD_PACING_RULES.INTERSTITIAL_COOLDOWN_MS
  ) {
    return { allowed: false, reason: 'interstitial_cooldown' };
  }

  if (
    state.lastRewardedAt !== null &&
    now - state.lastRewardedAt < AD_PACING_RULES.POST_REWARDED_GRACE_MS
  ) {
    return { allowed: false, reason: 'post_rewarded_grace' };
  }

  if (trigger === 'game_complete') {
    if (
      state.completedGamesInSession === 0 ||
      state.completedGamesInSession % AD_PACING_RULES.GAMES_BETWEEN_INTERSTITIALS !== 0
    ) {
      return { allowed: false, reason: 'not_milestone_game' };
    }
  }

  return { allowed: true, reason: 'ok' };
}

export function canShowRewarded(
  state: AdSessionState,
  now = Date.now()
): { allowed: boolean; reason: string } {
  const totalShown = state.interstitialsShown + state.rewardedShown;

  // Rewarded ads are opt-in, so we allow up to the 5-ad session ceiling
  if (totalShown >= AD_PACING_RULES.MAX_SESSION_TOTAL) {
    return { allowed: false, reason: 'session_cap_reached' };
  }

  if (
    state.lastRewardedAt !== null &&
    now - state.lastRewardedAt < AD_PACING_RULES.REWARDED_COOLDOWN_MS
  ) {
    // Allow rewarded ads smoothly in casual play even within short intervals if user explicitly taps,
    // except if they already hit MAX_SESSION_REWARDED + 1.
    if (state.rewardedShown >= AD_PACING_RULES.MAX_SESSION_REWARDED) {
      return { allowed: false, reason: 'rewarded_cap_reached' };
    }
  }

  return { allowed: true, reason: 'ok' };
}
