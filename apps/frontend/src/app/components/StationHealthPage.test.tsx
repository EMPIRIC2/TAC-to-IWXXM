/**
 * TC-SH-005 - Station health shell page regressions.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StationHealthPage } from './StationHealthPage';
import {
  STATION_HEALTH_EVAL_HEADING,
  STATION_HEALTH_PAGE_TITLE,
} from '@/utils/stationHealthCopy';
import { STATION_HEALTH_TIER1_METRIC_IDS } from '@/utils/stationHealthTier1Table';

const fetchStationHealthList = vi.fn();
const fetchStationHealthMetrics = vi.fn();
const fetchStationHealthEvalBenchmark = vi.fn();
const fetchStationHealthDetail = vi.fn();
const fetchStationHealthSeries = vi.fn();
const fetchStationHealthStationSearch = vi.fn();

vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthList: (...args: unknown[]) => fetchStationHealthList(...args),
  fetchStationHealthMetrics: (...args: unknown[]) => fetchStationHealthMetrics(...args),
  fetchStationHealthEvalBenchmark: (...args: unknown[]) =>
    fetchStationHealthEvalBenchmark(...args),
  fetchStationHealthDetail: (...args: unknown[]) => fetchStationHealthDetail(...args),
  fetchStationHealthSeries: (...args: unknown[]) => fetchStationHealthSeries(...args),
  fetchStationHealthStationSearch: (...args: unknown[]) =>
    fetchStationHealthStationSearch(...args),
}));

const kjfkList = {
  window: '6h',
  computed_at: '2026-11-13T12:00:00Z',
  stations: [
    {
      icao: 'KJFK',
      name: 'John F Kennedy International',
      wmo_region: 'IV',
      overall_grade: 'B',
      overall_score: 84.5,
      products: [],
      tier1_dimensions: [
        {
          id: 'metar_availability',
          label: 'METAR availability',
          score_pct: 90,
          band: 'B',
          numerator: 18,
          denominator: 20,
          source: 'APAC MET SG/28-02',
        },
      ],
    },
    {
      icao: 'TTPP',
      name: 'Piarco Intl',
      wmo_region: 'IV',
      overall_grade: 'F',
      overall_score: 0,
      products: [],
      tier1_dimensions: [
        {
          id: 'metar_availability',
          label: 'METAR availability',
          score_pct: 0,
          band: 'F',
          numerator: 0,
          denominator: 20,
          source: 'APAC MET SG/28-02',
        },
      ],
    },
  ],
  summary: { station_count: 7, grade_counts: { A: 0, B: 1, C: 0, D: 0, F: 1 } },
};

const tier1Registry = STATION_HEALTH_TIER1_METRIC_IDS.map((id) => ({
  id,
  label: id.replaceAll('_', ' '),
  description: `Tier 1 ${id}`,
  unit: 'percent',
  higher_is_better: true,
}));

describe('StationHealthPage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    fetchStationHealthList.mockReset();
    fetchStationHealthMetrics.mockReset();
    fetchStationHealthEvalBenchmark.mockReset();
    fetchStationHealthDetail.mockReset();
    fetchStationHealthSeries.mockReset();
    fetchStationHealthStationSearch.mockReset();
    fetchStationHealthDetail.mockResolvedValue({
      icao: 'TTPP',
      name: 'Piarco Intl',
      wmo_region: 'IV',
      record_count: 3,
      windows: { '6h': { overall_grade: 'F', overall_score: 0 } },
    });
    fetchStationHealthSeries.mockResolvedValue({
      icao: 'TTPP',
      metric: 'metar_availability',
      window: '30d',
      bucket: '1d',
      computed_at: 'now',
      points: [],
    });
    fetchStationHealthStationSearch.mockResolvedValue({
      stations: [
        { icao: 'TTPP', name: 'Piarco Intl', wmo_region: 'IV', overall_grade: 'F' },
      ],
    });
    fetchStationHealthEvalBenchmark.mockResolvedValue({
      computed_at: '2026-11-26T12:00:00Z',
      window_hours: 24,
      products: ['metar'],
      partial_decode_count: 0,
      lint_count: 0,
      top_lint_codes: [],
      convert_failure_count: 0,
      iwxxm_validation: { pass: 0, fail: 0, skip: 0 },
      failure_locations: [],
      product_breakdown: [],
      icao_filter: null,
    });
    fetchStationHealthMetrics.mockResolvedValue({
      metrics: [
        ...tier1Registry,
        {
          id: 'availability',
          label: 'Legacy availability',
          description: 'not tier1',
          higher_is_better: true,
        },
      ],
    });
  });

  it('renders title, summary, tier1 matrix, and tier1 metric definitions only', async () => {
    fetchStationHealthList.mockResolvedValue({
      window: '6h',
      computed_at: '2026-11-13T12:00:00Z',
      stations: [
        {
          icao: 'KJFK',
          name: 'John F Kennedy International',
          wmo_region: 'IV',
          overall_grade: 'B',
          overall_score: 84.5,
          products: [],
          tier1_dimensions: [
            {
              id: 'metar_availability',
              label: 'METAR availability',
              score_pct: 95.4,
              band: 'A',
              numerator: 19,
              denominator: 20,
              source: 'APAC MET SG/28-02',
              notes: '',
            },
          ],
        },
      ],
      summary: { station_count: 1, grade_counts: { A: 0, B: 1, C: 0, D: 0, F: 0 } },
    });
    render(<StationHealthPage />);
    expect(screen.getByTestId('station-health-page')).toBeInTheDocument();
    expect(screen.getByText(STATION_HEALTH_PAGE_TITLE)).toBeInTheDocument();
    expect(screen.getByTestId('station-health-eval-panel')).toBeInTheDocument();
    expect(screen.getByText(STATION_HEALTH_EVAL_HEADING)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('station-health-row-KJFK')).toBeInTheDocument();
    });
    expect(screen.getByTestId('station-health-tier1-pivot')).toBeInTheDocument();
    expect(
      screen.getByTestId('station-health-tier1-cell-KJFK-metar_availability'),
    ).toHaveTextContent('95%/A');
    await waitFor(() => {
      expect(screen.getByTestId('station-health-eval-stats')).toBeInTheDocument();
    });
    expect(fetchStationHealthEvalBenchmark).toHaveBeenCalled();
    expect(screen.getByTestId('station-health-region-KJFK')).toHaveTextContent(
      /Region IV/,
    );
    expect(screen.getByTestId('station-health-grade-count-B')).toHaveTextContent(
      'B: 1',
    );
    expect(
      screen.getByTestId('station-health-col-tier1-metar_availability'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('station-health-col-availability'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('station-health-col-tier1')).not.toBeInTheDocument();
    expect(screen.getByTestId('station-health-score-help')).toBeInTheDocument();
    expect(
      screen.getByTestId('station-health-metric-metar_availability'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('station-health-metric-availability'),
    ).not.toBeInTheDocument();
  });

  it('shows empty state when no stations are graded', async () => {
    fetchStationHealthList.mockResolvedValue({
      window: '6h',
      computed_at: '2026-11-13T12:00:00Z',
      stations: [],
      summary: { station_count: 0, grade_counts: { A: 0, B: 0, C: 0, D: 0, F: 0 } },
    });
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-empty')).toBeInTheDocument();
    });
  });

  it('falls back when list and metrics omit optional collections', async () => {
    fetchStationHealthList.mockResolvedValue({
      window: '6h',
      computed_at: '2026-11-13T12:00:00Z',
      stations: undefined,
      summary: undefined,
    });
    fetchStationHealthMetrics.mockResolvedValue({ metrics: undefined });
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-empty')).toBeInTheDocument();
    });
    expect(
      screen.queryByTestId('station-health-metric-metar_availability'),
    ).not.toBeInTheDocument();
  });

  it('renders a station row without a display name', async () => {
    fetchStationHealthList.mockResolvedValue({
      window: '6h',
      computed_at: '2026-11-13T12:00:00Z',
      stations: [
        {
          icao: 'KNONAME',
          name: null,
          overall_grade: 'C',
          overall_score: 70,
          products: [],
        },
      ],
      summary: { station_count: 1, grade_counts: { A: 0, B: 0, C: 1, D: 0, F: 0 } },
    });
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-row-KNONAME')).toBeInTheDocument();
    });
    expect(screen.getByTestId('station-health-row-KNONAME')).toHaveTextContent(
      'KNONAME',
    );
  });

  it('shows load error when the API fails', async () => {
    fetchStationHealthList.mockRejectedValue(new Error('network'));
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-error')).toBeInTheDocument();
    });
  });

  it('reloads when window, product, grade, and region filters change', async () => {
    const user = userEvent.setup();
    fetchStationHealthList.mockResolvedValue({
      window: '6h',
      computed_at: '2026-11-13T12:00:00Z',
      stations: [],
      summary: { station_count: 0, grade_counts: { A: 0, B: 0, C: 0, D: 0, F: 0 } },
    });
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(fetchStationHealthList).toHaveBeenCalled();
    });
    const callsBefore = fetchStationHealthList.mock.calls.length;
    await user.selectOptions(screen.getByTestId('station-health-window'), '90d');
    await user.selectOptions(screen.getByTestId('station-health-product'), 'metar');
    await user.selectOptions(screen.getByTestId('station-health-grade'), 'B');
    await user.selectOptions(screen.getByTestId('station-health-region'), 'IV');
    await waitFor(() => {
      expect(fetchStationHealthList.mock.calls.length).toBeGreaterThan(callsBefore);
    });
    const last = fetchStationHealthList.mock.calls.at(-1)?.[0] as {
      window?: string;
      product?: string;
      grade?: string;
      region?: string;
      limit?: number;
    };
    expect(last.window).toBe('90d');
    expect(last.product).toBe('metar');
    expect(last.grade).toBe('B');
    expect(last.region).toBe('IV');
    expect(last.limit).toBe(5000);
  });

  it('shows Unknown region when the API omits wmo_region', async () => {
    fetchStationHealthList.mockResolvedValue({
      window: '90d',
      computed_at: '2026-11-13T12:00:00Z',
      stations: [
        {
          icao: 'ZZZZ',
          name: null,
          overall_grade: 'F',
          overall_score: 0,
          products: [],
        },
      ],
      summary: { station_count: 1, grade_counts: { A: 0, B: 0, C: 0, D: 0, F: 1 } },
    });
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-region-ZZZZ')).toHaveTextContent(
        'Unknown region',
      );
    });
  });
  it('routes an ICAO list to icao and a name to q with the narrowed limit (TC-SH-016)', async () => {
    const user = userEvent.setup();
    fetchStationHealthList.mockResolvedValue(kjfkList);
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-row-KJFK')).toBeInTheDocument();
    });
    expect(screen.getByTestId('station-health-stat-graded')).toHaveTextContent('2of 7');
    expect(screen.getByTestId('station-health-stat-below-line')).toHaveTextContent('2');
    expect(screen.getByTestId('station-health-stat-silent-list')).toHaveTextContent(
      'TTPP',
    );
    const search = screen.getByTestId('station-health-station-search');
    await user.type(search, 'ttpp, mzbz');
    await waitFor(() => {
      const last = fetchStationHealthList.mock.calls.at(-1)?.[0] as {
        icao?: string;
        q?: string;
        limit?: number;
      };
      expect(last.icao).toBe('TTPP,MZBZ');
      expect(last.q).toBeUndefined();
      expect(last.limit).toBe(5000);
    });
    await user.clear(search);
    await user.type(search, 'Piarco');
    await waitFor(() => {
      const last = fetchStationHealthList.mock.calls.at(-1)?.[0] as {
        icao?: string;
        q?: string;
      };
      expect(last.q).toBe('Piarco');
      expect(last.icao).toBeUndefined();
    });
  });

  it('opens the station panel from ?station= on load and syncs the URL on close', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?station=ttpp');
    fetchStationHealthList.mockResolvedValue(kjfkList);
    render(<StationHealthPage />);
    expect(screen.getByTestId('station-health-station-search')).toHaveValue('TTPP');
    await waitFor(() => {
      expect(screen.getByTestId('station-health-station-panel')).toBeInTheDocument();
    });
    expect(fetchStationHealthDetail).toHaveBeenCalledWith('TTPP', expect.anything());
    await waitFor(() => {
      expect(screen.getByTestId('station-health-row-TTPP')).toHaveAttribute(
        'data-selected',
        'true',
      );
    });
    await user.click(screen.getByTestId('station-health-panel-close'));
    expect(
      screen.queryByTestId('station-health-station-panel'),
    ).not.toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('selects a station from a matrix row click and from a typeahead suggestion (TC-SH-017)', async () => {
    const user = userEvent.setup();
    const onOpenLiveMap = vi.fn();
    fetchStationHealthList.mockResolvedValue(kjfkList);
    render(<StationHealthPage onOpenLiveMap={onOpenLiveMap} />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-row-KJFK')).toBeInTheDocument();
    });
    await user.click(screen.getByTestId('station-health-row-KJFK'));
    await waitFor(() => {
      expect(screen.getByTestId('station-health-panel-icao')).toHaveTextContent('KJFK');
    });
    expect(window.location.search).toBe('?station=KJFK');
    await user.click(screen.getByTestId('station-health-station-search'));
    await user.type(screen.getByTestId('station-health-station-search'), 'tt');
    await waitFor(() => {
      expect(
        screen.getByTestId('station-health-station-suggestion-TTPP'),
      ).toBeInTheDocument();
    });
    await user.click(screen.getByTestId('station-health-station-suggestion-TTPP'));
    expect(screen.getByTestId('station-health-station-search')).toHaveValue('TTPP');
    await waitFor(() => {
      expect(screen.getByTestId('station-health-panel-icao')).toHaveTextContent('TTPP');
    });
    expect(window.location.search).toBe('?station=TTPP');
    await waitFor(() => {
      expect(screen.getByTestId('station-health-panel-live-map')).toBeInTheDocument();
    });
    await user.click(screen.getByTestId('station-health-panel-live-map'));
    expect(onOpenLiveMap).toHaveBeenCalledWith('TTPP');
    expect(screen.getByTestId('station-health-definitions')).toBeInTheDocument();
  });
});
