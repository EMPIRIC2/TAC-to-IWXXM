/**
 * Station health Beta page actions: Needs action, definitions, CSV export,
 * audit report, and the signed-out drawers.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { incident, overview } from '@/test/stationHealthFixtures';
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

const nav = vi.fn();
const create = vi.fn(() => 'blob:x');

/** Render the page and wait for the table. */
async function renderPage(token?: string) {
  render(<StationHealthBetaPage onNavigate={nav} accessToken={token} />);
  await screen.findByTestId('health-table');
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.fetchHealthOverview).mockResolvedValue(overview());
  vi.mocked(api.fetchIncidents).mockResolvedValue([]);
  vi.mocked(api.fetchSchedules).mockResolvedValue([]);
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  window.history.replaceState(null, '', '/station-health');
});

describe('needs action', () => {
  it('lists below-target and setup rows with their actions', async () => {
    await renderPage();
    const toggle = screen.getByTestId('health-act-toggle');
    expect(toggle).toHaveTextContent('1 open incident. 2 setup tasks.');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    const row = screen.getByTestId('health-act-below-TTPP-taf_timeliness');
    expect(row).toHaveTextContent('TTPP · TAF timeliness 0%');
    expect(row).toHaveTextContent('Target 95%.');
    fireEvent.click(screen.getByTestId('health-act-feed-TTPP-taf_timeliness'));
    expect(nav).toHaveBeenCalledWith('feed', '?station=TTPP&product=TAF');
    expect(screen.getByTestId('health-act-schedules')).toHaveTextContent(
      '12 stations · no expected METAR or TAF schedule',
    );
    fireEvent.click(screen.getByTestId('health-act-schematron-btn'));
    expect(screen.getByTestId('health-act-schematron-note')).toHaveTextContent(
      'set by the service operator',
    );
    fireEvent.click(screen.getByTestId('health-act-schematron-btn'));
    expect(screen.queryByTestId('health-act-schematron-note')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.queryByTestId('health-act-schedules')).toBeNull();
  });

  it('links METAR metrics to METARs and says when nothing needs action', async () => {
    vi.mocked(api.fetchHealthOverview).mockResolvedValueOnce(
      overview({
        needs_action: {
          below_target: [{ icao: 'TAPA', metric_id: 'metar_timeliness', pct: 91.5 }],
          stations_without_schedule: 0,
          open_incidents: 0,
          schematron_not_run: true,
        },
      }),
    );
    const { unmount } = render(<StationHealthBetaPage onNavigate={nav} />);
    fireEvent.click(await screen.findByTestId('health-act-toggle'));
    expect(screen.queryByTestId('health-act-schedules')).toBeNull();
    fireEvent.click(screen.getByTestId('health-act-feed-TAPA-metar_timeliness'));
    expect(nav).toHaveBeenCalledWith('feed', '?station=TAPA&product=METAR');
    unmount();
    vi.mocked(api.fetchHealthOverview).mockResolvedValueOnce(
      overview({
        needs_action: {
          below_target: [],
          stations_without_schedule: 0,
          open_incidents: 0,
          schematron_not_run: false,
        },
      }),
    );
    render(<StationHealthBetaPage onNavigate={nav} />);
    expect(await screen.findByTestId('health-act-toggle')).toHaveTextContent(
      'Nothing needs action.',
    );
  });

  it('shows sign-in panels in the drawers for a guest', async () => {
    await renderPage();
    fireEvent.click(screen.getByTestId('health-act-toggle'));
    fireEvent.click(screen.getByTestId('health-act-incident-TTPP-taf_timeliness'));
    expect(await screen.findByTestId('health-incident-lock')).toHaveTextContent(
      'Sign in to open an incident',
    );
    fireEvent.click(screen.getByTestId('health-incident-lock-sign-in'));
    expect(nav).toHaveBeenCalledWith('login');
    fireEvent.click(screen.getByTestId('health-incident-close'));
    await waitFor(() => expect(screen.queryByTestId('health-incident')).toBeNull());
    fireEvent.click(screen.getByTestId('health-act-set-schedules'));
    expect(await screen.findByTestId('health-schedules-lock')).toHaveTextContent(
      'Sign in to set schedules',
    );
    fireEvent.click(screen.getByTestId('health-schedules-close'));
    await waitFor(() => expect(screen.queryByTestId('health-schedules')).toBeNull());
    vi.mocked(api.fetchIncidents).mockResolvedValueOnce([
      incident('1', { opened_by_me: false }),
    ]);
    fireEvent.click(screen.getByTestId('health-act-log'));
    expect(await screen.findByTestId('health-log-item-1')).toHaveTextContent(
      'TAF late',
    );
    expect(screen.getByTestId('health-log-guest')).toBeVisible();
    expect(screen.queryByTestId('health-log-edit-1')).toBeNull();
    fireEvent.click(screen.getByTestId('health-log-close'));
    await waitFor(() => expect(screen.queryByTestId('health-log')).toBeNull());
  });

  it('opens a prefilled incident, then the log, then edits from the log', async () => {
    vi.mocked(api.createIncident).mockResolvedValue(incident('9'));
    await renderPage('tok');
    fireEvent.click(screen.getByTestId('health-act-toggle'));
    fireEvent.click(screen.getByTestId('health-act-incident-TTPP-taf_timeliness'));
    expect(await screen.findByTestId('health-inc-station')).toHaveValue('TTPP');
    expect(screen.getByTestId('health-inc-metric')).toHaveValue('taf_timeliness');
    fireEvent.change(screen.getByTestId('health-inc-title'), {
      target: { value: 'TAF late' },
    });
    fireEvent.click(screen.getByTestId('health-inc-submit'));
    expect(await screen.findByTestId('health-inc-done')).toHaveTextContent(
      'Incident opened for TTPP.',
    );
    expect(api.fetchHealthOverview).toHaveBeenCalledTimes(2);
    vi.mocked(api.fetchIncidents).mockResolvedValue([incident('9')]);
    fireEvent.click(screen.getByTestId('health-inc-show-log'));
    fireEvent.click(await screen.findByTestId('health-log-edit-9'));
    expect(await screen.findByTestId('health-inc-header')).toHaveTextContent(
      'TTPP · TAF timeliness',
    );
    expect(screen.queryByTestId('health-log')).toBeNull();
  });
});

