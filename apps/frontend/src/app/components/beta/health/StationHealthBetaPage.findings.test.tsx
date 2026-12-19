/**
 * Regression tests for the adversarial and end-to-end findings on the
 * Station health Beta page. Each test is named after its finding id.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097] [Corpus: ui-style]
 */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { incident, overview, station, STATIONS } from '@/test/stationHealthFixtures';
import { BetaApiError } from '@/utils/betaApi';
import * as api from '@/utils/stationHealthOverviewApi';
import { HealthIncidentDrawer } from './HealthIncidentDrawer';
import { HealthIncidentLog } from './HealthIncidentLog';
import { HealthScheduleDrawer } from './HealthScheduleDrawer';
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

/** Click a control three times in one tick, before React renders again. */
function tripleClick(el: HTMLElement) {
  act(() => {
    el.click();
    el.click();
    el.click();
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.fetchHealthOverview).mockResolvedValue(overview());
  vi.mocked(api.fetchIncidents).mockResolvedValue([]);
  vi.mocked(api.fetchSchedules).mockResolvedValue([]);
  window.history.replaceState(null, '', '/station-health');
});

describe('H4 one request per save', () => {
  it('H4: three clicks on Open incident in one tick send one POST', async () => {
    vi.mocked(api.createIncident).mockResolvedValue(incident('9'));
    render(
      <HealthIncidentDrawer
        target={{ kind: 'new', icao: 'TTPP', metric: 'taf_timeliness' }}
        onClose={vi.fn()}
        token="tok"
        stations={[{ icao: 'TTPP', name: 'Piarco' }]}
        onSignIn={vi.fn()}
        onChanged={vi.fn()}
        onShowLog={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByTestId('health-inc-title'), {
      target: { value: 'TAF late' },
    });
    tripleClick(screen.getByTestId('health-inc-submit'));
    expect(await screen.findByTestId('health-inc-done')).toBeVisible();
    expect(api.createIncident).toHaveBeenCalledTimes(1);
  });

  it('H4: three clicks on Save changes in one tick send one PATCH', async () => {
    const open = incident('1');
    vi.mocked(api.updateIncident).mockResolvedValue(open);
    render(
      <HealthIncidentDrawer
        target={{ kind: 'edit', incident: open }}
        onClose={vi.fn()}
        token="tok"
        stations={[]}
        onSignIn={vi.fn()}
        onChanged={vi.fn()}
        onShowLog={vi.fn()}
      />,
    );
    tripleClick(screen.getByTestId('health-inc-submit'));
    expect(await screen.findByTestId('health-inc-done')).toBeVisible();
    expect(api.updateIncident).toHaveBeenCalledTimes(1);
  });

  it('H4: three clicks on Save schedule in one tick send one PATCH', async () => {
    vi.mocked(api.saveSchedule).mockResolvedValue({
      icao: 'TTPP',
      metar_interval_minutes: 30,
      operating: 'F',
      operating_hours_utc: null,
      taf_type_hours: 24,
      source: 'operator',
      updated_at: null,
      set_by_me: true,
    });
    render(
      <HealthScheduleDrawer
        open
        onClose={vi.fn()}
        token="tok"
        stations={[{ icao: 'TTPP', name: 'Piarco' }]}
        onSignIn={vi.fn()}
        onChanged={vi.fn()}
      />,
    );
    await screen.findByTestId('health-sched-list-empty');
    fireEvent.change(screen.getByTestId('health-sched-station'), {
      target: { value: 'TTPP' },
    });
    tripleClick(screen.getByTestId('health-sched-save'));
    expect(await screen.findByTestId('health-sched-done')).toBeVisible();
    expect(api.saveSchedule).toHaveBeenCalledTimes(1);
  });

  it('H4: three clicks on Generate report in one tick send one request', async () => {
    vi.mocked(api.fetchAuditReport).mockResolvedValue({
      blob: new Blob(['a']),
      filename: 'a.pdf',
    });
    Object.assign(URL, {
      createObjectURL: vi.fn(() => 'blob:x'),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await renderPage();
    fireEvent.click(screen.getByTestId('health-audit-open'));
    tripleClick(await screen.findByTestId('health-audit-generate'));
    expect(await screen.findByTestId('health-audit-done')).toBeVisible();
    expect(api.fetchAuditReport).toHaveBeenCalledTimes(1);
  });
});

describe('M5 tables scroll inside their box', () => {
  it('M5: the main and compare tables sit in relative, shrinkable scroll boxes', async () => {
    await renderPage();
    const box = screen.getByTestId('health-table').parentElement as HTMLElement;
    expect(box).toHaveClass('bp-scroll');
    expect(box.style.position).toBe('relative');
    expect(box.style.minWidth).toBe('0px');
    expect(screen.getByTestId('health-stations').style.minWidth).toBe('0px');
    fireEvent.click(screen.getByTestId('health-station-TTPP'));
    const cmp = within(screen.getByTestId('health-compare')).getByRole('table');
    expect(cmp.parentElement).toHaveClass('bp-scroll');
    expect((cmp.parentElement as HTMLElement).style.position).toBe('relative');
  });
});

describe('M9 401 on load', () => {
  it('M9: a 401 with a token says the session ended', async () => {
    vi.mocked(api.fetchHealthOverview).mockRejectedValue(new BetaApiError(401, 'x'));
    render(<StationHealthBetaPage onNavigate={nav} accessToken="old" />);
    expect(await screen.findByTestId('health-error-text')).toHaveTextContent(
      'Your session has ended. Sign in again.',
    );
    expect(api.fetchHealthOverview).toHaveBeenCalledWith(
      { window: '30d' },
      expect.any(AbortSignal),
      'old',
    );
  });

  it('M9: a failure that is not an API error keeps the connection text', async () => {
    vi.mocked(api.fetchHealthOverview).mockRejectedValue(new Error('x'));
    render(<StationHealthBetaPage onNavigate={nav} accessToken="tok" />);
    expect(await screen.findByTestId('health-error-text')).toHaveTextContent(
      'Check your connection',
    );
  });

  it('M9: a 401 without a token keeps the connection text', async () => {
    vi.mocked(api.fetchHealthOverview).mockRejectedValue(new BetaApiError(401, 'x'));
    render(<StationHealthBetaPage onNavigate={nav} />);
    expect(await screen.findByTestId('health-error-text')).toHaveTextContent(
      'Check your connection',
    );
  });

  it('M9: the incident log says sign in, not session ended, for a guest 401', async () => {
    vi.mocked(api.fetchIncidents).mockRejectedValue(new BetaApiError(401, 'x'));
    const props = {
      open: true,
      onClose: vi.fn(),
      version: 0,
      onEdit: vi.fn(),
      onSignIn: vi.fn(),
    };
    const { rerender } = render(<HealthIncidentLog {...props} />);
    expect(await screen.findByTestId('health-log-error')).toHaveTextContent(
      'Sign in to see this.',
    );
    rerender(<HealthIncidentLog {...props} token="old" />);
    await waitFor(() =>
      expect(screen.getByTestId('health-log-error')).toHaveTextContent(
        'Your session has ended. Sign in again.',
      ),
    );
  });
});

describe('M10 missing station fields', () => {
  it('M10: rows with null name, country and note still render', async () => {
    vi.mocked(api.fetchHealthOverview).mockResolvedValue(
      overview({
        target_note: '',
        stations: [station('TXKF', { name: '', country: '' })],
      }),
    );
    await renderPage();
    expect(screen.getByTestId('health-row-TXKF')).toBeVisible();
    fireEvent.change(screen.getByTestId('health-search'), { target: { value: 'tx' } });
    expect(screen.getByTestId('health-row-TXKF')).toBeVisible();
  });
});

describe('backend 409 incident limit', () => {
  it('409: the drawer shows the API sentence', async () => {
    vi.mocked(api.createIncident).mockRejectedValue(
      new BetaApiError(
        409,
        'You can have up to 20 open incidents. Close one to open another.',
      ),
    );
    render(
      <HealthIncidentDrawer
        target={{ kind: 'new', icao: 'TTPP', metric: 'taf_timeliness' }}
        onClose={vi.fn()}
        token="tok"
        stations={[{ icao: 'TTPP', name: 'Piarco' }]}
        onSignIn={vi.fn()}
        onChanged={vi.fn()}
        onShowLog={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByTestId('health-inc-title'), {
      target: { value: 'TAF late' },
    });
    fireEvent.click(screen.getByTestId('health-inc-submit'));
    expect(await screen.findByTestId('health-inc-error')).toHaveTextContent(
      'You can have up to 20 open incidents. Close one to open another.',
    );
  });
});

describe('L1 focus', () => {
  it('L1: focus goes back to Open incident when the incident drawer closes', async () => {
    await renderPage('tok');
    fireEvent.click(screen.getByTestId('health-act-toggle'));
    const opener = screen.getByTestId('health-act-incident-TTPP-taf_timeliness');
    opener.focus();
    fireEvent.click(opener);
    const drawer = await screen.findByTestId('health-incident');
    fireEvent.keyDown(drawer, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('health-incident')).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('L1: View and Compare focus the compare heading; Show the N focuses the stations', async () => {
    await renderPage();
    fireEvent.click(screen.getByTestId('health-station-TTPP'));
    await waitFor(() =>
      expect(screen.getByTestId('health-compare-title')).toHaveFocus(),
    );
    fireEvent.click(screen.getByTestId('health-compare-close'));
    fireEvent.click(screen.getByTestId('health-compare-open'));
    await waitFor(() =>
      expect(screen.getByTestId('health-compare-title')).toHaveFocus(),
    );
    fireEvent.click(screen.getByTestId('health-verdict-show-bad'));
    await waitFor(() => expect(screen.getByTestId('health-stations')).toHaveFocus());
  });
});

describe('L2 hit areas', () => {
  it('L2: sort and station buttons are 44px tall without changing the row', async () => {
    await renderPage();
    const sort = screen.getByTestId('health-sort-icao');
    expect(sort.style.minHeight).toBe('44px');
    expect(sort.style.paddingBlock).toBe('calc(14 * var(--px))');
    expect(sort.style.marginBlock).toBe('calc(-14 * var(--px))');
    const stb = screen.getByTestId('health-station-TTPP');
    expect(stb.style.minHeight).toBe('44px');
    expect(stb.style.marginBlock).toBe('calc(-4 * var(--px))');
  });
});

describe('L3 Needs action count', () => {
  it('L3: the badge is open incidents plus setup tasks, as the line says', async () => {
    await renderPage();
    const toggle = screen.getByTestId('health-act-toggle');
    expect(toggle).toHaveTextContent('1 open incident. 2 setup tasks.');
    expect(within(toggle).getByText('3')).toBeVisible();
  });
});

describe('L4 long text', () => {
  it('L4: station names and incident text can wrap anywhere', async () => {
    await renderPage();
    expect(screen.getByTestId('health-station-TTPP').style.overflowWrap).toBe(
      'anywhere',
    );
    const long = incident('7', { title: 'X'.repeat(300), detail: 'Y'.repeat(300) });
    vi.mocked(api.fetchIncidents).mockResolvedValue([long]);
    fireEvent.click(screen.getByTestId('health-act-toggle'));
    fireEvent.click(screen.getByTestId('health-act-log'));
    const item = await screen.findByTestId('health-log-item-7');
    expect(item.style.overflowWrap).toBe('anywhere');
    expect(item.style.minWidth).toBe('0px');
  });
});

describe('L8 address keeps the station', () => {
  it('L8: viewing a station writes ?station= and closing removes it', async () => {
    await renderPage();
    const spy = vi.spyOn(window.history, 'replaceState');
    fireEvent.click(screen.getByTestId('health-station-TAPA'));
    await waitFor(() => expect(window.location.search).toBe('?station=TAPA'));
    expect(spy).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('health-compare-close'));
    await waitFor(() => expect(window.location.search).toBe(''));
    fireEvent.click(screen.getByTestId('health-select-TAPA'));
    fireEvent.click(screen.getByTestId('health-station-TTPP'));
    await waitFor(() => expect(window.location.search).toBe('?station=TTPP'));
    fireEvent.click(screen.getByTestId('health-select-TTPP'));
    await waitFor(() => expect(window.location.search).toBe(''));
    spy.mockRestore();
  });

  it('L8: a ?station= for an unknown station is dropped after the first load', async () => {
    window.history.replaceState(null, '', '/station-health?station=ZZZZ');
    await renderPage();
    await waitFor(() => expect(window.location.search).toBe(''));
    expect(screen.queryByTestId('health-compare')).toBeNull();
  });
});

describe('L9 Filters toggle', () => {
  it('L9: the Filters button names the panel it controls', async () => {
    await renderPage();
    const toggle = screen.getByTestId('health-filters-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'health-filters-panel');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('health-filters')).toHaveAttribute(
      'id',
      'health-filters-panel',
    );
  });
});

describe('L10 most allowed', () => {
  it('L10: with four ticked, the other boxes are disabled and say why', async () => {
    const five = [...STATIONS, station('MKJP'), station('MZBZ')];
    vi.mocked(api.fetchHealthOverview).mockResolvedValue(overview({ stations: five }));
    await renderPage();
    for (const id of ['TTPP', 'TAPA', 'TBPB', 'MKJP']) {
      fireEvent.click(screen.getByTestId(`health-select-${id}`));
    }
    expect(screen.getByTestId('health-sel-text')).toHaveTextContent(
      '4 selected (most allowed)',
    );
    const fifth = screen.getByTestId('health-select-MZBZ');
    expect(fifth).toBeDisabled();
    expect(fifth).toHaveAttribute('aria-describedby', 'health-sel-text');
    expect(screen.getByTestId('health-select-TTPP')).toBeEnabled();
    fireEvent.click(screen.getByTestId('health-select-TTPP'));
    expect(fifth).toBeEnabled();
    expect(fifth).not.toHaveAttribute('aria-describedby');
  });
});

describe('L11 verdict list', () => {
  it('L11: the verdict lists at most 12 ids, then "and N more"', async () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      station(`TA${String(i).padStart(2, '0')}`, { wmo_met: false }),
    );
    vi.mocked(api.fetchHealthOverview).mockResolvedValue(overview({ stations: many }));
    await renderPage();
    const verdict = screen.getByTestId('health-verdict');
    expect(verdict).toHaveTextContent('TA11 and 3 more.');
    expect(verdict).not.toHaveTextContent('TA12');
  });
});

describe('L12 audit periods', () => {
  it('L12: the audit period offers 30 and 90 days only', async () => {
    await renderPage();
    fireEvent.click(screen.getByTestId('health-audit-open'));
    const period = await screen.findByTestId('health-audit-period');
    const options = within(period)
      .getAllByRole('option')
      .map((o) => [o.getAttribute('value'), o.textContent]);
    expect(options).toEqual([
      ['30d', 'Last 30 days'],
      ['90d', 'Last 90 days'],
    ]);
  });
});

describe('L13 isolate user text', () => {
  it('L13: station names and incident text sit in <bdi>', async () => {
    const rlo = 'Air\u202Eport';
    vi.mocked(api.fetchHealthOverview).mockResolvedValue(
      overview({ stations: [station('TTPP', { name: rlo, top_issue: rlo })] }),
    );
    await renderPage();
    const row = screen.getByTestId('health-station-TTPP');
    expect(row.querySelector('bdi')).toHaveTextContent(rlo);
    fireEvent.click(screen.getByTestId('health-view-conv'));
    expect(
      screen.getByTestId('health-cell-TTPP-top_issue').querySelector('bdi'),
    ).toHaveTextContent(rlo);
    fireEvent.click(row);
    const title = screen.getByTestId('health-compare-title');
    expect(title.querySelector('bdi')).toHaveTextContent(rlo);
    expect(title).toHaveTextContent(`TTPP · ${rlo}: all metrics`);
    vi.mocked(api.fetchIncidents).mockResolvedValue([
      incident('3', { title: rlo, detail: rlo, corrective_action: rlo }),
    ]);
    fireEvent.click(screen.getByTestId('health-act-toggle'));
    fireEvent.click(screen.getByTestId('health-act-log'));
    const item = await screen.findByTestId('health-log-item-3');
    expect(item.querySelectorAll('bdi')).toHaveLength(3);
  });
});
