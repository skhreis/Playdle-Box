import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Platform, useColorScheme } from 'react-native';
import { TranslationKey } from '../i18n/translations';
import {
  Appearance,
  AppThemeId,
  AppThemePalette,
  CrosswordSkin,
  DEFAULT_EQUIPPED_SKINS,
  DEFAULT_OWNED_IDS,
  getCrosswordSkin,
  getHeartsSkin,
  getSolitaireSkin,
  getSudokuSkin,
  HeartsSkin,
  resolveTheme,
  SHOP_AD_DAILY_REWARDS,
  SolitaireSkin,
  SudokuSkin,
} from '../data/shopCatalog';

import { ALL_GAME_IDS, AnyGameId } from '../games/registry';

const STORAGE_KEY = 'playbox_player_state_v1';
export const HINT_AD_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour between hint ad watches

export type GameId = AnyGameId;

export interface GameStats {
  played: number;
  won: number;
  bestTimeSec: number | null;
  bestScore: number | null;
}

export interface DailyQuest {
  id: string;
  titleKey: TranslationKey;
  target: number;
  progress: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface PlayerState {
  coins: number;
  xp: number;
  hints: number;
  streakDays: number;
  lastActiveDate: string | null;
  dailyBonusClaimedDate: string | null;
  hapticsEnabled: boolean;
  /** Light / dark mode: follow the phone, or force one. */
  appearance: Appearance;
  questsDate: string;
  quests: DailyQuest[];
  stats: Record<GameId, GameStats>;
  // Shop, UI Themes & Game Skins
  ownedIds: string[];
  equippedThemeId: AppThemeId;
  equippedSkins: Record<GameId, string>;
  // Daily Shop Coin Vault (5/day with 15m cooldown)
  dailyShopAdsDate: string;
  dailyShopAdsCount: number;
  lastShopAdAt: number | null;
  // Daily Free Hint (1/day) + Hourly Hint Ad (+2 hints every 1 hour)
  dailyHintDate: string;
  lastHintAdAt: number | null;
}

function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function createDailyQuests(): DailyQuest[] {
  return [
    {
      id: 'play_any',
      titleKey: 'questPlayAny',
      target: 2,
      progress: 0,
      rewardCoins: 40,
      claimed: false,
    },
    {
      id: 'win_any',
      titleKey: 'questWinAny',
      target: 1,
      progress: 0,
      rewardCoins: 60,
      claimed: false,
    },
    {
      id: 'sudoku_cells',
      titleKey: 'questSudokuCells',
      target: 15,
      progress: 0,
      rewardCoins: 50,
      claimed: false,
    },
  ];
}

function createEmptyStats(): Record<GameId, GameStats> {
  return Object.fromEntries(
    ALL_GAME_IDS.map((id) => [id, { played: 0, won: 0, bestTimeSec: null, bestScore: null }])
  ) as Record<GameId, GameStats>;
}

function createInitialPlayerState(): PlayerState {
  const today = getTodayKey();
  return {
    coins: 120,
    xp: 0,
    hints: 1,
    streakDays: 1,
    lastActiveDate: today,
    dailyBonusClaimedDate: null,
    hapticsEnabled: true,
    appearance: 'system',
    questsDate: today,
    quests: createDailyQuests(),
    stats: createEmptyStats(),
    ownedIds: [...DEFAULT_OWNED_IDS],
    equippedThemeId: 'bright_casual',
    equippedSkins: { ...DEFAULT_EQUIPPED_SKINS },
    dailyShopAdsDate: today,
    dailyShopAdsCount: 0,
    lastShopAdAt: null,
    dailyHintDate: today,
    lastHintAdAt: null,
  };
}

interface PlayerContextValue {
  state: PlayerState;
  level: number;
  xpInLevel: number;
  xpForNextLevel: number;
  canClaimDailyBonus: boolean;
  /** The theme to draw with (already in its dark form when dark mode is on). */
  activeTheme: AppThemePalette;
  isDarkMode: boolean;
  setAppearance: (appearance: Appearance) => void;
  solitaireSkin: SolitaireSkin;
  sudokuSkin: SudokuSkin;
  crosswordSkin: CrosswordSkin;
  heartsSkin: HeartsSkin;
  addCoins: (amount: number) => void;
  addHints: (amount: number) => void;
  consumeHint: () => boolean;
  claimHintAdReward: () => void;
  claimDailyBonus: (multiplier?: number) => void;
  claimQuest: (questId: string) => void;
  incrementQuestProgress: (questId: string, delta?: number) => void;
  recordGameStart: (game: GameId) => void;
  recordGameWin: (game: GameId, opts: { timeSec?: number; score?: number; coins: number; xp: number }) => void;
  purchaseOrEquipTheme: (themeId: AppThemeId, price: number) => 'equipped' | 'purchased' | 'insufficient';
  purchaseOrEquipSkin: (game: GameId, skinId: string, price: number) => 'equipped' | 'purchased' | 'insufficient';
  claimShopAdReward: () => number;
  resetShopAdCooldown: () => void;
  toggleHaptics: () => void;
  triggerHaptic: (type?: 'light' | 'medium' | 'success' | 'error') => void;
  resetProgress: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PlayerState>(() => createInitialPlayerState());
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (mounted && raw) {
          const parsed: Partial<PlayerState> = JSON.parse(raw);
          const today = getTodayKey();
          const yesterday = getYesterdayKey();

          let streakDays = parsed.streakDays || 1;
          if (parsed.lastActiveDate && parsed.lastActiveDate !== today) {
            streakDays = parsed.lastActiveDate === yesterday ? streakDays + 1 : 1;
          }

          const quests =
            parsed.questsDate === today && Array.isArray(parsed.quests)
              ? parsed.quests
              : createDailyQuests();

          const isSameShopDay = parsed.dailyShopAdsDate === today;
          const isNewHintDay = parsed.dailyHintDate !== today;
          const baseHints = parsed.hints ?? 1;
          const refreshedHints = isNewHintDay ? Math.max(1, baseHints + 1) : baseHints;

          setState({
            ...createInitialPlayerState(),
            ...parsed,
            hints: refreshedHints,
            dailyHintDate: today,
            lastHintAdAt: parsed.lastHintAdAt ?? null,
            // Saves from before a game existed have no stats entry for it
            stats: { ...createEmptyStats(), ...(parsed.stats ?? {}) },
            ownedIds: Array.from(new Set([...DEFAULT_OWNED_IDS, ...(parsed.ownedIds ?? [])])),
            equippedSkins: {
              ...DEFAULT_EQUIPPED_SKINS,
              ...(parsed.equippedSkins ?? {}),
            },
            streakDays,
            lastActiveDate: today,
            questsDate: today,
            quests,
            dailyShopAdsDate: today,
            dailyShopAdsCount: isSameShopDay ? (parsed.dailyShopAdsCount ?? 0) : 0,
            lastShopAdAt: isSameShopDay ? (parsed.lastShopAdAt ?? null) : null,
          });
        }
      } catch {
        // Ignore storage errors
      } finally {
        if (mounted) setHydrated(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state, hydrated]);

