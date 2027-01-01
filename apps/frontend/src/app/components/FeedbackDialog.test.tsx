/**
 * Feedback dialog — open, submit, and cancel.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';

import { FeedbackDialog } from './FeedbackDialog';
import {
  FEEDBACK_DIALOG_INTRO,
  FEEDBACK_MESSAGE_REQUIRED,
  FEEDBACK_SUBMIT_LABEL,
} from '@/utils/betaFeedback';
import { findInternalDocRefs } from '@/utils/internalDocRefGuard';

vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}));

describe('FeedbackDialog', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
  });

  it('stays closed when isOpen is false', () => {
    render(<FeedbackDialog isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByTestId('feedback-dialog')).not.toBeInTheDocument();
  });

  it('opens with plain-language intro free of internal doc refs', () => {
    render(<FeedbackDialog isOpen onClose={vi.fn()} />);
    expect(screen.getByTestId('feedback-dialog')).toBeInTheDocument();
    expect(screen.getByText(FEEDBACK_DIALOG_INTRO)).toBeInTheDocument();
    expect(findInternalDocRefs(FEEDBACK_DIALOG_INTRO)).toEqual([]);
    expect(findInternalDocRefs(FEEDBACK_SUBMIT_LABEL)).toEqual([]);
  });

  it('blocks submit without a message (validation failure)', () => {
    const onClose = vi.fn();
    render(<FeedbackDialog isOpen onClose={onClose} />);

    // False: the browser does not follow the link.
    expect(fireEvent.click(screen.getByTestId('feedback-submit'))).toBe(false);
    expect(screen.getByText(FEEDBACK_MESSAGE_REQUIRED)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('opens the issue in a new tab and closes, with no error', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    // A browser always answers null for `noopener`, also when the tab opened.
    vi.spyOn(window, 'open').mockReturnValue(null);
    render(<FeedbackDialog isOpen onClose={onClose} />);

    await user.type(screen.getByLabelText('Message'), 'Map froze on convert');
    const submit = screen.getByTestId('feedback-submit');
    const url = new URL(submit.getAttribute('href') ?? '');
    expect(url.searchParams.get('labels')).toBe('beta-feedback');
    expect(url.searchParams.get('body') ?? '').toContain('Map froze on convert');
    expect(submit).toHaveAttribute('target', '_blank');
    const followsLink = fireEvent.click(submit);

    expect(toast.error).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledOnce();
    expect(followsLink).toBe(true);
  });

  it('cancels via Escape without submitting', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<FeedbackDialog isOpen onClose={onClose} />);

    expect(screen.getByTestId('feedback-dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});
