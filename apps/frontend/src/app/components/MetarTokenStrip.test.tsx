/**
 * METAR token strip interaction tests.
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MetarTokenStrip } from './MetarTokenStrip';

describe('MetarTokenStrip', () => {
  const report = 'METAR KJFK 121251Z 18004KT 10SM';
  const segments = [
    { start: 0, end: 5, code: 'METAR', explanation: 'Report type' },
    { start: 6, end: 10, code: 'KJFK', explanation: 'Station' },
    { start: 11, end: 18, code: '121251Z', explanation: 'Time' },
    { start: 19, end: 26, code: '18004KT', explanation: 'Wind' },
    { start: 27, end: 31, code: '10SM', explanation: 'Visibility' },
  ];

  it('S — renders clickable tokens from segment offsets', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <MetarTokenStrip reportText={report} segments={segments} onSelect={onSelect} />,
    );
    expect(screen.getByTestId('metar-token-strip')).toBeInTheDocument();
    const chips = screen.getAllByTestId('metar-token-chip');
    expect(chips).toHaveLength(5);
    await user.click(screen.getByRole('button', { name: 'KJFK' }));
    expect(onSelect).toHaveBeenCalledWith({
      start: 6,
      end: 10,
      code: 'KJFK',
    });
  });

  it('V− — hides when report text is blank', () => {
    const { container } = render(<MetarTokenStrip reportText="" segments={segments} />);
    expect(container.firstChild).toBeNull();
  });

  it('V− — hides when segment list is empty', () => {
    const { container } = render(<MetarTokenStrip reportText={report} segments={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('M — highlights chip when selection overlaps segment offsets', () => {
    render(
      <MetarTokenStrip
        reportText={report}
        segments={segments}
        selectedStart={6}
        selectedEnd={10}
      />,
    );
    const kJfk = screen.getByRole('button', { name: 'KJFK' });
    expect(kJfk).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'METAR' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('F — skips empty slices and renders trailing report text', () => {
    const gapSegments = [
      { start: 0, end: 5, code: 'METAR', explanation: 'Report type' },
      { start: 6, end: 6, code: '', explanation: 'empty slice' },
      { start: 6, end: 10, code: 'KJFK', explanation: 'Station' },
    ];
    render(<MetarTokenStrip reportText="METAR KJFK tail" segments={gapSegments} />);
    expect(screen.getByText('tail')).toBeInTheDocument();
    expect(screen.getAllByTestId('metar-token-chip')).toHaveLength(2);
  });
});
