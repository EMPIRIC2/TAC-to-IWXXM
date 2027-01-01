import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Switch } from './switch';

describe('Form Basics UI Wrappers', () => {
  it('renders switch slot and supports disabled state', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Switch aria-label="Auto-convert" />);

    const enabledSwitch = screen.getByRole('switch', { name: 'Auto-convert' });
    expect(enabledSwitch).toHaveAttribute('data-slot', 'switch');
    expect(enabledSwitch).toHaveAttribute('data-state', 'unchecked');

    await user.click(enabledSwitch);
    expect(enabledSwitch).toHaveAttribute('data-state', 'checked');

    rerender(<Switch aria-label="Auto-convert" disabled />);
    const disabledSwitch = screen.getByRole('switch', { name: 'Auto-convert' });
    expect(disabledSwitch).toBeDisabled();
  });
});
