/**
 * Station health Beta page: loading, error, verdict, tiles, views, sort,
 * filters, period, compare and the `?station=` link.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import { overview, station, STATIONS } from '@/test/stationHealthFixtures';
import { BetaApiError } from '@/utils/betaApi';
import * as api from '@/utils/stationHealthOverviewApi';
import { StationHealthBetaPage } from './StationHealthBetaPage';

vi.mock('@/utils/stationHealthOverviewApi', async (orig) => ({
  ...(await orig<typeof import('@/utils/stationHealthOverviewApi')>()),
  fetchHealthOverview: vi.fn(),
  fetchSchedules: vi.fn(),
  fetchIncidents: vi.fn(),
  fetchAuditReport: vi.fn(),
  saveSchedule: vi.fn(),
  deleteSchedule: vi.fn(),
  createIncident: vi.fn(),
  updateIncident: vi.fn(),
}));

const fetchOverview = vi.mocked(api.fetchHealthOverview);
const nav = vi.fn();

/** Render the page and wait for the table. */
async function renderPage(token?: string) {
  render(<StationHealthBetaPage onNavigate={nav} accessToken={token} />);
  await screen.findByTestId('health-table');
}

/** Station ids of the table rows, in order. */
function rowIds(): string[] {
  return screen
    .queryAllByTestId(/^health-row-/)
    .map((r) => r.getAttribute('data-testid')!.replace('health-row-', ''));
}

beforeEach(() => {
  nav.mockReset();
  fetchOverview.mockReset();
  fetchOverview.mockResolvedValue(overview());
  window.history.replaceState(null, '', '/station-health');
});

afterEach(() => vi.useRealTimers());

describe('load states', () => {
  it('shows loading, then the verdict, tiles and rows not met first', async () => {
    let resolve: (v: api.HealthOverview) => void = () => {};
    fetchOverview.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    render(<StationHealthBetaPage onNavigate={nav} />);
    expect(screen.getByTestId('health-loading')).toHaveTextContent('Loading');
    await act(async () => resolve(overview()));
    expect(screen.getByText('1 of 3 stations met WMO standards')).toHaveAttribute(
      'role',
      'status',
    );
    expect(screen.getByTestId('health-verdict')).toHaveTextContent(
      'Not met: TTPP, TAPA.',
    );
    expect(screen.getByTestId('health-sub')).toHaveTextContent(
      '17 Nov to 16 Dec 2026 · UTC',
    );
    expect(rowIds()).toEqual(['TTPP', 'TAPA', 'TBPB']);
    expect(screen.getByTestId('health-foot')).toHaveTextContent(
      'Showing 3 of 3 stations, not met first · Target 95% [confirm CAR / CMO target] · a blank cell means the metric does not apply',
    );
    expect(screen.getByTestId('health-foot')).not.toHaveTextContent('sample data');
    expect(screen.getByTestId('health-tile-rep')).toHaveTextContent('2 of 3 met');
    expect(screen.getByTestId('health-cell-TTPP-wmo')).toHaveTextContent('✕ Not met');
    expect(screen.getByTestId('health-cell-TBPB-wmo')).toHaveTextContent('✓ Met');
    expect(screen.getByTestId('health-row-TTPP').querySelector('th')).toHaveStyle({
      boxShadow: 'inset 4px 0 0 var(--error-solid)',
    });
    expect(screen.getByTestId('health-beta-notice')).toHaveTextContent(
      '95% target [confirm CAR / CMO target]',
    );
    expect(document.body.textContent).not.toMatch(/\bGrade\b/);
    expect(fetchOverview).toHaveBeenCalledWith(
      { window: '30d' },
      expect.any(AbortSignal),
      undefined,
    );
  });

  it('shows the load error and tries again', async () => {
    fetchOverview.mockRejectedValueOnce(new BetaApiError(0, 'x'));
    render(<StationHealthBetaPage onNavigate={nav} />);
    expect(await screen.findByTestId('health-error-text')).toHaveTextContent(
      'Could not load',
    );
    fireEvent.click(screen.getByTestId('health-retry'));
    await screen.findByTestId('health-table');
    expect(fetchOverview).toHaveBeenCalledTimes(2);
  });

  it('stays loading when the load is aborted', async () => {
    fetchOverview.mockRejectedValueOnce(new DOMException('a', 'AbortError'));
    render(<StationHealthBetaPage onNavigate={nav} />);
    await waitFor(() => expect(fetchOverview).toHaveBeenCalled());
    expect(screen.getByTestId('health-loading')).toBeVisible();
    expect(screen.queryByTestId('health-error')).toBeNull();
  });

  it('says all met, and no stations', async () => {
    fetchOverview.mockResolvedValueOnce(overview({ stations: [STATIONS[2]!] }));
    const { unmount } = render(<StationHealthBetaPage onNavigate={nav} />);
    expect(await screen.findByText('All 1 stations met WMO standards')).toBeVisible();
    expect(screen.queryByTestId('health-verdict-show-bad')).toBeNull();
    expect(screen.getByTestId('health-verdict')).toHaveAttribute('data-tone', 'ok');
    unmount();
    fetchOverview.mockResolvedValueOnce(overview({ stations: [] }));
    render(<StationHealthBetaPage onNavigate={nav} />);
    expect(await screen.findByText('No stations match these filters')).toBeVisible();
    expect(screen.getByTestId('health-empty')).toHaveTextContent('No stations match.');
  });
});

