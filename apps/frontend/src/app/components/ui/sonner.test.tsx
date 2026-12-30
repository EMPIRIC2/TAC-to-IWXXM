/**
 * Messages follow the theme: dark on the two dark themes, light on the others.
 * [Corpus: ui-style §Themes and display preferences]
 */
import { render } from '@testing-library/react';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';

import { Toaster } from './sonner';

const theme = vi.hoisted(() => ({ resolvedTheme: 'light' }));
vi.mock('next-themes', () => ({ useTheme: () => theme }));

describe('Toaster', () => {
  it.each([
    ['light', 'light'],
    ['hc', 'light'],
    ['dark', 'dark'],
    ['hcd', 'dark'],
  ])('in the theme %s shows a %s message', async (resolvedTheme, expected) => {
    theme.resolvedTheme = resolvedTheme;
    render(<Toaster />);
    toast('Saved');
    await vi.waitFor(() =>
      expect(document.querySelector('[data-sonner-toaster]')).toHaveAttribute(
        'data-sonner-theme',
        expected,
      ),
    );
  });
});
