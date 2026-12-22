/**
 * Regression tests for the lead's design-fidelity findings (4, 16, 17) on
 * the Station health Beta page. Each test is named after its finding id.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097] [Corpus: ui-style]
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { overview, STATIONS } from '@/test/stationHealthFixtures';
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

const nav = vi.fn();

/** Render the page and wait for the table. */
async function renderPage(token?: string) {
  const view = render(<StationHealthBetaPage onNavigate={nav} accessToken={token} />);
  await screen.findByTestId('health-table');
  return view;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.fetchHealthOverview).mockResolvedValue(overview());
  vi.mocked(api.fetchIncidents).mockResolvedValue([]);
  vi.mocked(api.fetchSchedules).mockResolvedValue([]);
  window.history.replaceState(null, '', '/station-health');
});

describe('design fidelity 4 filters baseline', () => {
  it('D4: the CMO hint sits under the grid, not in the Group cell', async () => {
    vi.mocked(api.fetchHealthOverview).mockResolvedValue(
      overview({ stations: STATIONS.map((s) => ({ ...s, cmo_member: false })) }),
    );
    await renderPage();
    fireEvent.click(screen.getByTestId('health-filters-toggle'));
    const grid = screen.getByTestId('health-filters-grid');
    const hint = screen.getByTestId('health-filter-group-hint');
    expect(grid).not.toContainElement(hint);
    expect(screen.getByTestId('health-filters')).toContainElement(hint);
    expect(hint).toHaveTextContent('CMO member list (not set up)');
    expect(screen.getByTestId('health-filter-group')).toHaveAttribute(
      'aria-describedby',
      'health-f-group-hint',
    );
  });
});

describe('design fidelity 16 audit periods', () => {
  it('D16: the audit period explains that 90 days are kept', async () => {
    await renderPage();
    fireEvent.click(screen.getByTestId('health-audit-open'));
    const period = await screen.findByTestId('health-audit-period');
    expect(period).toHaveAttribute('aria-describedby', 'health-audit-period-hint');
    expect(screen.getByTestId('health-audit-period-hint')).toHaveTextContent(
      'The service keeps 90 days of reports.',
    );
  });
});

describe('design fidelity 17 short below-target list', () => {
  it('D17: shows the 3 worst rows, then Show N more expands and folds the rest', async () => {
    const pcts = [50, 10, 90, 30, 70];
    vi.mocked(api.fetchHealthOverview).mockResolvedValue(
      overview({
        needs_action: {
          below_target: pcts.map((pct, i) => ({
            icao: `TA0${i}`,
            metric_id: 'taf_timeliness',
            pct,
          })),
          stations_without_schedule: 0,
          open_incidents: 0,
          schematron_not_run: false,
        },
      }),
    );
    await renderPage();
    fireEvent.click(screen.getByTestId('health-act-toggle'));
    const rows = () =>
      screen
        .getAllByTestId(/^health-act-below-TA/)
        .map((r) => r.getAttribute('data-testid'));
    expect(rows()).toEqual([
      'health-act-below-TA01-taf_timeliness',
      'health-act-below-TA03-taf_timeliness',
      'health-act-below-TA00-taf_timeliness',
    ]);
    const more = screen.getByTestId('health-act-below-more');
    expect(more).toHaveTextContent('Show 2 more');
    expect(more).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(more);
    expect(rows()).toHaveLength(5);
    expect(more).toHaveTextContent('Show fewer');
    expect(more).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(more);
    expect(rows()).toHaveLength(3);
  });

  it('D17: three or fewer rows need no Show more button', async () => {
    await renderPage();
    fireEvent.click(screen.getByTestId('health-act-toggle'));
    expect(screen.queryByTestId('health-act-below-more')).toBeNull();
  });
});
