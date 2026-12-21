import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { useEffect, type ReactNode } from 'react';

import { useDisplayPreferences } from '@/hooks/useDisplayPreferences';
import { applyDisplayPreferences, THEME_IDS } from '@/utils/displayPreferences';

/**
 * App-wide theme and display preferences.
 *
 * The theme (light, dark, hc, hcd) is written to `<html>` as `data-theme`
 * and as a class, so `dark:` variants keep working. The default follows the
 * device setting. Colour vision, text size, underline links and reduce
 * motion are written as data attributes.
 * [Corpus: ui-style §Themes and display preferences] [Corpus: tech-spec TR-U01]
 *
 * @param children - React tree to wrap.
 * @example
 * const _ = true;
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preferences] = useDisplayPreferences();

  useEffect(() => {
    applyDisplayPreferences(preferences);
  }, [preferences]);

  return (
    <NextThemesProvider
      attribute={['class', 'data-theme']}
      themes={THEME_IDS}
      defaultTheme="system"
      enableSystem
    >
      {children}
    </NextThemesProvider>
  );
}
