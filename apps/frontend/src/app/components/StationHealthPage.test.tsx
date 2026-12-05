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

const fetchStationHealthList = vi.fn();
const fetchStationHealthMetrics = vi.fn();
const fetchStationHealthEvalBenchmark = vi.fn();

vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthList: (...args: unknown[]) => fetchStationHealthList(...args),
  fetchStationHealthMetrics: (...args: unknown[]) => fetchStationHealthMetrics(...args),
  fetchStationHealthEvalBenchmark: (...args: unknown[]) =>
    fetchStationHealthEvalBenchmark(...args),
}));

describe('StationHealthPage', () => {
  beforeEach(() => {
    fetchStationHealthList.mockReset();
    fetchStationHealthMetrics.mockReset();
    fetchStationHealthEvalBenchmark.mockReset();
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
        {
          id: 'availability',
          label: 'Availability',
          description: 'Share of expected TAC reports received in the window',
          unit: 'percent',
          higher_is_better: true,
        },
      ],
    });
  });

  it('renders title, summary, and station rows', async () => {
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
          products: [
            {
              product: 'metar',
              grade: 'B',
              overall_score: 84.5,
              availability_score: 83.3,
              actual_count: 5,
              expected_count: 6,
              solidus_rate: 0.02,
              missing_digit_rate: 0,
              lint_severity_score: 100,
              lint_error_count: 0,
            },
            {
              product: 'speci',
              grade: 'B',
              overall_score: 80,
              availability_score: null,
              actual_count: 0,
              expected_count: 0,
              solidus_rate: null,
              missing_digit_rate: null,
              lint_severity_score: null,
              lint_error_count: 0,
            },
          ],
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
            {
              id: 'metar_timeliness',
              label: 'METAR timeliness',
              score_pct: null,
              band: 'n/a',
              numerator: 0,
              denominator: 0,
              source: 'EUR Doc 018',
              notes: 'no reports',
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
    expect(screen.getByTestId('station-health-tier1-KJFK')).toHaveTextContent(
      /METAR availability 95%\/A \(APAC MET SG\/28-02\).*METAR timeliness n\/a \(EUR Doc 018\)/,
    );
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
    expect(screen.getByTestId('station-health-col-availability')).toHaveTextContent(
      'Availability',
    );
    expect(screen.getByTestId('station-health-col-solidus')).toHaveTextContent(
      'Solidus rate',
    );
    expect(screen.getByTestId('station-health-col-missing')).toHaveTextContent(
      'Missing digits',
    );
    expect(screen.getByTestId('station-health-col-lint')).toHaveTextContent(
      'Lint severity',
    );
    expect(screen.queryByText('Score')).not.toBeInTheDocument();
    expect(screen.getByTestId('station-health-availability-KJFK')).toHaveTextContent(
      '41.6',
    );
    expect(screen.getByTestId('station-health-solidus-KJFK')).toHaveTextContent(
      '0.010',
    );
    expect(screen.getByTestId('station-health-lint-KJFK')).toHaveTextContent('50.0');
    expect(screen.getByTestId('station-health-score-help')).toBeInTheDocument();
    expect(
      screen.getByTestId('station-health-metric-availability'),
    ).toBeInTheDocument();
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
      screen.queryByTestId('station-health-metric-availability'),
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
    expect(screen.getByTestId('station-health-row-KNONAME')).not.toHaveTextContent(
      'John F Kennedy',
    );
    expect(screen.getByTestId('station-health-availability-KNONAME')).toHaveTextContent(
      '-',
    );
    expect(screen.getByTestId('station-health-solidus-KNONAME')).toHaveTextContent('-');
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

  it('renders maintenance, format, issue, and centennial cells', async () => {
    fetchStationHealthList.mockResolvedValue({
      window: '90d',
      computed_at: '2026-11-13T12:00:00Z',
      stations: [
        {
          icao: 'KJFK',
          name: 'John F Kennedy International',
          wmo_region: 'IV',
          overall_grade: 'A',
          overall_score: 95,
          products: [],
          maintenance_tag_counts: { AUTO: 2, COR: 0 },
          file_format_counts: { tac: 3 },
          issue_code_counts: { MISSING_DIGIT: 1 },
          centennial_metrics: [
            { id: 'named', label: 'Named', status: 'available', score: 100 },
            { id: 'coords', label: 'Coords', status: 'available', score: null },
            { id: 'skip', label: 'Skip', status: 'insufficient', score: 0 },
          ],
        },
      ],
      summary: { station_count: 1, grade_counts: { A: 1, B: 0, C: 0, D: 0, F: 0 } },
    });
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-row-KJFK')).toBeInTheDocument();
    });
    expect(screen.getByTestId('station-health-maintenance-KJFK')).toHaveTextContent(
      'AUTO 2',
    );
    expect(screen.getByTestId('station-health-formats-KJFK')).toHaveTextContent(
      'tac 3',
    );
    expect(screen.getByTestId('station-health-issues-KJFK')).toHaveTextContent(
      'MISSING_DIGIT 1',
    );
    expect(screen.getByTestId('station-health-centennial-KJFK')).toHaveTextContent(
      'Named 100',
    );
    expect(screen.getByTestId('station-health-centennial-KJFK')).toHaveTextContent(
      'Coords',
    );
    expect(screen.getByTestId('station-health-centennial-KJFK')).not.toHaveTextContent(
      'Skip',
    );
  });

  it('renders Tier 1 summary with scored and band-only dimensions', async () => {
    fetchStationHealthList.mockResolvedValue({
      window: '6h',
      computed_at: '2026-11-13T12:00:00Z',
      stations: [
        {
          icao: 'TNCM',
          name: 'Princess Juliana',
          wmo_region: 'IV',
          overall_grade: 'A',
          overall_score: 96,
          products: [],
          tier1_dimensions: [
            {
              id: 'metar_availability',
              label: 'METAR availability',
              score_pct: 97.4,
              band: 'A',
              numerator: 48,
              denominator: 48,
              source: 'APAC MET SG/28-02',
            },
            {
              id: 'iwxxm_schematron_pass',
              label: 'IWXXM Schematron',
              score_pct: null,
              band: 'grey',
              numerator: 0,
              denominator: 0,
              source: 'EUR Doc 018',
            },
            {
              id: 'taf_timeliness',
              label: 'TAF timeliness',
              score_pct: Number.NaN,
              band: 'n/a',
              numerator: 0,
              denominator: 0,
              source: 'Annex 3',
            },
          ],
        },
      ],
      summary: { station_count: 1, grade_counts: { A: 1, B: 0, C: 0, D: 0, F: 0 } },
    });
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(screen.getByTestId('station-health-tier1-TNCM')).toBeInTheDocument();
    });
    const cell = screen.getByTestId('station-health-tier1-TNCM');
    expect(cell).toHaveTextContent('METAR availability 97%/A (APAC MET SG/28-02)');
    expect(cell).toHaveTextContent('IWXXM Schematron grey (EUR Doc 018)');
    expect(cell).toHaveTextContent('TAF timeliness n/a (Annex 3)');
  });
});

