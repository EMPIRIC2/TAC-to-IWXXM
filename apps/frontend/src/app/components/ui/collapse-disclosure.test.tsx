import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './collapsible';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './hover-card';

describe('Collapse and Disclosure UI Wrappers', () => {
  it('toggles collapsible content from trigger click', async () => {
    const user = userEvent.setup();
    render(
      <Collapsible>
        <CollapsibleTrigger>Details</CollapsibleTrigger>
        <CollapsibleContent>Hidden details</CollapsibleContent>
      </Collapsible>,
    );

    const trigger = screen.getByRole('button', { name: 'Details' });
    expect(trigger).toHaveAttribute('data-slot', 'collapsible-trigger');
    expect(screen.queryByText('Hidden details')).not.toBeInTheDocument();

    await user.click(trigger);
    expect(screen.getByText('Hidden details')).toBeInTheDocument();
  });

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