describe('views, tiles and sort', () => {
  it('switches every column view', async () => {
    await renderPage();
    const heads = () =>
      within(screen.getByTestId('health-table'))
        .getAllByRole('columnheader')
        .map((h) => h.querySelector('button')?.firstChild?.textContent);
    expect(heads()).toEqual([
      'Station',
      'WMO standards',
      'Lowest metric',
      'Converter errors',
    ]);
    fireEvent.click(screen.getByTestId('health-view-rep'));
    expect(heads()).toHaveLength(5);
    expect(screen.getByTestId('health-view-rep')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByTestId('health-view-qual'));
    expect(heads()[1]).toBe('TAC syntax valid (%)');
    fireEvent.click(screen.getByTestId('health-view-conv'));
    expect(heads()).toContain('Most common issue');
    expect(screen.getByTestId('health-cell-TAPA-top_issue')).toHaveTextContent(
      'Visibility',
    );
    fireEvent.click(screen.getByTestId('health-view-all'));
    expect(heads()).toHaveLength(10);
    expect(screen.getByTestId('health-cell-TAPA-taf_availability')).toHaveTextContent(
      /^$/,
    );
    expect(screen.getByTestId('health-cell-TTPP-taf_timeliness')).toHaveTextContent(
      '▼ 0',
    );
  });

  it('presses tiles and the Show button', async () => {
    await renderPage();
    fireEvent.click(screen.getByTestId('health-tile-rep'));
    expect(screen.getByTestId('health-tile-rep')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('health-view-rep')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(rowIds()).toEqual(['TTPP']);
    fireEvent.click(screen.getByTestId('health-tile-rep'));
    expect(screen.getByTestId('health-view-comp')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(rowIds()).toHaveLength(3);
    fireEvent.click(screen.getByTestId('health-tile-conv'));
    expect(rowIds()).toEqual(['TAPA']);
    fireEvent.click(screen.getByTestId('health-tile-qual'));
    expect(rowIds()).toEqual(['TAPA']);
    fireEvent.click(screen.getByTestId('health-verdict-show-bad'));
    expect(screen.getByTestId('health-status')).toHaveValue('bad');
    expect(rowIds()).toEqual(['TTPP', 'TAPA']);
  });

  it('sorts each way and shows header tooltips', async () => {
    await renderPage();
    const stationTh = screen.getByTestId('health-sort-icao').closest('th')!;
    expect(stationTh).toHaveAttribute('aria-sort', 'none');
    fireEvent.click(screen.getByTestId('health-sort-icao'));
    expect(stationTh).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByTestId('health-sort-icao')).toHaveTextContent('Station ▲');
    expect(rowIds()).toEqual(['TAPA', 'TBPB', 'TTPP']);
    expect(screen.getByTestId('health-foot')).not.toHaveTextContent('not met first');
    fireEvent.click(screen.getByTestId('health-sort-icao'));
    expect(stationTh).toHaveAttribute('aria-sort', 'descending');
    expect(rowIds()).toEqual(['TTPP', 'TBPB', 'TAPA']);
    fireEvent.click(screen.getByTestId('health-sort-errors'));
    expect(rowIds()).toEqual(['TBPB', 'TTPP', 'TAPA']);
    const btn = screen.getByTestId('health-sort-lowest');
    fireEvent.mouseEnter(btn);
    expect(screen.getByTestId('health-tip')).toHaveTextContent(
      'weakest of the nine metrics',
    );
    fireEvent.mouseLeave(btn);
    expect(screen.queryByTestId('health-tip')).toBeNull();
    fireEvent.focus(btn);
    expect(screen.getByTestId('health-tip')).toBeVisible();
    fireEvent.blur(btn);
    fireEvent.mouseEnter(screen.getByTestId('health-sort-icao'));
    expect(screen.queryByTestId('health-tip')).toBeNull();
  });
});

describe('search, status and filters', () => {
  it('searches, filters by status and clears', async () => {
    await renderPage();
    fireEvent.change(screen.getByTestId('health-search'), {
      target: { value: 'barbados' },
    });
    expect(rowIds()).toEqual(['TBPB']);
    fireEvent.click(screen.getByTestId('health-clear'));
    expect(rowIds()).toHaveLength(3);
    expect(screen.queryByTestId('health-clear')).toBeNull();
    fireEvent.change(screen.getByTestId('health-status'), { target: { value: 'ok' } });
    expect(rowIds()).toEqual(['TBPB']);
    fireEvent.change(screen.getByTestId('health-search'), { target: { value: 'zzz' } });
    expect(screen.getByTestId('health-empty')).toBeVisible();
    fireEvent.click(screen.getByTestId('health-empty-clear'));
    expect(rowIds()).toHaveLength(3);
  });

  it('uses the filter panel and refetches for a product', async () => {
    fetchOverview.mockResolvedValue(
      overview({ stations: STATIONS.map((s) => ({ ...s, cmo_member: false })) }),
    );
    await renderPage();
    const toggle = screen.getByTestId('health-filters-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('health-filter-group-hint')).toHaveTextContent(
      '[to confirm]',
    );
    expect(
      within(screen.getByTestId('health-filter-country')).getAllByRole('option'),
    ).toHaveLength(4);
    fireEvent.change(screen.getByTestId('health-filter-icao'), {
      target: { value: 'NAM' },
    });
    expect(toggle).toHaveTextContent('Filters (1)');
    expect(screen.getByText('No stations match these filters')).toBeVisible();
    fireEvent.change(screen.getByTestId('health-filter-icao'), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByTestId('health-filter-wmo'), {
      target: { value: 'IV' },
    });
    fireEvent.change(screen.getByTestId('health-filter-country'), {
      target: { value: 'Barbados' },
    });
    expect(rowIds()).toEqual(['TBPB']);
    fireEvent.change(screen.getByTestId('health-filter-group'), {
      target: { value: 'cmo' },
    });
    expect(rowIds()).toEqual([]);
    fireEvent.change(screen.getByTestId('health-filter-product'), {
      target: { value: 'taf' },
    });
    await waitFor(() =>
      expect(fetchOverview).toHaveBeenLastCalledWith(
        { product: 'taf', window: '30d' },
        expect.any(AbortSignal),
        undefined,
      ),
    );
    fireEvent.click(screen.getByTestId('health-filters-clear'));
    expect(toggle).toHaveTextContent(/^Filters$/);
    await waitFor(() => expect(rowIds()).toHaveLength(3));
    fireEvent.click(toggle);
    expect(screen.queryByTestId('health-filters')).toBeNull();
  });

  it('hides the group hint when CMO members are set', async () => {
    await renderPage();
    fireEvent.click(screen.getByTestId('health-filters-toggle'));
    expect(screen.queryByTestId('health-filter-group-hint')).toBeNull();
  });
});

describe('period', () => {
  it('changes window and checks a custom range', async () => {
    // Pin the date: the range below is only out of order while today is
    // before 2026-12-20 (the default end date is today).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await renderPage();
    fireEvent.change(screen.getByTestId('health-period'), { target: { value: '6h' } });
    await waitFor(() =>
      expect(fetchOverview).toHaveBeenLastCalledWith(
        { window: '6h' },
        expect.any(AbortSignal),
        undefined,
      ),
    );
    fetchOverview.mockResolvedValueOnce(overview({ window: '' }));
    fireEvent.change(screen.getByTestId('health-period'), {
      target: { value: 'custom' },
    });
    expect(screen.getByTestId('health-range')).toBeVisible();
    await waitFor(() => expect(fetchOverview).toHaveBeenCalledTimes(3));
    const last = fetchOverview.mock.calls.at(-1)![0];
    expect(last).toHaveProperty('from');
    expect(last).not.toHaveProperty('window');
    fireEvent.change(screen.getByTestId('health-range-from'), {
      target: { value: '2026-12-20' },
    });
    fireEvent.change(screen.getByTestId('health-range-to'), {
      target: { value: '2026-12-10' },
    });
    expect(screen.getByTestId('health-range-error')).toHaveTextContent('start date');
    expect(screen.getByTestId('health-range-from')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(fetchOverview).toHaveBeenCalledTimes(3);
    fetchOverview.mockRejectedValueOnce(
      new BetaApiError(400, 'Range longer than 366 days.'),
    );
    fireEvent.change(screen.getByTestId('health-range-from'), {
      target: { value: '2024-01-01' },
    });
    expect(await screen.findByTestId('health-error-text')).toHaveTextContent(
      'Range longer than 366 days.',
    );
    expect(screen.getByTestId('health-period')).toBeVisible();
  });
});

describe('compare', () => {
  const five = [
    ...STATIONS,
    station('TNCM', { name: 'Princess Juliana' }),
    station('TGPY', { name: 'Maurice Bishop' }),
  ];

  it('ticks up to four, ignores a fifth and compares', async () => {
    fetchOverview.mockResolvedValue(overview({ stations: five }));
    await renderPage();
    const open = screen.getByTestId('health-compare-open');
    expect(open).toBeDisabled();
    expect(open).toHaveTextContent('Compare');
    expect(screen.getByTestId('health-sel-text')).toHaveTextContent('Pick a station');
    fireEvent.click(screen.getByLabelText('Select TTPP to compare'));
    expect(open).toHaveTextContent('View TTPP');
    expect(screen.getByTestId('health-row-TTPP')).toHaveClass('bp-row-sel');
    fireEvent.click(open);
    expect(screen.getByTestId('health-compare-title')).toHaveTextContent(
      'TTPP · Piarco: all metrics',
    );
    fireEvent.click(screen.getByTestId('health-compare-feed'));
    expect(nav).toHaveBeenCalledWith('feed', '?station=TTPP');
    for (const id of ['TAPA', 'TBPB', 'TNCM']) {
      fireEvent.click(screen.getByLabelText(`Select ${id} to compare`));
    }
    expect(screen.getByTestId('health-sel-text')).toHaveTextContent(
      '4 selected (most allowed)',
    );
    fireEvent.click(screen.getByLabelText('Select TGPY to compare'));
    expect(screen.getByLabelText('Select TGPY to compare')).not.toBeChecked();
    expect(screen.getByTestId('health-compare-title')).toHaveTextContent(
      'Comparing 4 stations',
    );
    expect(screen.queryByTestId('health-compare-feed')).toBeNull();
    expect(screen.getByTestId('health-compare-taf_timeliness-TTPP')).toHaveTextContent(
      '▼ 0',
    );
    expect(screen.getByTestId('health-compare')).toHaveTextContent(
      'marks a value below the 95% target. Tick more stations to compare, up to 4.',
    );
    fireEvent.click(screen.getByTestId('health-compare-close'));
    expect(screen.queryByTestId('health-compare')).toBeNull();
    expect(open).toHaveTextContent('Compare 4');
    fireEvent.click(screen.getByTestId('health-station-TGPY'));
    expect(screen.getByTestId('health-compare-title')).toHaveTextContent(
      'TGPY · Maurice Bishop',
    );
    fireEvent.click(screen.getByTestId('health-station-TAPA'));
    expect(screen.getByTestId('health-compare-title')).toHaveTextContent(
      'Comparing 2 stations',
    );
    fireEvent.click(screen.getByTestId('health-station-TAPA'));
    fireEvent.click(screen.getByTestId('health-compare-clear'));
    expect(screen.queryByTestId('health-compare')).toBeNull();
    expect(open).toBeDisabled();
  });

  it('opens the station named in the URL', async () => {
    window.history.replaceState(null, '', '/station-health?station=tapa');
    await renderPage();
    expect(await screen.findByTestId('health-compare-title')).toHaveTextContent(
      'TAPA · V.C. Bird: all metrics',
    );
  });

  it('ignores a URL station that is not in the data', async () => {
    window.history.replaceState(null, '', '/station-health?station=ZZZZ');
    await renderPage();
    expect(screen.queryByTestId('health-compare')).toBeNull();
  });
});