describe('StationHealthPage modes', () => {
  it.each([
    {
      mode: 'success' as const,
      list: {
        window: '6h',
        computed_at: '2026-11-13T12:00:00Z',
        stations: [
          {
            icao: 'KJFK',
            name: 'John F Kennedy International',
            overall_grade: 'A',
            overall_score: 95,
            products: [],
          },
        ],
        summary: { station_count: 1, grade_counts: { A: 1, B: 0, C: 0, D: 0, F: 0 } },
      },
      testId: 'station-health-row-KJFK',
    },
    {
      mode: 'failure' as const,
      reject: true,
      testId: 'station-health-error',
    },
    {
      mode: 'validation' as const,
      list: {
        window: '6h',
        computed_at: '2026-11-13T12:00:00Z',
        stations: [],
        summary: { station_count: 0, grade_counts: { A: 0, B: 0, C: 0, D: 0, F: 0 } },
      },
      testId: 'station-health-empty',
    },
  ])('$mode mode renders $testId', async ({ mode, list, reject, testId }) => {
    void mode;
    if (reject) {
      fetchStationHealthList.mockRejectedValue(new Error('network'));
    } else {
      fetchStationHealthList.mockResolvedValue(list);
    }
    render(<StationHealthPage />);
    await waitFor(() => {
      expect(screen.getByTestId(testId)).toBeInTheDocument();
    });
  });
});
