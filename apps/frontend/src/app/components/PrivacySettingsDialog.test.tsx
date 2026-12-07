/**
 * Privacy settings dialog — Escape dismissal (F22 / TC-F22-002, issue #1805).
 *
 * [Corpus: product §F22] [Corpus: ui-style]
 */

import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { PrivacySettingsDialog } from './PrivacySettingsDialog';
import { openThenEscapeBeforeLayerSettles } from '@/test/dialogEscapeRace';

/** Mirrors FileConverterView.tsx: footer button bound to isOpen state. */
function PrivacyHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Open privacy settings"
        onClick={() => setOpen(true)}
      >
        Privacy settings
      </button>
      <PrivacySettingsDialog isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}

describe('PrivacySettingsDialog', () => {
  it('#1805: Escape dismisses on first and second open, even before the Radix layer settles', async () => {
    render(<PrivacyHarness />);
    const isMounted = () => screen.queryByTestId('privacy-settings-dialog') !== null;
    const openButton = screen.getByRole('button', { name: 'Open privacy settings' });

    await openThenEscapeBeforeLayerSettles(openButton, isMounted);
    await waitFor(() => expect(isMounted()).toBe(false));

    await openThenEscapeBeforeLayerSettles(openButton, isMounted);
    await waitFor(() => expect(isMounted()).toBe(false));
  });

  it('#1805: Escape after the layer settles closes once and the dialog can reopen', async () => {
    const user = userEvent.setup();
    render(<PrivacyHarness />);
    const openButton = screen.getByRole('button', { name: 'Open privacy settings' });
    await user.click(openButton);
    expect(screen.getByTestId('privacy-settings-dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('privacy-settings-dialog')).not.toBeInTheDocument();
    // Opposite state: reopen works after an Escape close.
    await user.click(openButton);
    expect(screen.getByTestId('privacy-settings-dialog')).toBeInTheDocument();
  });
});
