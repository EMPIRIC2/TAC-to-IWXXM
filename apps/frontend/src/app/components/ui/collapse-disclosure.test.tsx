import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { HoverCard, HoverCardContent, HoverCardTrigger } from './hover-card';

describe('Collapse and Disclosure UI Wrappers', () => {
  it('shows hover card content on hover', async () => {
    const user = userEvent.setup();
    render(
      <HoverCard openDelay={0} closeDelay={0}>
        <HoverCardTrigger>Hover me</HoverCardTrigger>
        <HoverCardContent>Hover details</HoverCardContent>
      </HoverCard>,
    );

    const trigger = screen.getByText('Hover me');
    await user.hover(trigger);

    await waitFor(() => {
      expect(screen.getByText('Hover details')).toBeInTheDocument();
    });
  });
});
