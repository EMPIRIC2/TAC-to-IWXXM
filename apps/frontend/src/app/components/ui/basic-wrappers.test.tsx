import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { Badge } from './badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './card';

describe('basic UI wrappers', () => {
  it('renders all card slots', () => {
    const { container } = render(
      <Card>
        <CardHeader>
          <CardTitle>Flight Summary</CardTitle>
          <CardDescription>Details</CardDescription>
          <CardAction>Action</CardAction>
        </CardHeader>
        <CardContent>Body</CardContent>
        <CardFooter>Footer</CardFooter>
      </Card>,
    );

    expect(container.querySelector('[data-slot="card"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="card-header"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="card-title"]')).toHaveTextContent(
      'Flight Summary',
    );
    expect(container.querySelector('[data-slot="card-description"]')).toHaveTextContent(
      'Details',
    );
    expect(container.querySelector('[data-slot="card-action"]')).toHaveTextContent(
      'Action',
    );
    expect(container.querySelector('[data-slot="card-content"]')).toHaveTextContent(
      'Body',
    );
    expect(container.querySelector('[data-slot="card-footer"]')).toHaveTextContent(
      'Footer',
    );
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
