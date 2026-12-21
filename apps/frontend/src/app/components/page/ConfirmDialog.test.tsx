/**
 * Confirm dialog Escape: closes even when pressed before the Radix layer
 * settles (TC-UIR3-KB-005, #1805), once per press, and focus goes back.
 * [Corpus: ui-style §Dialogs] [Corpus: tech-spec TR-U03]
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { openThenEscapeBeforeLayerSettles } from '@/test/dialogEscapeRace';

import { ConfirmDialog } from './ConfirmDialog';

/** A Delete button that opens the confirm dialog. */
function Harness({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Delete
      </button>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          onOpenChange?.(next);
          setOpen(next);
        }}
        title="Delete it?"
        body="This cannot be undone."
        confirmLabel="Delete it"
        onConfirm={vi.fn()}
        testId="confirm"
      />
    </>
  );
}

describe('ConfirmDialog Escape', () => {
  it('closes on Escape pressed before the Radix layer settles', async () => {
    render(<Harness />);
    const isMounted = () => screen.queryByTestId('confirm') !== null;
    const open = screen.getByRole('button', { name: 'Delete' });
    await openThenEscapeBeforeLayerSettles(open, isMounted);
    await waitFor(() => expect(isMounted()).toBe(false));
    await openThenEscapeBeforeLayerSettles(open, isMounted);
    await waitFor(() => expect(isMounted()).toBe(false));
  });

  it('reports one close per Escape and gives focus back to Delete', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onOpenChange={onOpenChange} />);
    const open = screen.getByRole('button', { name: 'Delete' });
    await user.click(open);
    await screen.findByTestId('confirm');
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByTestId('confirm')).not.toBeInTheDocument(),
    );
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(open).toHaveFocus();
  });

  it('leaves other keys alone', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await screen.findByTestId('confirm');
    await user.keyboard('{Tab}');
    expect(screen.getByTestId('confirm')).toBeInTheDocument();
  });
});
