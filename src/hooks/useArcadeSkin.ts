import { useMemo } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { ArcadeSkin, getArcadeSkin } from '../data/extraSkins';
import { ExtraGameId } from '../games/registry';

/** The Shop skin currently equipped for one of the extra games. */
export function useArcadeSkin(game: ExtraGameId): ArcadeSkin {
  const { state } = usePlayer();
  const skinId = state.equippedSkins[game];
  return useMemo(() => getArcadeSkin(game, skinId), [game, skinId]);
}
