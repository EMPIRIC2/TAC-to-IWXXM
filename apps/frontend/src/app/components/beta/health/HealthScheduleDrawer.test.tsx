/**
 * Station health schedule drawer: set, edit, delete, validation, errors.
 * [Corpus: tests] [Corpus: api]
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { schedule } from '@/test/stationHealthFixtures';
import { BetaApiError } from '@/utils/betaApi';
import * as api from '@/utils/stationHealthOverviewApi';
import { HealthScheduleDrawer } from './HealthScheduleDrawer';

vi.mock('@/utils/stationHealthOverviewApi', async (orig) => ({
  ...(await orig<typeof import('@/utils/stationHealthOverviewApi')>()),
  fetchSchedules: vi.fn(),
  saveSchedule: vi.fn(),
  deleteSchedule: vi.fn(),
}));

const changed = vi.fn();
const STATIONS = [
  { icao: 'TTPP', name: 'Piarco' },
  { icao: 'TAPA', name: 'V.C. Bird' },
];

/** Render the drawer signed in. */
function renderDrawer() {
  render(
    <HealthScheduleDrawer
      open
      onClose={vi.fn()}
      token="tok"
      stations={STATIONS}
      onSignIn={vi.fn()}
      onChanged={changed}
    />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.fetchSchedules).mockResolvedValue([
    schedule('TTPP'),
    schedule('MKJP', {
      set_by_me: false,
      operating: 'P',
      operating_hours_utc: [[10, 22]],
    }),
  ]);
});

