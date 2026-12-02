/**
 * TC-SH-014 — Station health Live evaluation panel (FR-047 / SPEC-3).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { StationHealthEvalPanel } from './StationHealthEvalPanel';
import {
  STATION_HEALTH_EVAL_CONVERT_FAIL,
  STATION_HEALTH_EVAL_HEADING,
  STATION_HEALTH_EVAL_INTRO,
  STATION_HEALTH_EVAL_IWXXM_FAIL,
  STATION_HEALTH_EVAL_IWXXM_PASS,
  STATION_HEALTH_EVAL_LINT,
  STATION_HEALTH_EVAL_PARTIAL,
  STATION_HEALTH_EVAL_TOP_CODES,
} from '@/utils/stationHealthCopy';

const fetchStationHealthEvalBenchmark = vi.fn();

vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthEvalBenchmark: (...args: unknown[]) =>
    fetchStationHealthEvalBenchmark(...args),
}));

const SAMPLE = {
  computed_at: '2026-11-26T12:00:00Z',
  window_hours: 24,
  products: ['metar', 'taf'],
  partial_decode_count: 1,
  lint_count: 3,
  top_lint_codes: [{ code: 'INVALID_WIND', count: 2 }],
  convert_failure_count: 2,
  iwxxm_validation: { pass: 10, fail: 2, skip: 1 },
  failure_locations: [],
  product_breakdown: [
    { product: 'metar', failure_count: 2 },
    { product: 'taf', failure_count: 1 },
  ],
  icao_filter: null,
};

describe('StationHealthEvalPanel', () => {
  beforeEach(() => {
    fetchStationHealthEvalBenchmark.mockReset();
  });

  it('S: renders live eval counts from a successful fetch', async () => {
    fetchStationHealthEvalBenchmark.mockResolvedValue(SAMPLE);
    render(<StationHealthEvalPanel />);
    expect(screen.getByText(STATION_HEALTH_EVAL_HEADING)).toBeInTheDocument();
    expect(screen.getByText(STATION_HEALTH_EVAL_INTRO)).toHaveTextContent(
      /about every 15 minutes/i,
    );
    await waitFor(() => {
      expect(screen.getByTestId('station-health-eval-stats')).toBeInTheDocument();
    });
    expect(screen.getByText(STATION_HEALTH_EVAL_PARTIAL)).toBeInTheDocument();
    expect(screen.getByText(STATION_HEALTH_EVAL_LINT)).toBeInTheDocument();
    expect(screen.getByText(STATION_HEALTH_EVAL_CONVERT_FAIL)).toBeInTheDocument();
    expect(screen.getByText(STATION_HEALTH_EVAL_IWXXM_PASS)).toBeInTheDocument();
    expect(screen.getByText(STATION_HEALTH_EVAL_IWXXM_FAIL)).toBeInTheDocument();
    expect(screen.getByText(STATION_HEALTH_EVAL_TOP_CODES)).toBeInTheDocument();
    expect(screen.getByTestId('station-health-eval-partial')).toHaveTextContent('1');
    expect(screen.getByTestId('station-health-eval-lint')).toHaveTextContent('3');
    expect(screen.getByTestId('station-health-eval-convert')).toHaveTextContent('2');
    expect(screen.getByTestId('station-health-eval-iwxxm-pass')).toHaveTextContent(
      '10',
    );
    expect(screen.getByTestId('station-health-eval-iwxxm-fail')).toHaveTextContent('2');
    expect(screen.getByTestId('station-health-eval-iwxxm-skip')).toHaveTextContent('1');
    expect(screen.getByTestId('station-health-eval-top-codes')).toHaveTextContent(
      'INVALID_WIND 2',
    );
    expect(screen.getByTestId('station-health-eval-breakdown')).toHaveTextContent(
      'METAR 2',
    );
  });

  it('F: shows an error when the eval-benchmark fetch fails', async () => {
    fetchStationHealthEvalBenchmark.mockRejectedValue(new Error('boom'));
    render(<StationHealthEvalPanel />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-eval-error')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('station-health-eval-stats')).toBeNull();
  });

  it('V+: accepts a valid empty snapshot body with empty top codes', async () => {
    fetchStationHealthEvalBenchmark.mockResolvedValue({
      ...SAMPLE,
      computed_at: '',
      lint_count: 0,
      convert_failure_count: 0,
      top_lint_codes: [],
      product_breakdown: [],
      products: [],
      iwxxm_validation: { pass: 0, fail: 0, skip: 0 },
    });
    render(<StationHealthEvalPanel />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-eval-top-codes')).toHaveTextContent(
        'None',
      );
    });
    expect(screen.getByTestId('station-health-eval-computed-at')).toHaveTextContent(
      'No snapshot yet',
    );
    expect(screen.getByTestId('station-health-eval-iwxxm-pass')).toHaveTextContent('0');
    expect(screen.getByTestId('station-health-eval-iwxxm-fail')).toHaveTextContent('0');
  });

  it('ignores AbortError from the eval-benchmark fetch', async () => {
    fetchStationHealthEvalBenchmark.mockImplementation(
      ({ signal }: { signal?: AbortSignal } = {}) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    const { unmount } = render(<StationHealthEvalPanel />);
    await waitFor(() => {
      expect(fetchStationHealthEvalBenchmark).toHaveBeenCalled();
    });
    unmount();
    await waitFor(() => {
      expect(screen.queryByTestId('station-health-eval-error')).toBeNull();
    });
  });

  it('renders zero IWXXM counts when validation is missing', async () => {
    fetchStationHealthEvalBenchmark.mockResolvedValue({
      ...SAMPLE,
      iwxxm_validation: undefined,
    });
    render(<StationHealthEvalPanel />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-eval-iwxxm-pass')).toHaveTextContent(
        '0',
      );
    });
    expect(screen.getByTestId('station-health-eval-iwxxm-fail')).toHaveTextContent('0');
    expect(screen.getByTestId('station-health-eval-iwxxm-skip')).toHaveTextContent('0');
  });

  it('renders heading only when the fetch resolves with a null body', async () => {
    fetchStationHealthEvalBenchmark.mockResolvedValue(null);
    render(<StationHealthEvalPanel />);
    await waitFor(() => {
      expect(screen.queryByTestId('station-health-eval-loading')).toBeNull();
    });
    expect(screen.getByText(STATION_HEALTH_EVAL_HEADING)).toBeInTheDocument();
    expect(screen.queryByTestId('station-health-eval-stats')).toBeNull();
  });
});
