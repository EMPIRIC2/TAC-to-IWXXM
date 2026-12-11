/**
 * TC-SH-018 - stat tiles row.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StationHealthStatsRow } from './StationHealthStats';
import type { StationHealthStats } from '@/utils/stationHealthStats';

const fetchStationHealthEvalBenchmark = vi.fn();
vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthEvalBenchmark: (...args: unknown[]) =>
    fetchStationHealthEvalBenchmark(...args),
}));

const stats: StationHealthStats = {
  graded: 3,
  total: 12,
  gradeMix: [
    { grade: 'A', count: 2, pct: 66.7 },
    { grade: 'B', count: 1, pct: 33.3 },
    { grade: 'C', count: 0, pct: 0 },
    { grade: 'D', count: 0, pct: 0 },
    { grade: 'F', count: 0, pct: 0 },
  ],
  belowIcaoLine: 1,
  silent: ['MKJP'],
};

describe('StationHealthStatsRow', () => {
  beforeEach(() => {
    fetchStationHealthEvalBenchmark.mockReset();
    fetchStationHealthEvalBenchmark.mockResolvedValue({
      computed_at: 'now',
      window_hours: 24,
      products: [],
      partial_decode_count: 1,
      lint_count: 2,
      top_lint_codes: [],
      convert_failure_count: 3,
      iwxxm_validation: { pass: 4, fail: 5, skip: 0 },
      failure_locations: [],
      product_breakdown: [],
    });
  });

  it('renders tiles, the grade mix bar, and the live one-liner', async () => {
    render(<StationHealthStatsRow stats={stats} />);
    expect(screen.getByTestId('station-health-stat-graded')).toHaveTextContent(
      '3of 12',
    );
    expect(screen.getByTestId('station-health-grade-bar-A')).toBeInTheDocument();
    expect(screen.queryByTestId('station-health-grade-bar-C')).not.toBeInTheDocument();
    expect(screen.getByTestId('station-health-grade-count-A')).toHaveTextContent(
      'A: 2',
    );
    expect(screen.getByTestId('station-health-stat-below-line')).toHaveTextContent('1');
    expect(screen.getByTestId('station-health-stat-silent-list')).toHaveTextContent(
      'MKJP',
    );
    await waitFor(() => {
      expect(screen.getByTestId('station-health-eval-one-liner')).toHaveTextContent(
        'Partial decode 1 · Lint 2 · Convert fail 3 · IWXXM pass 4 / fail 5',
      );
    });
  });

  it('toggles the eval details panel', async () => {
    const user = userEvent.setup();
    render(<StationHealthStatsRow stats={stats} />);
    const details = screen.getByTestId('station-health-eval-details');
    expect(details).not.toBeVisible();
    expect(screen.getByTestId('station-health-eval-panel')).toBeInTheDocument();
    await user.click(screen.getByTestId('station-health-eval-toggle'));
    expect(details).toBeVisible();
    expect(screen.getByTestId('station-health-eval-toggle')).toHaveTextContent(
      'Hide details',
    );
    await user.click(screen.getByTestId('station-health-eval-toggle'));
    expect(details).not.toBeVisible();
  });
});
