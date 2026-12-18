/**
 * Preferences display section: theme, colour vision, text size, the three
 * checkboxes, and the Beta switch. Each change is stored at once.
 * [Corpus: ui-style §Themes and display preferences] [Corpus: fr FR-083]
 * [Corpus: tech-spec TR-U01 TR-U02 TR-U06 TR-U10] [Corpus: tests]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { PreferencesDisplaySection } from './PreferencesDisplaySection';
import {
  BETA_FEATURE_NOTES,
  COLOUR_VISION_OPTIONS,
  DISPLAY_COPY,
  DISPLAY_PREFERENCES_STORAGE_KEY,
  TEXT_SIZE_OPTIONS,
  THEME_OPTIONS,
  defaultDisplayPreferences,
  readDisplayPreferences,
  writeDisplayPreferences,
} from '@/utils/displayPreferences';

const themeMock = vi.hoisted(() => ({
  theme: undefined as string | undefined,
  setTheme: vi.fn(),
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({ theme: themeMock.theme, setTheme: themeMock.setTheme }),
}));

function checkedIds(prefix: string, ids: readonly string[]): string[] {
  return ids.filter(
    (id) => (screen.getByTestId(`${prefix}-${id}`) as HTMLInputElement).checked,
  );
}

function checkedCards(ids: readonly string[]): string[] {
  return ids.filter(
    (id) => screen.getByTestId(`pref-cv-${id}`).getAttribute('aria-checked') === 'true',
  );
}

describe('PreferencesDisplaySection', () => {
  beforeEach(() => {
    localStorage.clear();
    themeMock.theme = undefined;
    themeMock.setTheme.mockClear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows the heading, the intro, and a label for each group', () => {
    render(<PreferencesDisplaySection />);

    const section = screen.getByTestId('preferences-display');
    expect(section).toHaveAccessibleName(DISPLAY_COPY.heading);
    expect(
      within(section).getByRole('heading', { level: 2, name: DISPLAY_COPY.heading }),
    ).toBeInTheDocument();
    expect(within(section).getByText(DISPLAY_COPY.intro)).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: DISPLAY_COPY.theme })).toBeVisible();
    expect(
      screen.getByRole('radiogroup', { name: DISPLAY_COPY.colourVision }),
    ).toBeVisible();
    expect(screen.getByRole('group', { name: DISPLAY_COPY.textSize })).toBeVisible();
    expect(within(section).getByText(DISPLAY_COPY.colourVisionHint)).toBeVisible();
  });

  describe('theme', () => {
    const themeIds = THEME_OPTIONS.map((option) => option.id);

    it('selects Match system when no theme is stored', () => {
      render(<PreferencesDisplaySection />);
      expect(checkedIds('pref-theme', themeIds)).toEqual(['system']);
    });

    it.each(themeIds)('selects the stored theme %s', (id) => {
      themeMock.theme = id;
      render(<PreferencesDisplaySection />);
      expect(checkedIds('pref-theme', themeIds)).toEqual([id]);
    });

    it.each(THEME_OPTIONS.filter((option) => option.id !== 'system'))(
      'calls setTheme with $id when $label is chosen',
      async ({ id, label }) => {
        const user = userEvent.setup();
        render(<PreferencesDisplaySection />);
        await user.click(screen.getByRole('radio', { name: label }));
        expect(themeMock.setTheme).toHaveBeenCalledTimes(1);
        expect(themeMock.setTheme).toHaveBeenCalledWith(id);
      },
    );

    it('calls setTheme with system when Match system is chosen', async () => {
      themeMock.theme = 'dark';
      const user = userEvent.setup();
      render(<PreferencesDisplaySection />);
      await user.click(screen.getByTestId('pref-theme-system'));
      expect(themeMock.setTheme).toHaveBeenCalledWith('system');
    });

    it('marks only the selected option with the selected border', () => {
      themeMock.theme = 'hc';
      render(<PreferencesDisplaySection />);
      const selected = screen.getByTestId('pref-theme-hc').closest('label');
      const other = screen.getByTestId('pref-theme-light').closest('label');
      expect(selected?.className).toContain('border-primary');
      expect(other?.className).not.toContain('border-primary');
      expect(other?.className).toContain('border-border');
    });
  });

  describe('colour vision', () => {
    const ids = COLOUR_VISION_OPTIONS.map((option) => option.id);

    it('selects Standard by default and shows a hint for each mode', () => {
      render(<PreferencesDisplaySection />);
      expect(checkedCards(ids)).toEqual(['std']);
      for (const option of COLOUR_VISION_OPTIONS) {
        const card = screen.getByTestId(`pref-cv-${option.id}`);
        expect(card).toHaveAttribute('role', 'radio');
        expect(card).toHaveTextContent(option.label);
        expect(card).toHaveTextContent(option.hint);
        // Four swatches that show this option's own colours.
        const swatches = card.querySelector(`[data-cv="${option.id}"]`);
        expect(swatches?.children).toHaveLength(4);
        expect(swatches).toHaveAttribute('aria-hidden', 'true');
      }
    });

    it.each(ids.filter((id) => id !== 'std'))('stores %s when chosen', async (id) => {
      const user = userEvent.setup();
      render(<PreferencesDisplaySection />);
      await user.click(screen.getByTestId(`pref-cv-${id}`));
      expect(readDisplayPreferences().colourVision).toBe(id);
      expect(checkedCards(ids)).toEqual([id]);
      expect(themeMock.setTheme).not.toHaveBeenCalled();
    });

    it('returns to Standard', async () => {
      writeDisplayPreferences({ colourVision: 'mono' });
      const user = userEvent.setup();
      render(<PreferencesDisplaySection />);
      expect(checkedCards(ids)).toEqual(['mono']);
      await user.click(screen.getByTestId('pref-cv-std'));
      expect(readDisplayPreferences().colourVision).toBe('std');
    });
  });

  describe('text size', () => {
    const ids = TEXT_SIZE_OPTIONS.map((option) => option.id);

    function pressedIds(): string[] {
      return ids.filter(
        (id) =>
          screen.getByTestId(`pref-text-size-${id}`).getAttribute('data-state') ===
          'on',
      );
    }

    it('selects Standard by default and shows a sample at each size', () => {
      render(<PreferencesDisplaySection />);
      expect(pressedIds()).toEqual(['standard']);
      for (const option of TEXT_SIZE_OPTIONS) {
        const item = screen.getByTestId(`pref-text-size-${option.id}`);
        expect(item).toHaveTextContent(option.label);
        const sample = within(item).getByText('Aa');
        expect(sample).toHaveAttribute('aria-hidden', 'true');
        expect(sample.style.fontSize).toBe(`${option.px}px`);
      }
    });

    it.each(ids.filter((id) => id !== 'standard'))(
      'stores %s when pressed',
      async (id) => {
        const user = userEvent.setup();
        render(<PreferencesDisplaySection />);
        await user.click(screen.getByTestId(`pref-text-size-${id}`));
        expect(readDisplayPreferences().textSize).toBe(id);
        expect(pressedIds()).toEqual([id]);
      },
    );

    it('keeps the size when the selected item is pressed again', async () => {
      const user = userEvent.setup();
      render(<PreferencesDisplaySection />);
      await user.click(screen.getByTestId('pref-text-size-large'));
      expect(pressedIds()).toEqual(['large']);
      const before = localStorage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY);

      await user.click(screen.getByTestId('pref-text-size-large'));
      expect(readDisplayPreferences().textSize).toBe('large');
      expect(pressedIds()).toEqual(['large']);
      expect(localStorage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY)).toBe(before);
    });
  });

  describe('checkboxes', () => {
    it.each([
      ['pref-larger-report-text', 'largerReportText', false],
      ['pref-underline-links', 'underlineLinks', true],
      ['pref-reduce-motion', 'reduceMotion', false],
    ] as const)('%s changes %s and changes back', async (testId, field, initial) => {
      const user = userEvent.setup();
      render(<PreferencesDisplaySection />);
      const box = screen.getByTestId(testId) as HTMLInputElement;
      expect(box.checked).toBe(initial);
      expect(box.closest('label')).toHaveTextContent(DISPLAY_COPY[field]);
      expect(box.closest('label')).toHaveTextContent(DISPLAY_COPY[`${field}Hint`]);

      await user.click(box);
      expect(box.checked).toBe(!initial);
      expect(readDisplayPreferences()).toEqual({
        ...defaultDisplayPreferences(),
        [field]: !initial,
      });

      await user.click(box);
      expect(box.checked).toBe(initial);
      expect(readDisplayPreferences()).toEqual(defaultDisplayPreferences());
    });
  });

  describe('Beta features', () => {
    it('lists what the switch adds to the menu', () => {
      render(<PreferencesDisplaySection />);
      expect(screen.getByText(DISPLAY_COPY.betaAdds)).toBeVisible();
      const items = within(screen.getByTestId('pref-beta-adds')).getAllByRole(
        'listitem',
      );
      expect(items.map((item) => item.firstChild?.textContent)).toEqual(
        BETA_FEATURE_NOTES.map((note) => note.label),
      );
      for (const note of BETA_FEATURE_NOTES) {
        expect(screen.getByText(note.hint)).toBeVisible();
      }
    });

    it('is off by default and says Off', () => {
      render(<PreferencesDisplaySection />);
      const toggle = screen.getByRole('switch', { name: DISPLAY_COPY.showBeta });
      expect(toggle).toBe(screen.getByTestId('pref-show-beta'));
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      const state = screen.getByTestId('pref-show-beta-state');
      expect(state).toHaveTextContent(/^Off$/);
      expect(state.className).toContain('text-secondary-text');
      expect(state.className).not.toContain('text-success-text');
      expect(screen.getByText(DISPLAY_COPY.showBetaHint)).toBeVisible();
    });

    it('turns on, says On, stores the change, and turns off again', async () => {
      const user = userEvent.setup();
      render(<PreferencesDisplaySection />);
      const toggle = screen.getByTestId('pref-show-beta');
      const state = screen.getByTestId('pref-show-beta-state');

      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-checked', 'true');
      expect(state).toHaveTextContent(/^On$/);
      expect(state.className).toContain('text-success-text');
      expect(state.className).not.toContain('text-secondary-text');
      expect(readDisplayPreferences().showBeta).toBe(true);

      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      expect(state).toHaveTextContent(/^Off$/);
      expect(readDisplayPreferences().showBeta).toBe(false);
    });

    it('starts on when the stored preference is on', () => {
      writeDisplayPreferences({ showBeta: true });
      render(<PreferencesDisplaySection />);
      expect(screen.getByTestId('pref-show-beta')).toHaveAttribute(
        'aria-checked',
        'true',
      );
      expect(screen.getByTestId('pref-show-beta-state')).toHaveTextContent(/^On$/);
    });
  });

  it('follows a change made elsewhere in this tab', () => {
    render(<PreferencesDisplaySection />);
    act(() => {
      writeDisplayPreferences({ showBeta: true, underlineLinks: false });
    });
    expect(screen.getByTestId('pref-show-beta-state')).toHaveTextContent(/^On$/);
    expect(
      (screen.getByTestId('pref-underline-links') as HTMLInputElement).checked,
    ).toBe(false);
  });
});