describe('definitions and export', () => {
  it('opens the definitions with the API target', async () => {
    vi.mocked(api.fetchHealthOverview).mockResolvedValueOnce(
      overview({ target_pct: 90, target_note: 'Confirm CMO target' }),
    );
    await renderPage();
    const toggle = screen.getByTestId('health-how-toggle');
    expect(toggle).toHaveTextContent('Definitions, the 90% target and sources.');
    fireEvent.click(toggle);
    expect(screen.getByTestId('health-how-target')).toHaveTextContent(
      '90% for availability and timeliness, as in ICAO regional OPMET monitoring. [Confirm CMO target]',
    );
    expect(screen.getByTestId('health-how-list')).toHaveTextContent(
      'from 15 min before to 6 min after observation time',
    );
    fireEvent.click(screen.getByRole('link', { name: 'Rule catalogs' }));
    expect(nav).toHaveBeenCalledWith('catalog');
  });

  it('exports the shown rows as CSV', async () => {
    await renderPage();
    fireEvent.click(screen.getByTestId('health-export-csv'));
    expect(create).toHaveBeenCalledTimes(1);
    const blob = (create.mock.calls[0] as unknown as [Blob])[0];
    expect(await blob.text()).toContain('"TTPP","Piarco"');
    const link = vi.mocked(HTMLAnchorElement.prototype.click).mock
      .contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('station-health-30d.csv');
  });

  it('names a custom-range export', async () => {
    vi.mocked(api.fetchHealthOverview).mockResolvedValueOnce(overview({ window: '' }));
    await renderPage();
    fireEvent.click(screen.getByTestId('health-export-csv'));
    const link = vi.mocked(HTMLAnchorElement.prototype.click).mock
      .contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('station-health-custom.csv');
  });
});

