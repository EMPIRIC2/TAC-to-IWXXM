import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { Badge } from './badge';
import { Card } from './card';

describe('basic UI wrappers', () => {
  it('renders a card', () => {
    render(<Card>Body</Card>);
    expect(screen.getByText('Body')).toHaveAttribute('data-slot', 'card');
  });

  it('supports badge variants and asChild slotting', () => {
    const { rerender } = render(<Badge variant="secondary">Queued</Badge>);
    const badge = screen.getByText('Queued');
    expect(badge).toHaveAttribute('data-slot', 'badge');
    expect(badge.className).toContain('bg-secondary');

    rerender(
      <Badge asChild variant="outline">
        <a href="/status">Status</a>
      </Badge>,
    );

    const link = screen.getByRole('link', { name: 'Status' });
    expect(link).toHaveAttribute('data-slot', 'badge');
    expect(link.className).toContain('text-foreground');
  });
});