  const addCoins = useCallback((amount: number) => {
    setState((prev) => ({ ...prev, coins: prev.coins + amount }));
  }, []);

  const addHints = useCallback((amount: number) => {
    setState((prev) => ({ ...prev, hints: prev.hints + amount }));
  }, []);

  const consumeHint = useCallback(() => {
    if (state.hints <= 0) return false;
    setState((prev) => {
      if (prev.hints <= 0) return prev;
      return { ...prev, hints: prev.hints - 1 };
    });
    return true;
  }, [state.hints]);

  const claimHintAdReward = useCallback(() => {
    setState((prev) => ({
      ...prev,
      hints: prev.hints + 2,
      lastHintAdAt: Date.now(),
    }));
  }, []);

  const claimDailyBonus = useCallback((multiplier = 1) => {
    const today = getTodayKey();
    setState((prev) => {
      if (prev.dailyBonusClaimedDate === today) return prev;
      return {
        ...prev,
        coins: prev.coins + 50 * multiplier,
        xp: prev.xp + 25 * multiplier,
        dailyBonusClaimedDate: today,
      };
    });
  }, []);

  const claimQuest = useCallback((questId: string) => {
    setState((prev) => {
      const quest = prev.quests.find((q) => q.id === questId);
      if (!quest || quest.claimed || quest.progress < quest.target) return prev;
      return {
        ...prev,
        coins: prev.coins + quest.rewardCoins,
        xp: prev.xp + 30,
        quests: prev.quests.map((q) => (q.id === questId ? { ...q, claimed: true } : q)),
      };
    });
  }, []);

