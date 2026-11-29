import { useMemo } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { ArcadeSkin, getArcadeSkin, toDarkArcadeSkin } from '../data/extraSkins';
import { ExtraGameId } from '../games/registry';

/** The Shop skin currently equipped for one of the extra games (night version in dark mode). */
export function useArcadeSkin(game: ExtraGameId): ArcadeSkin {
  const { state, isDarkMode } = usePlayer();
  const skinId = state.equippedSkins[game];
  return useMemo(() => {
    const skin = getArcadeSkin(game, skinId);
    return isDarkMode ? toDarkArcadeSkin(skin) : skin;
  }, [game, skinId, isDarkMode]);
}
