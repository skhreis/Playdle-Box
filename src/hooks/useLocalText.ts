import { useCallback } from 'react';
import { useLanguage } from '../context/LanguageContext';

/**
 * Inline English/Arabic text for game-specific UI strings, so each game keeps
 * its own wording next to its code instead of growing the shared translation
 * file. Usage: `const L = useLocalText(); L('Your turn', 'دورك')`.
 */
export function useLocalText() {
  const { language } = useLanguage();
  return useCallback((en: string, ar: string) => (language === 'ar' ? ar : en), [language]);
}