  const incrementQuestProgress = useCallback((questId: string, delta = 1) => {
    setState((prev) => ({
      ...prev,
      quests: prev.quests.map((q) =>
        q.id === questId ? { ...q, progress: Math.min(q.target, q.progress + delta) } : q
      ),
    }));
  }, []);

  const recordGameStart = useCallback((game: GameId) => {
    setState((prev) => ({
      ...prev,
      stats: {
        ...prev.stats,
        [game]: {
          ...prev.stats[game],
          played: prev.stats[game].played + 1,
        },
      },
      quests: prev.quests.map((q) =>
        q.id === 'play_any' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
      ),
    }));
  }, []);

  const recordGameWin = useCallback(
    (
      game: GameId,
      opts: { timeSec?: number; score?: number; coins: number; xp: number }
    ) => {
      setState((prev) => {
        const cur = prev.stats[game];
        const bestTimeSec =
          opts.timeSec !== undefined
            ? cur.bestTimeSec === null
              ? opts.timeSec
              : Math.min(cur.bestTimeSec, opts.timeSec)
            : cur.bestTimeSec;
        const bestScore =
          opts.score !== undefined
            ? cur.bestScore === null
              ? opts.score
              : Math.max(cur.bestScore, opts.score)
            : cur.bestScore;

        return {
          ...prev,
          coins: prev.coins + opts.coins,
          xp: prev.xp + opts.xp,
          stats: {
            ...prev.stats,
            [game]: {
              ...cur,
              won: cur.won + 1,
              bestTimeSec,
              bestScore,
            },
          },
          quests: prev.quests.map((q) =>
            q.id === 'win_any' ? { ...q, progress: Math.min(q.target, q.progress + 1) } : q
          ),
        };
      });
    },
    []
  );

  const purchaseOrEquipTheme = useCallback(
    (themeId: AppThemeId, price: number): 'equipped' | 'purchased' | 'insufficient' => {
      if (state.ownedIds.includes(themeId)) {
        setState((prev) => ({ ...prev, equippedThemeId: themeId }));
        return 'equipped';
      }
      if (state.coins < price) {
        return 'insufficient';
      }
      setState((prev) => ({
        ...prev,
        coins: prev.coins - price,
        ownedIds: [...prev.ownedIds, themeId],
        equippedThemeId: themeId,
      }));
      return 'purchased';
    },
    [state.coins, state.ownedIds]
  );

  const purchaseOrEquipSkin = useCallback(
    (game: GameId, skinId: string, price: number): 'equipped' | 'purchased' | 'insufficient' => {
      if (state.ownedIds.includes(skinId)) {
        setState((prev) => ({
          ...prev,
          equippedSkins: { ...prev.equippedSkins, [game]: skinId },
        }));
        return 'equipped';
      }
      if (state.coins < price) {
        return 'insufficient';
      }
      setState((prev) => ({
        ...prev,
        coins: prev.coins - price,
        ownedIds: [...prev.ownedIds, skinId],
        equippedSkins: { ...prev.equippedSkins, [game]: skinId },
      }));
      return 'purchased';
    },
    [state.coins, state.ownedIds]
  );

