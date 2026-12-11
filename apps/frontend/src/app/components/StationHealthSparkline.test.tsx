/**
 * TC-SH-017 - sparkline and history block.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  StationHealthPanelHistory,
  StationHealthSparkline,
} from './StationHealthSparkline';

const points = [
  {
    t: '2026-11-01T00:00:00Z',
    score_pct: 90,
    band: 'A',
    numerator: 9,
    denominator: 10,
  },
  {
    t: '2026-11-02T00:00:00Z',
    score_pct: null,
    band: 'n/a',
    numerator: 0,
    denominator: 0,
  },
];

describe('StationHealthSparkline', () => {
  it('renders an accessible image with one bar per point and a caption', () => {
    render(<StationHealthSparkline points={points} />);
    expect(screen.getByRole('img')).toHaveAttribute(
      'aria-label',
      expect.stringContaining('2 bars'),
    );
    expect(screen.getAllByTestId('station-health-sparkline-bar')).toHaveLength(2);
    expect(screen.getByTestId('station-health-sparkline-caption')).toHaveTextContent(
      'Lowest 90 % on 01 Nov',
    );
  });

  it('shows the series when loaded, the error note when failed, and nothing while pending', () => {
    const { rerender } = render(
      <StationHealthPanelHistory series={null} seriesError={false} />,
    );
    expect(screen.queryByTestId('station-health-sparkline')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('station-health-sparkline-error'),
    ).not.toBeInTheDocument();
    rerender(<StationHealthPanelHistory series={null} seriesError />);
    expect(screen.getByTestId('station-health-sparkline-error')).toBeInTheDocument();
    rerender(
      <StationHealthPanelHistory
        series={{
          icao: 'TTPP',
          metric: 'metar_availability',
          window: '30d',
          bucket: '1d',
          computed_at: 'now',
          points,
        }}
        seriesError={false}
      />,
    );
    expect(screen.getByTestId('station-health-sparkline')).toBeInTheDocument();
    rerender(
      <StationHealthPanelHistory
        series={{
          icao: 'TTPP',
          metric: 'metar_availability',
          window: '30d',
          bucket: '1d',
          computed_at: 'now',
          points: undefined as unknown as typeof points,
        }}
        seriesError={false}
      />,
    );
    expect(screen.queryAllByTestId('station-health-sparkline-bar')).toHaveLength(0);
  });
});
