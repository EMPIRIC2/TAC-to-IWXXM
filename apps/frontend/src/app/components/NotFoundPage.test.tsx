import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { NotFoundPage } from './NotFoundPage';

describe('NotFoundPage', () => {
  it('names the problem and opens Convert without a page load', async () => {
    const onOpenConvert = vi.fn();
    render(<NotFoundPage onOpenConvert={onOpenConvert} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Page not found',
    );
    const link = screen.getByTestId('not-found-open-convert');
    expect(link).toHaveAttribute('href', '/');
    await userEvent.setup().click(link);
    expect(onOpenConvert).toHaveBeenCalledTimes(1);
  });
});
