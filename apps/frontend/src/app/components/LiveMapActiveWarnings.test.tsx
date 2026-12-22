/**
 * Active warnings strip (F37).
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { WarningCard } from '@/utils/liveMapActiveWarnings';
import { LiveMapActiveWarnings } from './LiveMapActiveWarnings';

const sigmet: WarningCard = {
  id: 'sigmet-1',
  product: 'sigmet',
  productLabel: 'SIGMET',
  title: 'Piarco FIR (TTZP) · SIGMET 3',
  validTo: '16:00Z · 3 h left',
  summary: 'Thunderstorms, tops FL400',
  severity: 0,
  validToMs: 1,
  placeKey: 'TTZP-3',
};
const silent: WarningCard = {
  id: 'silent-MKJP',
  product: 'silent',
  productLabel: 'Station silent',
  title: 'MKJP',
  validTo: '',
  summary: 'Grade F, no METAR in the last 6 h.',
  severity: 5,
  validToMs: null,
  placeKey: 'MKJP',
};

describe('LiveMapActiveWarnings', () => {
  it('shows the empty state and the show-all link', async () => {
    const onShowAll = vi.fn();
    const user = userEvent.setup();
    render(<LiveMapActiveWarnings cards={[]} onShowAll={onShowAll} />);
    expect(screen.getByTestId('live-map-warnings-empty')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-warnings-count')).toHaveTextContent(
      '0 active warnings',
    );
    await user.click(screen.getByTestId('live-map-warnings-show-all'));
    expect(onShowAll).toHaveBeenCalled();
  });

  it('lists warning and silent-station cards with the count', () => {
    render(<LiveMapActiveWarnings cards={[sigmet, silent]} onShowAll={vi.fn()} />);
    const cards = screen.getAllByTestId('live-map-warning-card');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent('SIGMET');
    expect(cards[0]).toHaveTextContent('3 h left');
    expect(cards[1]).toHaveAttribute('data-product', 'silent');
    expect(cards[1]).not.toHaveTextContent('left');
    expect(screen.getByTestId('live-map-warnings-count')).toHaveTextContent(
      '1 active warning · 1 silent station',
    );
  });
});
