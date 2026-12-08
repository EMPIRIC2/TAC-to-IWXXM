/**
 * TC-SH-010 - Tier 1 pivot matrix interactions.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StationHealthTier1PivotTable } from './StationHealthTier1PivotTable';
import type {
  StationHealthListItem,
  StationHealthMetric,
} from '@/utils/stationHealthApi';
import { STATION_HEALTH_TIER1_METRIC_IDS } from '@/utils/stationHealthTier1Table';

const metrics: StationHealthMetric[] = STATION_HEALTH_TIER1_METRIC_IDS.map((id) => ({
  id,
  label: id.replaceAll('_', ' '),
  description: `desc ${id}`,
  higher_is_better: true,
}));

function row(
  icao: string,
  overrides: Partial<StationHealthListItem> = {},
): StationHealthListItem {
  return {
    icao,
    name: icao,
    wmo_region: 'IV',
    overall_grade: 'B',
    overall_score: 80,
    products: [],
    tier1_dimensions: [
      {
        id: 'metar_availability',
        label: 'METAR availability',
        score_pct: icao === 'KAAA' ? 99 : 40,
        band: icao === 'KAAA' ? 'A' : 'F',
        numerator: 1,
        denominator: 1,
        source: 'src',
      },
    ],
    ...overrides,
  };
}

const stations = [row('KAAA'), row('KBBB', { wmo_region: 'VI', overall_grade: 'F' })];

describe('StationHealthTier1PivotTable', () => {
  it('renders ICAO without a display name when name is empty', () => {
    render(
      <StationHealthTier1PivotTable
        stations={[row('KNNN', { name: '' })]}
        metrics={metrics}
      />,
    );
    expect(screen.getByTestId('station-health-row-KNNN')).toHaveTextContent('KNNN');
    expect(screen.getByTestId('station-health-row-KNNN')).not.toHaveTextContent(
      'KNNN KNNN',
    );
  });

  it('renders tier1 metric columns and station cells', () => {
    render(<StationHealthTier1PivotTable stations={stations} metrics={metrics} />);
    expect(screen.getByTestId('station-health-tier1-pivot')).toBeInTheDocument();
    expect(
      screen.getByTestId('station-health-col-tier1-metar_availability'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('station-health-tier1-cell-KAAA-metar_availability'),
    ).toHaveTextContent('99%/A');
    expect(
      screen.getByTestId('station-health-tier1-cell-KBBB-metar_availability'),
    ).toHaveTextContent('40%/F');
  });

  it('filters rows by search and band (mutation + validation pass/fail)', async () => {
    const user = userEvent.setup();
    render(<StationHealthTier1PivotTable stations={stations} metrics={metrics} />);
    await user.type(screen.getByTestId('station-health-tier1-search'), 'aaa');
    expect(screen.getByTestId('station-health-row-KAAA')).toBeInTheDocument();
    expect(screen.queryByTestId('station-health-row-KBBB')).not.toBeInTheDocument();
    await user.clear(screen.getByTestId('station-health-tier1-search'));
    await user.selectOptions(
      screen.getByTestId('station-health-tier1-band-filter'),
      'A',
    );
    await user.selectOptions(
      screen.getByTestId('station-health-tier1-band-metric'),
      'metar_availability',
    );
    expect(screen.getByTestId('station-health-row-KAAA')).toBeInTheDocument();
    expect(screen.queryByTestId('station-health-row-KBBB')).not.toBeInTheDocument();
    await user.selectOptions(
      screen.getByTestId('station-health-tier1-band-filter'),
      'F',
    );
    expect(screen.queryByTestId('station-health-row-KAAA')).not.toBeInTheDocument();
    expect(screen.getByTestId('station-health-row-KBBB')).toBeInTheDocument();
  });

  it('groups by region and toggles column visibility', async () => {
    const user = userEvent.setup();
    render(<StationHealthTier1PivotTable stations={stations} metrics={metrics} />);
    await user.selectOptions(
      screen.getByTestId('station-health-tier1-group'),
      'region',
    );
    expect(screen.getByTestId('station-health-group-IV')).toBeInTheDocument();
    expect(screen.getByTestId('station-health-group-VI')).toBeInTheDocument();
    const colToggle = screen.getByTestId('station-health-tier1-col-metar_availability');
    await user.click(colToggle);
    expect(
      screen.queryByTestId('station-health-col-tier1-metar_availability'),
    ).not.toBeInTheDocument();
    await user.click(colToggle);
    expect(
      screen.getByTestId('station-health-col-tier1-metar_availability'),
    ).toBeInTheDocument();
  });

  it('pivots to metric rows layout', async () => {
    const user = userEvent.setup();
    render(<StationHealthTier1PivotTable stations={stations} metrics={metrics} />);
    await user.selectOptions(
      screen.getByTestId('station-health-tier1-layout'),
      'metric-rows',
    );
    expect(
      screen.getByTestId('station-health-metric-row-metar_availability'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('station-health-pivot-cell-metar_availability-KAAA'),
    ).toHaveTextContent('99%/A');
  });

  it('sorts when header buttons are clicked', async () => {
    const user = userEvent.setup();
    render(<StationHealthTier1PivotTable stations={stations} metrics={metrics} />);
    await user.click(screen.getByTestId('station-health-sort-station'));
    const rows = screen.getAllByTestId(/^station-health-row-/);
    expect(rows[0]).toHaveAttribute('data-testid', 'station-health-row-KBBB');
    await user.click(screen.getByTestId('station-health-sort-station'));
    expect(screen.getAllByTestId(/^station-health-row-/)[0]).toHaveAttribute(
      'data-testid',
      'station-health-row-KAAA',
    );
    await user.click(screen.getByTestId('station-health-sort-grade'));
    expect(screen.getByTestId('station-health-sort-grade')).toHaveTextContent('▲');
    await user.click(screen.getByTestId('station-health-sort-grade'));
    expect(screen.getByTestId('station-health-sort-grade')).toHaveTextContent('▼');
    await user.click(screen.getByTestId('station-health-sort-region'));
    expect(screen.getByTestId('station-health-sort-region')).toHaveTextContent('▲');
    const metricHeader = screen.getByTestId(
      'station-health-col-tier1-metar_availability',
    );
    await user.click(metricHeader.querySelector('button')!);
    expect(metricHeader.querySelector('button')).toHaveTextContent('▲');
  });

  it('groups by overall grade', async () => {
    const user = userEvent.setup();
    render(<StationHealthTier1PivotTable stations={stations} metrics={metrics} />);
    await user.selectOptions(screen.getByTestId('station-health-tier1-group'), 'grade');
    expect(screen.getByTestId('station-health-group-B')).toBeInTheDocument();
    expect(screen.getByTestId('station-health-group-F')).toBeInTheDocument();
  });

  it('truncates pivot layout after many stations', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 25 }, (_, index) =>
      row(`K${String(index).padStart(3, '0')}`),
    );
    render(<StationHealthTier1PivotTable stations={many} metrics={metrics} />);
    await user.selectOptions(
      screen.getByTestId('station-health-tier1-layout'),
      'metric-rows',
    );
    expect(
      screen.getByTestId('station-health-pivot-truncate-note'),
    ).toBeInTheDocument();
  });

  it('shows tier2 secondary block when counts exist', () => {
    render(
      <StationHealthTier1PivotTable
        stations={[
          row('KZZZ', {
            tier2_counts: { maintenance_auto: 2 },
          }),
        ]}
        metrics={metrics}
      />,
    );
    expect(screen.getByTestId('station-health-tier2-secondary')).toBeInTheDocument();
    expect(screen.getByTestId('station-health-tier2-KZZZ')).toBeInTheDocument();
  });
  it('calls onSelectStation on row click and highlights the selected row', async () => {
    const user = userEvent.setup();
    const onSelectStation = vi.fn();
    render(
      <StationHealthTier1PivotTable
        stations={stations}
        metrics={metrics}
        onSelectStation={onSelectStation}
        selectedIcao="KBBB"
      />,
    );
    expect(screen.getByTestId('station-health-row-KBBB')).toHaveAttribute(
      'data-selected',
      'true',
    );
    expect(screen.getByTestId('station-health-row-KAAA')).not.toHaveAttribute(
      'data-selected',
    );
    expect(screen.getByTestId('station-health-row-KAAA')).toHaveAttribute(
      'aria-selected',
      'false',
    );
    await user.click(screen.getByTestId('station-health-row-KAAA'));
    expect(onSelectStation).toHaveBeenCalledWith('KAAA');
  });

  it('renders plain rows without a select handler', () => {
    render(<StationHealthTier1PivotTable stations={stations} metrics={metrics} />);
    expect(screen.getByTestId('station-health-row-KAAA')).not.toHaveAttribute(
      'aria-selected',
    );
    expect(screen.getByTestId('station-health-table')).toHaveClass('max-h-[420px]');
  });
});
