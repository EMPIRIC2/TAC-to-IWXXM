/**
 * Stations-in-view table (F37).
 */

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import { buildStationRows } from '@/utils/liveMapStationRows';
import { rowCells, tableColumns, tableGridTemplate } from '@/utils/liveMapStationTable';
import { LiveMapStationTable } from './LiveMapStationTable';

const NOW = Date.parse('2026-12-08T13:00:00Z');

function station(
  placeKey: string,
  product: string,
  tac: string,
  observedAt: string,
): LivePlace {
  return {
    place_key: placeKey,
    product,
    latitude: 10,
    longitude: -61,
    geometry: { kind: 'point' },
    reports: [{ observed_at: observedAt, tac }],
  };
}

const PLACES: LivePlace[] = [
  station(
    'TTPP',
    'metar',
    'METAR TTPP 081200Z 09012KT 9999 FEW018 28/24 Q1012 NOSIG=',
    '2026-12-08T12:50:00Z',
  ),
  station(
    'MZBZ',
    'speci',
    'SPECI MZBZ 081230Z 27025G35KT 3000 TSRA BKN010 27/24 Q1010=',
    '2026-12-08T10:30:00Z',
  ),
  station(
    'MKJP',
    'taf',
    'TAF MKJP 081100Z 0812/0912 09010KT 9999 SCT020=',
    '2026-12-08T11:00:00Z',
  ),
];

const ENTRIES = new Map([
  [
    'TTPP',
    {
      icao: 'TTPP',
      grade: 'A',
      metarAvailabilityNumerator: 6,
      metarAvailabilityDenominator: 6,
    },
  ],
  [
    'MZBZ',
    {
      icao: 'MZBZ',
      grade: 'F',
      metarAvailabilityNumerator: 0,
      metarAvailabilityDenominator: 6,
    },
  ],
]);