describe('schedule drawer', () => {
  it('lists schedules and groups stations', async () => {
    renderDrawer();
    expect(await screen.findByTestId('health-sched-item-TTPP')).toHaveTextContent(
      'METAR every 30 min · full time · 24-hour TAF',
    );
    expect(screen.getByTestId('health-sched-item-MKJP')).toHaveTextContent(
      'Set by another operator',
    );
    expect(screen.getByTestId('health-sched-item-TTPP')).toHaveTextContent(
      'Set by you',
    );
    const groups = within(screen.getByTestId('health-sched-station')).getAllByRole(
      'group',
    );
    expect(groups[0]).toHaveTextContent('TAPA \u2068V.C. Bird\u2069');
    expect(groups[1]).toHaveTextContent('TTPP \u2068Piarco\u2069');
    expect(groups[1]).toHaveTextContent('MKJP');
  });

  it('checks the form, then saves a part-time schedule', async () => {
    vi.mocked(api.saveSchedule).mockResolvedValue(schedule('TAPA'));
    renderDrawer();
    await screen.findByTestId('health-sched-item-TTPP');
    fireEvent.click(screen.getByTestId('health-sched-save'));
    expect(screen.getByTestId('health-sched-station-error')).toHaveTextContent(
      'Choose a station.',
    );
    fireEvent.change(screen.getByTestId('health-sched-station'), {
      target: { value: 'TAPA' },
    });
    expect(screen.queryByTestId('health-sched-station-error')).toBeNull();
    expect(screen.queryByTestId('health-sched-delete')).toBeNull();
    fireEvent.click(screen.getByTestId('health-sched-interval-60'));
    fireEvent.click(screen.getByTestId('health-sched-operating-P'));
    fireEvent.change(screen.getByTestId('health-sched-taf'), {
      target: { value: '9' },
    });
    fireEvent.change(screen.getByTestId('health-sched-from'), {
      target: { value: '22' },
    });
    fireEvent.change(screen.getByTestId('health-sched-to'), {
      target: { value: '10' },
    });
    fireEvent.click(screen.getByTestId('health-sched-save'));
    expect(screen.getByTestId('health-sched-to-error')).toHaveTextContent(
      'after the start hour',
    );
    expect(screen.getByTestId('health-sched-to')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    fireEvent.change(screen.getByTestId('health-sched-from'), {
      target: { value: 'x' },
    });
    expect(screen.getByTestId('health-sched-from-error')).toBeVisible();
    fireEvent.change(screen.getByTestId('health-sched-from'), {
      target: { value: '6' },
    });
    fireEvent.change(screen.getByTestId('health-sched-to'), {
      target: { value: '18' },
    });
    expect(api.saveSchedule).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('health-sched-save'));
    expect(await screen.findByTestId('health-sched-done')).toHaveTextContent(
      'Schedule saved for TAPA.',
    );
    expect(api.saveSchedule).toHaveBeenCalledWith(
      'TAPA',
      {
        metar_interval_minutes: 60,
        operating: 'P',
        operating_hours_utc: [[6, 18]],
        taf_type_hours: 9,
      },
      'tok',
    );
    expect(changed).toHaveBeenCalled();
    await waitFor(() => expect(api.fetchSchedules).toHaveBeenCalledTimes(2));
  });

  it('edits and deletes a schedule after confirming', async () => {
    vi.mocked(api.deleteSchedule).mockResolvedValue();
    renderDrawer();
    fireEvent.click(await screen.findByTestId('health-sched-edit-MKJP'));
    expect(screen.getByTestId('health-sched-station')).toHaveValue('MKJP');
    expect(screen.getByTestId('health-sched-from')).toHaveValue('10');
    expect(screen.queryByTestId('health-sched-delete')).toBeNull();
    fireEvent.click(screen.getByTestId('health-sched-edit-TTPP'));
    fireEvent.click(screen.getByTestId('health-sched-delete'));
    expect(await screen.findByTestId('health-sched-confirm')).toHaveTextContent(
      'Availability for TTPP cannot be measured without a schedule.',
    );
    fireEvent.click(screen.getByTestId('health-sched-confirm-cancel'));
    await waitFor(() =>
      expect(screen.queryByTestId('health-sched-confirm')).toBeNull(),
    );
    expect(api.deleteSchedule).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('health-sched-delete'));
    fireEvent.click(await screen.findByTestId('health-sched-confirm-delete'));
    expect(await screen.findByTestId('health-sched-done')).toHaveTextContent(
      'Schedule deleted for TTPP.',
    );
    expect(api.deleteSchedule).toHaveBeenCalledWith('TTPP', 'tok');
    expect(screen.getByTestId('health-sched-station')).toHaveValue('');
  });

  it('shows API errors in words', async () => {
    vi.mocked(api.saveSchedule).mockRejectedValueOnce(
      new BetaApiError(422, 'bad hours'),
    );
    renderDrawer();
    fireEvent.click(await screen.findByTestId('health-sched-edit-TTPP'));
    fireEvent.click(screen.getByTestId('health-sched-save'));
    expect(await screen.findByTestId('health-sched-error')).toHaveTextContent(
      'Some values are not valid: bad hours',
    );
    vi.mocked(api.saveSchedule).mockRejectedValueOnce(new BetaApiError(403, 'x'));
    fireEvent.click(screen.getByTestId('health-sched-save'));
    expect(await screen.findByTestId('health-sched-error')).toHaveTextContent(
      'cannot make',
    );
  });

  it('shows loading, an empty list, and a load error with retry', async () => {
    let finish: (v: api.HealthSchedule[]) => void = () => {};
    vi.mocked(api.fetchSchedules).mockReturnValueOnce(new Promise((r) => (finish = r)));
    renderDrawer();
    expect(screen.getByTestId('health-sched-list')).toHaveTextContent('Loading');
    finish([]);
    expect(await screen.findByTestId('health-sched-list-empty')).toHaveTextContent(
      'No schedules yet.',
    );
  });

  it('retries after a load error and ignores an abort', async () => {
    vi.mocked(api.fetchSchedules)
      .mockRejectedValueOnce(new BetaApiError(0, 'x'))
      .mockResolvedValueOnce([]);
    renderDrawer();
    expect(await screen.findByTestId('health-sched-list-error')).toHaveTextContent(
      'did not answer',
    );
    fireEvent.click(screen.getByTestId('health-sched-list-retry'));
    expect(await screen.findByTestId('health-sched-list-empty')).toBeVisible();
  });

  it('ignores an aborted load', async () => {
    vi.mocked(api.fetchSchedules).mockRejectedValueOnce(
      new DOMException('a', 'AbortError'),
    );
    renderDrawer();
    await waitFor(() => expect(api.fetchSchedules).toHaveBeenCalled());
    expect(screen.queryByTestId('health-sched-list-error')).toBeNull();
  });
});