describe('audit report', () => {
  it('generates, shows progress, errors and checks the choices', async () => {
    let finish: (v: { blob: Blob; filename: string }) => void = () => {};
    vi.mocked(api.fetchAuditReport).mockReturnValueOnce(
      new Promise((r) => (finish = r)),
    );
    await renderPage('tok');
    fireEvent.click(screen.getByTestId('health-audit-open'));
    const drawer = await screen.findByTestId('health-audit');
    expect(drawer).toHaveTextContent('CMO criteria [to confirm]');
    expect(drawer).toHaveTextContent(
      'ICAO OPMET monitoring (availability, timeliness, 95%)',
    );
    fireEvent.change(screen.getByTestId('health-audit-period'), {
      target: { value: '90d' },
    });
    fireEvent.click(screen.getByTestId('health-audit-format-csv'));
    fireEvent.click(screen.getByTestId('health-audit-measure-cmo'));
    fireEvent.click(screen.getByTestId('health-audit-generate'));
    expect(screen.getByTestId('health-audit-generate')).toHaveTextContent(
      'Generating…',
    );
    expect(screen.getByTestId('health-audit-generate')).toBeDisabled();
    expect(api.fetchAuditReport).toHaveBeenCalledWith(
      {
        window: '90d',
        format: 'csv',
        measures: ['icao_opmet', 'wdqms', 'cmo'],
        include: ['metrics', 'below_target', 'incidents', 'definitions'],
      },
      'tok',
    );
    await act(async () => finish({ blob: new Blob(['a']), filename: 'audit.csv' }));
    expect(screen.getByTestId('health-audit-done')).toHaveTextContent(
      'Report downloaded: audit.csv',
    );
    vi.mocked(api.fetchAuditReport).mockRejectedValueOnce(new BetaApiError(401, 'x'));
    fireEvent.click(screen.getByTestId('health-audit-generate'));
    expect(await screen.findByTestId('health-audit-error')).toHaveTextContent(
      'Sign in again',
    );
    for (const key of ['icao_opmet', 'wdqms', 'cmo']) {
      fireEvent.click(screen.getByTestId(`health-audit-measure-${key}`));
    }
    expect(screen.getByTestId('health-audit-measure-error')).toHaveTextContent(
      'Choose at least one measure.',
    );
    for (const key of ['metrics', 'below_target', 'incidents', 'definitions']) {
      fireEvent.click(screen.getByTestId(`health-audit-include-${key}`));
    }
    expect(screen.getByTestId('health-audit-include-error')).toBeVisible();
    expect(screen.getByTestId('health-audit-generate')).toBeDisabled();
    fireEvent.click(screen.getByTestId('health-audit-close'));
    await waitFor(() => expect(screen.queryByTestId('health-audit')).toBeNull());
  });

  it('opens before the data loads with default criteria', async () => {
    vi.mocked(api.fetchHealthOverview).mockReturnValueOnce(new Promise(() => {}));
    render(<StationHealthBetaPage onNavigate={nav} />);
    fireEvent.click(screen.getByTestId('health-audit-open'));
    expect(await screen.findByTestId('health-audit')).toHaveTextContent(
      'CMO criteria [to confirm]',
    );
  });

  it('shows configured CMO criteria without the note', async () => {
    vi.mocked(api.fetchHealthOverview).mockResolvedValueOnce(
      overview({
        cmo_criteria: { label: 'CMO rule 2026', configured: true, note: '' },
      }),
    );
    await renderPage();
    fireEvent.click(screen.getByTestId('health-audit-open'));
    expect(await screen.findByTestId('health-audit')).toHaveTextContent(
      'CMO rule 2026',
    );
    expect(screen.getByTestId('health-audit')).not.toHaveTextContent('[to confirm]');
  });

  it('gives focus back to the Audit report button on Escape', async () => {
    await renderPage();
    const opener = screen.getByTestId('health-audit-open');
    opener.focus();
    fireEvent.click(opener);
    const drawer = await screen.findByTestId('health-audit');
    fireEvent.keyDown(drawer, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('health-audit')).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
