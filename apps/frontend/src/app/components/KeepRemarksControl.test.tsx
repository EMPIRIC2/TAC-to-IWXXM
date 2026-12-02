import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KeepRemarksControl, KEEP_REMARKS_LABEL } from './KeepRemarksControl';

describe('KeepRemarksControl', () => {
  it('S', () => {
    render(<KeepRemarksControl checked onChange={vi.fn()} />);
    expect(screen.getByTestId('keep-remarks-toggle')).toBeChecked();
    expect(screen.getByText(KEEP_REMARKS_LABEL)).toBeInTheDocument();
  });
  it('M update', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<KeepRemarksControl checked onChange={onChange} />);
    await user.click(screen.getByTestId('keep-remarks-toggle'));
    expect(onChange).toHaveBeenCalledWith(false);
  });
  it('F disabled', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<KeepRemarksControl checked={false} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('keep-remarks-toggle'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