  const claimShopAdReward = useCallback((): number => {
    const today = getTodayKey();
    const currentCount = state.dailyShopAdsDate === today ? state.dailyShopAdsCount : 0;
    if (currentCount >= SHOP_AD_DAILY_REWARDS.length) return 0;

    const reward = SHOP_AD_DAILY_REWARDS[currentCount];
    setState((prev) => {
      const count = prev.dailyShopAdsDate === today ? prev.dailyShopAdsCount : 0;
      if (count >= SHOP_AD_DAILY_REWARDS.length) return prev;
      return {
        ...prev,
        coins: prev.coins + SHOP_AD_DAILY_REWARDS[count],
        dailyShopAdsDate: today,
        dailyShopAdsCount: count + 1,
        lastShopAdAt: Date.now(),
      };
    });
    return reward;
  }, [state.dailyShopAdsCount, state.dailyShopAdsDate]);

  const resetShopAdCooldown = useCallback(() => {
    setState((prev) => ({
      ...prev,
      lastShopAdAt: null,
      lastHintAdAt: null,
    }));
  }, []);

  const setAppearance = useCallback((appearance: Appearance) => {
    setState((prev) => ({ ...prev, appearance }));
  }, []);

  const toggleHaptics = useCallback(() => {
    setState((prev) => ({ ...prev, hapticsEnabled: !prev.hapticsEnabled }));
  }, []);

  const triggerHaptic = useCallback(
    (type: 'light' | 'medium' | 'success' | 'error' = 'light') => {
      if (!state.hapticsEnabled || Platform.OS === 'web') return;
      try {
        if (type === 'light') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } else if (type === 'medium') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        } else if (type === 'success') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else if (type === 'error') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
      } catch {
        // Ignore haptics errors
      }
    },
    [state.hapticsEnabled]
  );

  const resetProgress = useCallback(() => {
    const fresh = createInitialPlayerState();
    setState(fresh);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(fresh)).catch(() => {});
  }, []);

  const xpForNextLevel = 100;
  const level = Math.floor(state.xp / xpForNextLevel) + 1;
  const xpInLevel = state.xp % xpForNextLevel;
  const canClaimDailyBonus = state.dailyBonusClaimedDate !== getTodayKey();

  const systemScheme = useColorScheme();
  const isDarkMode =
    state.appearance === 'dark' || (state.appearance === 'system' && systemScheme === 'dark');
  const activeTheme = useMemo(
    () => resolveTheme(state.equippedThemeId, isDarkMode),
    [state.equippedThemeId, isDarkMode]
  );
  const solitaireSkin = useMemo(
    () => getSolitaireSkin(state.equippedSkins.solitaire),
    [state.equippedSkins.solitaire]
  );
  const sudokuSkin = useMemo(
    () => getSudokuSkin(state.equippedSkins.sudoku),
    [state.equippedSkins.sudoku]
  );
  const crosswordSkin = useMemo(
    () => getCrosswordSkin(state.equippedSkins.crossword),
    [state.equippedSkins.crossword]
  );
  const heartsSkin = useMemo(
    () => getHeartsSkin(state.equippedSkins.hearts),
    [state.equippedSkins.hearts]
  );

  return (
    <PlayerContext.Provider
      value={{
        state,
        level,
        xpInLevel,
        xpForNextLevel,
        canClaimDailyBonus,
        activeTheme,
        isDarkMode,
        setAppearance,
        solitaireSkin,
        sudokuSkin,
        crosswordSkin,
        heartsSkin,
        addCoins,
        addHints,
        consumeHint,
        claimHintAdReward,
        claimDailyBonus,
        claimQuest,
        incrementQuestProgress,
        recordGameStart,
        recordGameWin,
        purchaseOrEquipTheme,
        purchaseOrEquipSkin,
        claimShopAdReward,
        resetShopAdCooldown,
        toggleHaptics,
        triggerHaptic,
        resetProgress,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}