describe('table helpers', () => {
  it('inserts the Grade column after QNH when the overlay is on', () => {
    expect(tableColumns(false)).toHaveLength(14);
    expect(tableColumns(true)[6]).toContain('Grade');
    expect(tableGridTemplate(false).match(/minmax\(/g)).toHaveLength(14);
    expect(tableGridTemplate(true).match(/minmax\(/g)).toHaveLength(15);
    const [row] = buildStationRows(PLACES.slice(2), NOW);
    expect(rowCells(row!, false)[2]).toBe('—');
    expect(rowCells(row!, false)[8]).toBe('—');
    expect(rowCells(row!, true)[6]).toBe('n/a');
  });
});

describe('LiveMapStationTable', () => {
  it('renders one row per station, filters with Find, and reports the count', async () => {
    const user = userEvent.setup();
    const rows = buildStationRows(PLACES, NOW);
    render(<LiveMapStationTable rows={rows} overlayOn={false} onOverlay={vi.fn()} />);
    expect(screen.getByTestId('live-map-station-row-TTPP')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-station-row-MZBZ')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-table-count')).toHaveTextContent('3 of 3');
    expect(screen.queryByTestId('live-map-station-grade-TTPP')).not.toBeInTheDocument();
    expect(screen.getByTestId('live-map-station-table-columns')).not.toHaveTextContent(
      'Grade',
    );
    const stale = within(screen.getByTestId('live-map-station-row-MZBZ')).getByText(
      '2 h 30 min',
    );
    expect(stale.className).toContain('text-red-600');
    await user.type(screen.getByTestId('live-map-table-find'), 'mz');
    expect(screen.getByTestId('live-map-table-count')).toHaveTextContent('1 of 3');
    expect(screen.queryByTestId('live-map-station-row-TTPP')).not.toBeInTheDocument();
    await user.clear(screen.getByTestId('live-map-table-find'));
    await user.type(screen.getByTestId('live-map-table-find'), 'zzzz');
    expect(screen.getByTestId('live-map-table-empty')).toHaveTextContent(
      'No station matches',
    );
  });

  it('asks for zoom while clustered and lists rows once Find has a term', async () => {
    const user = userEvent.setup();
    const rows = buildStationRows(PLACES, NOW);
    render(
      <LiveMapStationTable
        rows={rows}
        overlayOn={false}
        onOverlay={vi.fn()}
        clustered
      />,
    );
    expect(screen.getByTestId('live-map-table-zoom-in')).toBeInTheDocument();
    expect(screen.queryByTestId('live-map-station-row-TTPP')).not.toBeInTheDocument();
    expect(screen.queryByTestId('live-map-table-empty')).not.toBeInTheDocument();
    await user.type(screen.getByTestId('live-map-table-find'), 'TT');
    expect(screen.queryByTestId('live-map-table-zoom-in')).not.toBeInTheDocument();
    expect(screen.getByTestId('live-map-station-row-TTPP')).toBeInTheDocument();
  });

  it('caps the drawn rows at 200 and says how many matched', () => {
    const many: LivePlace[] = Array.from({ length: 205 }, (_, index) => ({
      ...(PLACES[0] as LivePlace),
      place_key: `S${String(index).padStart(3, '0')}`,
    }));
    const rows = buildStationRows(many, NOW);
    render(<LiveMapStationTable rows={rows} overlayOn={false} onOverlay={vi.fn()} />);
    expect(screen.getAllByRole('row')).toHaveLength(201);
    expect(screen.getByTestId('live-map-table-count')).toHaveTextContent('205 of 205');
    expect(screen.getByTestId('live-map-table-capped')).toHaveTextContent(
      'first 200 of 205',
    );
  });

  it('shows the Grade column and the health sort with the overlay on', async () => {
    const user = userEvent.setup();
    const onOverlay = vi.fn();
    const rows = buildStationRows(PLACES, NOW, ENTRIES);
    render(
      <LiveMapStationTable
        rows={rows}
        overlayOn
        onOverlay={onOverlay}
        overlayLoading
        overlayError
      />,
    );
    expect(screen.getByTestId('live-map-station-grade-TTPP')).toHaveTextContent('A');
    expect(screen.getByTestId('live-map-station-grade-MKJP')).toHaveTextContent('n/a');
    expect(screen.getByTestId('live-map-table-health-loading')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-table-health-error')).toBeInTheDocument();
    await user.selectOptions(screen.getByTestId('live-map-table-sort'), 'health');
    const icaos = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.getAttribute('data-testid'));
    expect(icaos).toEqual([
      'live-map-station-row-MZBZ',
      'live-map-station-row-TTPP',
      'live-map-station-row-MKJP',
    ]);
    await user.click(screen.getByTestId('live-map-table-health-overlay'));
    expect(onOverlay).toHaveBeenCalledWith(false);
  });

  it('falls back from the health sort when the overlay turns off', async () => {
    const user = userEvent.setup();
    const rows = buildStationRows(PLACES, NOW, ENTRIES);
    const { rerender } = render(
      <LiveMapStationTable rows={rows} overlayOn onOverlay={vi.fn()} />,
    );
    await user.selectOptions(screen.getByTestId('live-map-table-sort'), 'health');
    rerender(<LiveMapStationTable rows={rows} overlayOn={false} onOverlay={vi.fn()} />);
    expect(screen.getByTestId('live-map-table-sort')).toHaveValue('newest');
  });

  it('applies product, weather and age filters', async () => {
    const user = userEvent.setup();
    const rows = buildStationRows(PLACES, NOW);
    render(<LiveMapStationTable rows={rows} overlayOn={false} onOverlay={vi.fn()} />);
    await user.selectOptions(screen.getByTestId('live-map-table-product'), 'has-taf');
    expect(screen.getByTestId('live-map-table-count')).toHaveTextContent('1 of 3');
    await user.selectOptions(screen.getByTestId('live-map-table-product'), 'any');
    await user.selectOptions(screen.getByTestId('live-map-table-weather'), 'ts');
    expect(screen.getByTestId('live-map-station-row-MZBZ')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-table-count')).toHaveTextContent('1 of 3');
    await user.selectOptions(screen.getByTestId('live-map-table-weather'), 'any');
    await user.selectOptions(screen.getByTestId('live-map-table-age'), 'under-30');
    expect(screen.getByTestId('live-map-station-row-TTPP')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-table-count')).toHaveTextContent('1 of 3');
  });

  it('opens a station on row click and keyboard', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const rows = buildStationRows(PLACES, NOW);
    render(
      <LiveMapStationTable
        rows={rows}
        overlayOn={false}
        onOverlay={vi.fn()}
        onRowClick={onRowClick}
      />,
    );
    await user.click(screen.getByTestId('live-map-station-row-TTPP'));
    expect(onRowClick).toHaveBeenCalledWith('TTPP');
    screen.getByTestId('live-map-station-row-MZBZ').focus();
    await user.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledWith('MZBZ');
    await user.keyboard('x');
    expect(onRowClick).toHaveBeenCalledTimes(2);
    await user.keyboard(' ');
    expect(onRowClick).toHaveBeenCalledTimes(3);
  });

  it('shows the empty state without rows and tolerates no click handler', async () => {
    const user = userEvent.setup();
    render(<LiveMapStationTable rows={[]} overlayOn={false} onOverlay={vi.fn()} />);
    expect(screen.getByTestId('live-map-table-empty')).toHaveTextContent(
      'No stations in view.',
    );
    const rows = buildStationRows(PLACES.slice(0, 1), NOW);
    render(<LiveMapStationTable rows={rows} overlayOn={false} onOverlay={vi.fn()} />);
    await user.click(screen.getByTestId('live-map-station-row-TTPP'));
    screen.getByTestId('live-map-station-row-TTPP').focus();
    await user.keyboard('{Enter}');
  });
});
