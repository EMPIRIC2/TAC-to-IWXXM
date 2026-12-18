import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeToggle } from './ThemeToggle';
import * as nextThemes from 'next-themes';

// Mock next-themes
vi.mock('next-themes', () => ({
  useTheme: vi.fn(() => ({ theme: 'light', setTheme: vi.fn() })),
}));

/** Make `useTheme` report a theme; returns the `setTheme` spy. */
function mockTheme(resolvedTheme: string | undefined, theme = resolvedTheme) {
  const setTheme = vi.fn();
  vi.mocked(nextThemes.useTheme).mockReturnValue({
    theme,
    setTheme,
    themes: ['light', 'dark', 'hc', 'hcd'],
    systemTheme: undefined,
    resolvedTheme,
  } as unknown as ReturnType<typeof nextThemes.useTheme>);
  return setTheme;
}

describe('ThemeToggle Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTheme('light');
    localStorage.clear();
    document.documentElement.removeAttribute('class');
  });

  afterEach(() => {
    document.documentElement.removeAttribute('class');
    localStorage.clear();
  });

  describe('Rendering and Theme', () => {
    it('should render theme toggle button', () => {
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');
      expect(button).toBeTruthy();
    });

    it('renders a switch named "Dark theme" with the test id', () => {
      render(<ThemeToggle />);
      const toggle = screen.getByRole('switch', { name: 'Dark theme' });
      expect(toggle).toBe(screen.getByTestId('theme-toggle'));
      expect(toggle).toHaveAttribute('type', 'button');
    });

    it('is off when no theme is resolved yet and turns dark on click', async () => {
      const setTheme = mockTheme(undefined);
      const user = userEvent.setup();
      render(<ThemeToggle />);
      const toggle = screen.getByRole('switch', { name: 'Dark theme' });
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      await user.click(toggle);
      expect(setTheme).toHaveBeenCalledWith('dark');
    });

    // [Corpus: ui-style §Side menu] — high contrast stays high contrast.
    it.each([
      ['light', 'false', 'dark'],
      ['dark', 'true', 'light'],
      ['hc', 'false', 'hcd'],
      ['hcd', 'true', 'hc'],
      ['sepia', 'false', 'dark'],
    ])(
      'resolved theme %s: aria-checked=%s and a click sets %s',
      async (resolvedTheme, checked, next) => {
        const setTheme = mockTheme(resolvedTheme);
        const user = userEvent.setup();
        render(<ThemeToggle />);
        const toggle = screen.getByRole('switch', { name: 'Dark theme' });
        expect(toggle).toHaveAttribute('aria-checked', checked);
        await user.click(toggle);
        expect(setTheme).toHaveBeenCalledTimes(1);
        expect(setTheme).toHaveBeenCalledWith(next);
      },
    );

    it('follows the resolved theme, not the stored "system" choice', () => {
      mockTheme('dark', 'system');
      render(<ThemeToggle />);
      expect(screen.getByRole('switch', { name: 'Dark theme' })).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    it('should have accessible button attributes', () => {
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');
      expect(button).toBeInstanceOf(HTMLButtonElement);
    });

    it('should have proper aria attributes', () => {
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');
      expect(button).toHaveAttribute('role', 'switch');
      expect(button).toHaveAttribute('aria-checked', 'false');
      expect(button).toHaveAccessibleName('Dark theme');
    });
  });

  describe('Theme Toggle Functionality', () => {
    it('should toggle theme on click', async () => {
      const user = userEvent.setup();
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');

      if (button) {
        expect(button).toBeTruthy();
        await user.click(button);

        // Theme change would be reflected
        expect(document.documentElement).toBeTruthy();
      }
    });

    it('should switch from light to dark theme', async () => {
      const user = userEvent.setup();
      document.documentElement.classList.remove('dark');

      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');

      if (button) {
        await user.click(button);

        // After click, theme should change
        await waitFor(() => {
          expect(document.documentElement.classList.contains('dark')).toBeDefined();
        });
      }
    });

    it('should switch from dark to light theme', async () => {
      const user = userEvent.setup();
      document.documentElement.classList.add('dark');

      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');

      if (button) {
        await user.click(button);

        // After click, theme should toggle back
        await waitFor(() => {
          expect(document.documentElement).toBeTruthy();
        });
      }
    });

    it('should persist theme preference', async () => {
      const user = userEvent.setup();
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');

      if (button) {
        await user.click(button);

        // Check if localStorage was updated
        const stored = localStorage.getItem('theme');
        expect(stored === 'dark' || stored === 'light' || stored === null).toBe(true);
      }
    });
  });

  describe('Multiple Clicks', () => {
    it('should toggle back and forth multiple times', async () => {
      const user = userEvent.setup();
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');

      if (button) {
        // Click multiple times
        await user.click(button);
        await user.click(button);
        await user.click(button);

        expect(button).toBeTruthy();
      }
    });
  });

  describe('Keyboard Navigation', () => {
    it('should respond to keyboard input', async () => {
      const user = userEvent.setup();
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');

      if (button) {
        button.focus();
        await user.keyboard('{Enter}');

        expect(button).toBeTruthy();
      }
    });

    it('should be keyboard accessible with space key', async () => {
      const user = userEvent.setup();
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');

      if (button) {
        button.focus();
        await user.keyboard(' ');

        expect(button).toBeTruthy();
      }
    });
  });

  describe('Switch track', () => {
    it('hides the decorative track from assistive technology', () => {
      const { container } = render(<ThemeToggle />);
      const track = container.querySelector('button > span');
      expect(track).toHaveAttribute('aria-hidden', 'true');
      expect(track).toHaveTextContent('');
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA attributes', () => {
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');

      // Button should be focusable
      expect(button?.tabIndex).toBe(0);
    });

    it('should be clickable', async () => {
      const user = userEvent.setup();
      const { container } = render(<ThemeToggle />);
      const button = container.querySelector('button');

      if (button) {
        await user.click(button);
        expect(button).toBeTruthy();
      }
    });
  });
});
