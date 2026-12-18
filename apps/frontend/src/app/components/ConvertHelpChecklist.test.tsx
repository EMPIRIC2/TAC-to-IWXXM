/**
 * Convert Help dialog — open/close mutation + required sections.
 *
 * [Corpus: journeys §UJ-088] [Corpus: ui-style]
 */

import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ConvertHelpChecklist } from './ConvertHelpChecklist';
import { REQUIRED_OPERATOR_INSTRUCTION_IDS } from '@/utils/operatorInstructionsContent';
import { openThenEscapeBeforeLayerSettles } from '@/test/dialogEscapeRace';

/** Mirrors App.tsx / FileConverterView.tsx: a Help button bound to open state. */
function HelpHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-testid="convert-help-open"
        onClick={() => setOpen(true)}
      >
        Help
      </button>
      <ConvertHelpChecklist open={open} onOpenChange={setOpen} />
    </>
  );
}

vi.mock('@/utils/operatorHelp', () => ({
  OPERATOR_ONE_PAGER_URL: '/help-files/operator-one-pager.md',
  OPERATOR_HANDBOOK_URL: '/help-files/operator-handbook.md',
}));

describe('ConvertHelpChecklist', () => {
  it('S: opens with every required instruction section visible', () => {
    render(<ConvertHelpChecklist open onOpenChange={() => undefined} />);
    const dialog = screen.getByTestId('convert-help-checklist');
    expect(dialog).toBeInTheDocument();
    for (const id of REQUIRED_OPERATOR_INSTRUCTION_IDS) {
      expect(
        within(dialog).getByTestId(`convert-help-section-${id}`),
      ).toBeInTheDocument();
    }
    expect(within(dialog).getByTestId('operator-help-link')).toHaveAttribute(
      'href',
      '/help-files/operator-one-pager.md',
    );
  });

  it('M: Got it closes the dialog (open → closed)', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <ConvertHelpChecklist open onOpenChange={onOpenChange} />,
    );
    expect(screen.getByTestId('convert-help-checklist')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    rerender(<ConvertHelpChecklist open={false} onOpenChange={onOpenChange} />);
    expect(screen.queryByTestId('convert-help-checklist')).not.toBeInTheDocument();
  });

  it('F: closed state does not expose instruction sections', () => {
    render(<ConvertHelpChecklist open={false} onOpenChange={() => undefined} />);
    expect(screen.queryByTestId('convert-help-checklist')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('convert-help-section-paste-tac'),
    ).not.toBeInTheDocument();
  });

  it('V+: Convert vs Validate and soft-preview copy are present when open', () => {
    render(<ConvertHelpChecklist open onOpenChange={() => undefined} />);
    expect(screen.getByText('Convert vs Validate IWXXM')).toBeInTheDocument();
    expect(screen.getByText('Soft preview vs Convert')).toBeInTheDocument();
    expect(screen.getByText(/bulletin_date/i)).toBeInTheDocument();
  });

  it('#1805: Escape dismisses on first and second open, even before the Radix layer settles', async () => {
    render(<HelpHarness />);
    const isMounted = () => screen.queryByTestId('convert-help-checklist') !== null;
    const openButton = screen.getByTestId('convert-help-open');

    await openThenEscapeBeforeLayerSettles(openButton, isMounted);
    await waitFor(() => expect(isMounted()).toBe(false));

    await openThenEscapeBeforeLayerSettles(openButton, isMounted);
    await waitFor(() => expect(isMounted()).toBe(false));
  });

  it('#1805: Escape pressed after the layer settles still closes (no double dismiss)', async () => {
    const user = userEvent.setup();
    render(<HelpHarness />);
    await user.click(screen.getByTestId('convert-help-open'));
    expect(screen.getByTestId('convert-help-checklist')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('convert-help-checklist')).not.toBeInTheDocument();
    // Opposite state: reopen works after an Escape close.
    await user.click(screen.getByTestId('convert-help-open'));
    expect(screen.getByTestId('convert-help-checklist')).toBeInTheDocument();
  });
});
