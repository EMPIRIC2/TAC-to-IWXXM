import { useTheme } from 'next-themes';

import { SHELL_DARK_THEME_LABEL } from '@/utils/shellNav';

/** Theme to set when the switch changes, by current theme. */
const TOGGLED_THEME: Record<string, string> = {
  light: 'dark',
  dark: 'light',
  hc: 'hcd',
  hcd: 'hc',
};

/**
 * "Dark theme" switch in the side menu tools block. High contrast stays
 * high contrast: the switch changes only light and dark.
 * [Corpus: ui-style §Side menu]
 * @example
 * const _ = true;
 */
export function ThemeToggle() {
  const { resolvedTheme = 'light', setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark' || resolvedTheme === 'hcd';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      data-testid="theme-toggle"
      className="flex min-h-control cursor-pointer items-center justify-between px-1 text-nav font-normal text-secondary-text"
      onClick={() => setTheme(TOGGLED_THEME[resolvedTheme] ?? 'dark')}
    >
      {SHELL_DARK_THEME_LABEL}
      <span
        aria-hidden="true"
        className={`flex h-[20px] w-[34px] rounded-full p-[2px] ${
          isDark ? 'justify-end bg-primary' : 'justify-start bg-border'
        }`}
      >
        <span className="size-[16px] rounded-full bg-card" />
      </span>
    </button>
  );
}
