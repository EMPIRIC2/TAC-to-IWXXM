/**
 * Station health incident drawer and incident log: open, edit, close,
 * reopen, validation, other-user 404, empty and error states.
 * [Corpus: tests] [Corpus: api]
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { incident } from '@/test/stationHealthFixtures';
import { BetaApiError } from '@/utils/betaApi';
import * as api from '@/utils/stationHealthOverviewApi';
import {
  HealthIncidentDrawer,
  type HealthIncidentTarget,
} from './HealthIncidentDrawer';
import { HealthIncidentLog } from './HealthIncidentLog';

vi.mock('@/utils/stationHealthOverviewApi', async (orig) => ({
  ...(await orig<typeof import('@/utils/stationHealthOverviewApi')>()),
  fetchIncidents: vi.fn(),
  createIncident: vi.fn(),
  updateIncident: vi.fn(),
}));

const changed = vi.fn();

/** Render the incident drawer signed in. */
function renderDrawer(target: HealthIncidentTarget) {
  render(
    <HealthIncidentDrawer
      target={target}
      onClose={vi.fn()}
      token="tok"
      stations={[{ icao: 'TTPP', name: 'Piarco' }]}
      onSignIn={vi.fn()}
      onChanged={changed}
      onShowLog={vi.fn()}
    />,
  );
}

beforeEach(() => vi.clearAllMocks());

describe('incident drawer', () => {
  it('checks and opens a new incident', async () => {
    vi.mocked(api.createIncident).mockResolvedValue(incident('5'));
    renderDrawer({ kind: 'new', icao: '', metric: '' });
    expect(screen.getByRole('dialog', { name: 'Open an incident' })).toBeVisible();
    fireEvent.click(screen.getByTestId('health-inc-submit'));
    expect(screen.getByTestId('health-inc-station-error')).toHaveTextContent(
      'Choose a station.',
    );
    expect(screen.getByTestId('health-inc-metric-error')).toBeVisible();
    expect(screen.getByTestId('health-inc-title-error')).toHaveTextContent(
      'Enter a title.',
    );
    expect(screen.getByTestId('health-inc-title')).toHaveAttribute(
      'aria-describedby',
      'health-inc-title-hint health-inc-title-error',
    );
    fireEvent.change(screen.getByTestId('health-inc-detail'), {
      target: { value: 'x'.repeat(2001) },
    });
    expect(screen.getByTestId('health-inc-detail-error')).toBeVisible();
    fireEvent.change(screen.getByTestId('health-inc-station'), {
      target: { value: 'TTPP' },
    });
    fireEvent.change(screen.getByTestId('health-inc-metric'), {
      target: { value: 'taf_timeliness' },
    });
    fireEvent.change(screen.getByTestId('health-inc-title'), {
      target: { value: ' TAF late ' },
    });
    fireEvent.change(screen.getByTestId('health-inc-detail'), {
      target: { value: 'Link down' },
    });
    fireEvent.change(screen.getByTestId('health-inc-action'), {
      target: { value: 'Backup' },
    });
    fireEvent.click(screen.getByTestId('health-inc-submit'));
    expect(screen.getByTestId('health-inc-submit')).toHaveTextContent('Opening…');
    expect(await screen.findByTestId('health-inc-done')).toHaveTextContent(
      'Incident opened for TTPP.',
    );
    expect(api.createIncident).toHaveBeenCalledWith(
      {
        icao: 'TTPP',
        metric_id: 'taf_timeliness',
        title: 'TAF late',
        detail: 'Link down',
        corrective_action: 'Backup',
      },
      'tok',
    );
    expect(changed).toHaveBeenCalled();
    expect(screen.queryByTestId('health-inc-detail')).toBeNull();
    expect(screen.getByTestId('health-inc-show-log')).toBeVisible();
  });

  it('edits, closes and reopens an incident', async () => {
    const open = incident('1');
    vi.mocked(api.updateIncident)
      .mockResolvedValueOnce({ ...open, detail: 'More' })
      .mockResolvedValueOnce({
        ...open,
        status: 'closed',
        closed_at: '2026-12-17T00:00:00Z',
      })
      .mockResolvedValueOnce(open);
    renderDrawer({ kind: 'edit', incident: open });
    expect(screen.getByRole('dialog', { name: 'Edit incident' })).toBeVisible();
    expect(screen.getByTestId('health-inc-header')).toHaveTextContent('Open');
    fireEvent.change(screen.getByTestId('health-inc-detail'), {
      target: { value: 'More' },
    });
    fireEvent.click(screen.getByTestId('health-inc-submit'));
    expect(await screen.findByTestId('health-inc-done')).toHaveTextContent(
      'Changes saved.',
    );
    expect(api.updateIncident).toHaveBeenLastCalledWith(
      '1',
      { detail: 'More', corrective_action: 'Backup line' },
      'tok',
    );
    fireEvent.click(screen.getByTestId('health-inc-status'));
    expect(await screen.findByText('Incident closed.')).toBeVisible();
    expect(api.updateIncident).toHaveBeenLastCalledWith(
      '1',
      { status: 'closed' },
      'tok',
    );
    expect(screen.getByTestId('health-inc-header')).toHaveTextContent('Closed');
    expect(screen.getByTestId('health-inc-status')).toHaveTextContent(
      'Reopen incident',
    );
    fireEvent.click(screen.getByTestId('health-inc-status'));
    expect(await screen.findByText('Incident reopened.')).toBeVisible();
    expect(api.updateIncident).toHaveBeenLastCalledWith('1', { status: 'open' }, 'tok');
  });

  it('says not found for another operator’s incident', async () => {
    vi.mocked(api.updateIncident).mockRejectedValueOnce(
      new BetaApiError(404, 'Not found'),
    );
    renderDrawer({ kind: 'edit', incident: incident('2') });
    fireEvent.click(screen.getByTestId('health-inc-status'));
    expect(await screen.findByTestId('health-inc-error')).toHaveTextContent(
      'another operator owns it',
    );
  });

  it('shows the sign-in panel without a token', () => {
    render(
      <HealthIncidentDrawer
        target={{ kind: 'new', icao: 'TTPP', metric: 'taf_timeliness' }}
        onClose={vi.fn()}
        stations={[]}
        onSignIn={vi.fn()}
        onChanged={changed}
        onShowLog={vi.fn()}
      />,
    );
    expect(screen.getByTestId('health-incident-lock')).toBeVisible();
  });
});

