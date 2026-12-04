import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { MultiTacModeControl } from './MultiTacModeControl';

describe('MultiTacModeControl', () => {
  it('S: toggles on', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<MultiTacModeControl checked={false} onChange={onChange} />);
    await user.click(screen.getByTestId('multi-tac-mode-toggle'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('F: disabled does not fire', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<MultiTacModeControl checked={false} onChange={onChange} disabled />);
    await user.click(screen.getByTestId('multi-tac-mode-toggle'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
