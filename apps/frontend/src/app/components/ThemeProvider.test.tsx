import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from './ThemeProvider';
import { ThemeToggle } from './ThemeToggle';
import {
  DISPLAY_PREFERENCES_STORAGE_KEY,
  writeDisplayPreferences,
} from '@/utils/displayPreferences';

/** Remove what the provider writes to `<html>` so cases do not leak. */
function resetRoot() {
  const root = document.documentElement;
  root.removeAttribute('class');
  root.removeAttribute('style');
  for (const key of Object.keys(root.dataset)) {
    root.removeAttribute(`data-${key}`);
  }
}

describe('ThemeProvider Component', () => {
  beforeEach(() => {
    localStorage.clear();
    resetRoot();
  });

  afterEach(() => {
    resetRoot();
  });

  it('should render with children', () => {
    const { container } = render(
      <ThemeProvider>
        <div>Test Child</div>
      </ThemeProvider>,
    );

    expect(container.querySelector('div')).toBeTruthy();
  });

  it('should apply theme context', () => {
    const { container } = render(
      <ThemeProvider>
        <div className="test-element">Content</div>
      </ThemeProvider>,
    );

    expect(container.querySelector('.test-element')).toBeTruthy();
  });

  // [Corpus: ui-style §Themes and display preferences] [Corpus: tech-spec TR-U01]
  it('follows the device setting by default and writes the theme as class and data-theme', async () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    // setup.ts mocks matchMedia with matches:false, so the device theme is light.
    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    });
    expect(document.documentElement).toHaveClass('light');
    expect(screen.getByTestId('theme-toggle')).toHaveAttribute('aria-checked', 'false');
  });

  it.each([
    ['dark', 'light'],
    ['hc', 'hcd'],
    ['hcd', 'hc'],
  ])(
    'restores the stored theme %s and the switch changes it to %s',
    async (stored, next) => {
      localStorage.setItem('theme', stored);
      const user = userEvent.setup();
      render(
        <ThemeProvider>
          <ThemeToggle />
        </ThemeProvider>,
      );

      await waitFor(() => {
        expect(document.documentElement).toHaveAttribute('data-theme', stored);
      });
      expect(document.documentElement).toHaveClass(stored);

      await user.click(screen.getByTestId('theme-toggle'));
      await waitFor(() => {
        expect(document.documentElement).toHaveAttribute('data-theme', next);
      });
      expect(document.documentElement).toHaveClass(next);
      expect(document.documentElement).not.toHaveClass(stored);
      expect(localStorage.getItem('theme')).toBe(next);
    },
  );

  it('writes the default display preferences to <html>', () => {
    render(
      <ThemeProvider>
        <div />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset).toMatchObject({
      cv: 'std',
      textSize: 'standard',
      reportText: 'standard',
      underlineLinks: 'true',
      reduceMotion: 'false',
    });
  });

  it('writes stored display preferences to <html>', () => {
    localStorage.setItem(
      DISPLAY_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        colourVision: 'mono',
        textSize: 'large',
        largerReportText: true,
        underlineLinks: false,
        reduceMotion: true,
      }),
    );
    render(
      <ThemeProvider>
        <div />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset).toMatchObject({
      cv: 'mono',
      textSize: 'large',
      reportText: 'large',
      underlineLinks: 'false',
      reduceMotion: 'true',
    });
  });

  it('applies a display preference change at once', () => {
    render(
      <ThemeProvider>
        <div />
      </ThemeProvider>,
    );
    expect(document.documentElement.dataset.cv).toBe('std');

    act(() => {
      writeDisplayPreferences({ colourVision: 'rg', textSize: 'extra-large' });
    });

    expect(document.documentElement.dataset.cv).toBe('rg');
    expect(document.documentElement.dataset.textSize).toBe('extra-large');
  });
});