describe('incident log', () => {
  /** Render the log. */
  function renderLog(token?: string, onEdit = vi.fn()) {
    render(
      <HealthIncidentLog
        open
        onClose={vi.fn()}
        token={token}
        version={0}
        onEdit={onEdit}
        onSignIn={vi.fn()}
      />,
    );
    return onEdit;
  }

  it('lists incidents, switches status and edits your own', async () => {
    vi.mocked(api.fetchIncidents).mockResolvedValue([
      incident('1'),
      incident('2', {
        status: 'closed',
        closed_at: '2026-12-17T08:00:00Z',
        opened_by_me: false,
        detail: '',
        corrective_action: '',
      }),
    ]);
    const onEdit = renderLog('tok');
    expect(await screen.findByTestId('health-log-item-1')).toHaveTextContent(
      'Opened 16 Dec 2026, 12:00 UTC',
    );
    expect(screen.getByTestId('health-log-item-1')).toHaveTextContent(
      'Corrective action',
    );
    expect(screen.getByTestId('health-log-item-2')).toHaveTextContent(
      'Closed 17 Dec 2026, 08:00 UTC · Opened by another operator',
    );
    expect(screen.queryByTestId('health-log-edit-2')).toBeNull();
    expect(screen.queryByTestId('health-log-guest')).toBeNull();
    fireEvent.click(screen.getByTestId('health-log-edit-1'));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }));
    fireEvent.click(screen.getByTestId('health-log-status-closed'));
    await waitFor(() =>
      expect(api.fetchIncidents).toHaveBeenLastCalledWith(
        'closed',
        'tok',
        expect.any(AbortSignal),
      ),
    );
    fireEvent.click(screen.getByTestId('health-log-status-all'));
    await waitFor(() =>
      expect(api.fetchIncidents).toHaveBeenLastCalledWith(
        'all',
        'tok',
        expect.any(AbortSignal),
      ),
    );
  });

  it('shows loading, empty, error with retry, and the guest line', async () => {
    let finish: (v: api.HealthIncident[]) => void = () => {};
    vi.mocked(api.fetchIncidents)
      .mockReturnValueOnce(new Promise((r) => (finish = r)))
      .mockRejectedValueOnce(new BetaApiError(500, 'boom'))
      .mockResolvedValueOnce([]);
    renderLog();
    expect(screen.getByTestId('health-log-loading')).toBeVisible();
    expect(screen.getByTestId('health-log-guest')).toHaveTextContent(
      'Sign in to open or edit',
    );
    fireEvent.click(screen.getByTestId('health-log-sign-in'));
    finish([]);
    expect(await screen.findByTestId('health-log-empty')).toHaveTextContent(
      'No incidents.',
    );
    fireEvent.click(screen.getByTestId('health-log-status-closed'));
    expect(await screen.findByTestId('health-log-error')).toHaveTextContent('boom');
    fireEvent.click(screen.getByTestId('health-log-retry'));
    expect(await screen.findByTestId('health-log-empty')).toBeVisible();
  });

  it('ignores an aborted load', async () => {
    vi.mocked(api.fetchIncidents).mockRejectedValueOnce(
      new DOMException('a', 'AbortError'),
    );
    renderLog();
    await waitFor(() => expect(api.fetchIncidents).toHaveBeenCalled());
    expect(screen.getByTestId('health-log-loading')).toBeVisible();
  });
});
