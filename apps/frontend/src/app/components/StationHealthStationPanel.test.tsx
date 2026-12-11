/**
 * TC-SH-017 - station panel.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StationHealthStationPanel } from './StationHealthStationPanel';

const fetchStationHealthDetail = vi.fn();
const fetchStationHealthSeries = vi.fn();
vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthDetail: (...args: unknown[]) => fetchStationHealthDetail(...args),
  fetchStationHealthSeries: (...args: unknown[]) => fetchStationHealthSeries(...args),
}));

const dim = (id: string, score: number | null, band: string) => ({
  id,
  label: `label ${id}`,
  score_pct: score,
  band,
  numerator: 9,
  denominator: 10,
  source: 'src',
});

const detail = {
  icao: 'TTPP',
  name: 'Piarco Intl',
  wmo_region: 'IV',
  record_count: 42,
  windows: {
    '6h': {
      overall_grade: 'A',
      overall_score: 97,
      grading_profile: 'car-cmo-v1',
      tier1_dimensions: [
        dim('metar_availability', 95, 'A'),
        dim('taf_timeliness', null, 'n/a'),
      ],
      products: [
        {
          product: 'metar',
          grade: 'A',
          overall_score: 97,
          availability_score: 95,
          actual_count: 19,
          expected_count: 20,
          solidus_rate: 0,
          missing_digit_rate: 0,
          lint_severity_score: 0,
          lint_error_count: 0,
        },
      ],
      tier2_counts: { maintenance_auto: 2, cor: 0 },
      issue_code_counts: { 'METAR-001': 3, 'METAR-002': 1 },
    },
    '30d': { overall_grade: 'B', overall_score: 85 },
  },
};

const series = {
  icao: 'TTPP',
  metric: 'metar_availability',
  window: '30d',
  bucket: '1d',
  computed_at: 'now',
  points: [
    {
      t: '2026-11-01T00:00:00Z',
      score_pct: 72,
      band: 'C',
      numerator: 7,
      denominator: 10,
    },
  ],
};

describe('StationHealthStationPanel', () => {
  beforeEach(() => {
    fetchStationHealthDetail.mockReset();
    fetchStationHealthSeries.mockReset();
    fetchStationHealthDetail.mockResolvedValue(detail);
    fetchStationHealthSeries.mockResolvedValue(series);
  });

  it('shows header, window tiles, sparkline, dimensions and products', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <StationHealthStationPanel
        icao="TTPP"
        windowKey="6h"
        metricLabels={{ metar_availability: 'METAR availability' }}
        onClose={onClose}
      />,
    );
    expect(
      screen.getByTestId('station-health-station-panel-loading'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('station-health-panel-body')).toBeInTheDocument();
    });
    expect(screen.getByTestId('station-health-panel-icao')).toHaveTextContent('TTPP');
    expect(screen.getByText('Piarco Intl')).toBeInTheDocument();
    expect(screen.getByTestId('station-health-panel-meta')).toHaveTextContent(
      'Region IV - North America, Central America and the Caribbean · Profile car-cmo-v1 · 42 records',
    );
    expect(screen.getByTestId('station-health-panel-window-6h')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('station-health-panel-window-90d')).toHaveTextContent(
      '-',
    );
    await waitFor(() => {
      expect(screen.getByTestId('station-health-sparkline')).toBeInTheDocument();
    });
    expect(
      screen.getByTestId('station-health-panel-dim-metar_availability'),
    ).toHaveTextContent('METAR availability');
    expect(
      screen.getByTestId('station-health-panel-dim-taf_timeliness'),
    ).toHaveTextContent('label taf_timeliness');
    expect(
      screen.getByTestId('station-health-panel-band-metar_availability'),
    ).toHaveTextContent('A');
    expect(screen.getByTestId('station-health-panel-product-metar')).toHaveTextContent(
      '19 / 20 reports',
    );
    expect(screen.getByTestId('station-health-panel-tier2')).toHaveTextContent(
      'maintenance_auto 2',
    );
    expect(screen.getByTestId('station-health-panel-top-issues')).toHaveTextContent(
      'METAR-001',
    );
    expect(screen.getByTestId('station-health-panel-live-map')).toHaveAttribute(
      'href',
      '/?view=visuals&station=TTPP',
    );

    await user.click(screen.getByTestId('station-health-panel-window-30d'));
    expect(screen.getByTestId('station-health-panel-window-30d')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('station-health-panel-meta')).toHaveTextContent(
      'Profile -',
    );
    expect(screen.getByTestId('station-health-panel-dimensions')).toHaveTextContent(
      'No graded records in this window.',
    );
    expect(screen.getByTestId('station-health-panel-products')).toHaveTextContent(
      'None',
    );
    expect(screen.queryByTestId('station-health-panel-tier2')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('station-health-panel-top-issues'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByTestId('station-health-panel-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('uses the Live map callback when provided and falls back to 6h for unknown windows', async () => {
    const user = userEvent.setup();
    const onOpenLiveMap = vi.fn();
    fetchStationHealthDetail.mockResolvedValue({
      ...detail,
      name: null,
      windows: undefined,
    });
    render(
      <StationHealthStationPanel
        icao="TTPP"
        windowKey="weird"
        metricLabels={{}}
        onClose={vi.fn()}
        onOpenLiveMap={onOpenLiveMap}
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId('station-health-panel-body')).toBeInTheDocument();
    });
    expect(screen.queryByText('Piarco Intl')).not.toBeInTheDocument();
    expect(screen.getByTestId('station-health-panel-window-6h')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByTestId('station-health-panel-live-map'));
    expect(onOpenLiveMap).toHaveBeenCalledWith('TTPP');
  });

  it('shows detail and series errors', async () => {
    fetchStationHealthDetail.mockRejectedValue(new Error('x'));
    fetchStationHealthSeries.mockRejectedValue(new Error('y'));
    render(
      <StationHealthStationPanel
        icao="TTPP"
        windowKey="6h"
        metricLabels={{}}
        onClose={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(
        screen.getByTestId('station-health-station-panel-error'),
      ).toBeInTheDocument();
    });
    expect(screen.queryByTestId('station-health-panel-body')).not.toBeInTheDocument();
    expect(screen.queryByTestId('station-health-panel-meta')).not.toBeInTheDocument();
  });

  it('shows the series note when only the series fails', async () => {
    fetchStationHealthSeries.mockRejectedValue(new Error('y'));
    render(
      <StationHealthStationPanel
        icao="TTPP"
        windowKey="6h"
        metricLabels={{}}
        onClose={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId('station-health-sparkline-error')).toBeInTheDocument();
    });
  });
});
