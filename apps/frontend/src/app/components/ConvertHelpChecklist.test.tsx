/**
 * Convert Help dialog — open/close mutation + required sections.
 *
 * [Corpus: journeys §UJ-088] [Corpus: ui-style]
 */

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ConvertHelpChecklist } from './ConvertHelpChecklist';
import { REQUIRED_OPERATOR_INSTRUCTION_IDS } from '@/utils/operatorInstructionsContent';

vi.mock('@/utils/operatorHelp', () => ({
  OPERATOR_ONE_PAGER_URL: '/help/operator-one-pager.md',
  OPERATOR_HANDBOOK_URL: '/help/operator-handbook.md',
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
      '/help/operator-one-pager.md',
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
});
